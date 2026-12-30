//! Read-only comparison for a conflict still owned by a pending extraction.
//! The caller never supplies a staging path. Do not hold the pending-task
//! map while reading files or deciding whether to continue a comparison.
use super::{ConflictTargetSnapshot, PENDING_EXTRACTIONS};
use crate::services::{delivery_inputs, extraction_transaction};
use anyhow::{ensure, Context, Result};
use dashmap::{mapref::entry::Entry, DashMap};
use once_cell::sync::Lazy;
use std::collections::HashMap;
use std::fs::{File, OpenOptions};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};

const CHUNK: usize = 128 * 1024;
const CHANGED: &str = "changed";
const CANCELLED: &str = "已取消核对。";
const MISSING: &str = "此同名文件已处理或不在当前任务中。";

#[derive(Debug)]
pub(super) struct Observed {
    pub(super) comparison: std::sync::Mutex<Option<Comparison>>,
    pub(super) target: ConflictTargetSnapshot,
    pub(super) origin: Option<(PathBuf, ConflictTargetSnapshot)>,
}
#[derive(Debug, Copy, Clone)]
pub(super) struct Comparison {
    same: bool,
    source_id: (u64, u64),
    target_id: (u64, u64),
}

pub(super) type Observations = HashMap<PathBuf, Arc<Observed>>;

pub(super) fn remember(
    entries: &mut Observations,
    dest: &Path,
    conflict: &extraction_transaction::FileConflict,
) {
    let Some(target) = ConflictTargetSnapshot::read(dest) else {
        return;
    };
    // Two pane roots can publish to the same path. There is no unique pair
    // to compare, even when the two staged files have equal lengths.
    let origin = if conflict.protected_input || target.is_dir || entries.contains_key(dest) {
        None
    } else {
        conflict
            .staged_stamp
            .clone()
            .map(|stamp| (conflict.staged_path.clone(), stamp))
    };
    entries.insert(dest.to_owned(), Arc::new(Observed { target, origin, comparison: Default::default() }));
}

struct Pair {
    staging: PathBuf,
    output: PathBuf,
    dest: PathBuf,
    observation: Arc<Observed>,
}

impl Pair {
    fn resolve(task: &str, dest: &Path) -> Result<Self> {
        let pending = PENDING_EXTRACTIONS.get(task).context(MISSING)?;
        let (actual, observation) = pending
            .observed_conflicts
            .get_key_value(dest)
            .context(MISSING)?;
        ensure!(observation.origin.is_some(), "此项无法单独核对。");
        pending.staging.check_identity()?;
        Ok(Self {
            staging: pending.staging.path().to_owned(),
            output: pending.final_output.clone(),
            dest: actual.clone(),
            observation: observation.clone(),
        })
    }

    fn current(&self, task: &str, cancelled: &AtomicBool) -> Result<()> {
        ensure!(!cancelled.load(Ordering::Acquire), CANCELLED);
        let pending = PENDING_EXTRACTIONS.get(task).context(MISSING)?;
        ensure!(
            pending
                .observed_conflicts
                .get(&self.dest)
                .is_some_and(|entry| Arc::ptr_eq(entry, &self.observation)),
            CHANGED
        );
        Ok(())
    }

    fn compare(&self, task: &str, cancelled: &AtomicBool) -> Result<bool> {
        self.current(task, cancelled)?;
        let (path, stamp) = self.observation.origin.as_ref().context(MISSING)?;
        let mut left = checked_open(&self.staging, path, stamp)?;
        let mut right = checked_open(&self.output, &self.dest, &self.observation.target)?;
        let same = compare_readers(
            &mut left,
            &mut right,
            stamp.len,
            self.observation.target.len,
            || self.current(task, cancelled),
        )?;
        // Verify both handles still identify the paths that the user sees.
        for (root, name, expected, file) in [
            (&self.staging, path, stamp, &left),
            (&self.output, &self.dest, &self.observation.target, &right),
        ] {
            let latest = checked_open(root, name, expected)?;
            ensure!(
                delivery_inputs::identity(file)? == delivery_inputs::identity(&latest)?,
                CHANGED
            );
        }
        self.current(task, cancelled)?;
        PENDING_EXTRACTIONS
            .get(task)
            .context(MISSING)?
            .staging
            .check_identity()?;
        let result = Comparison {
            same,
            source_id: delivery_inputs::identity(&left)?,
            target_id: delivery_inputs::identity(&right)?,
        };
        *self.observation.comparison.lock().unwrap_or_else(|e| e.into_inner()) = Some(result);
        Ok(same)
    }

    fn restore(&self) -> Result<Option<bool>> {
        ensure!(self.observation.target.version.is_some(), CHANGED);
        let saved = *self.observation.comparison.lock().unwrap_or_else(|e| e.into_inner());
        let Some(saved) = saved else { return Ok(None) };
        let (path, stamp) = self.observation.origin.as_ref().context(MISSING)?;
        let left = checked_open(&self.staging, path, stamp)?;
        let right = checked_open(&self.output, &self.dest, &self.observation.target)?;
        ensure!(delivery_inputs::identity(&left)? == saved.source_id, CHANGED);
        ensure!(delivery_inputs::identity(&right)? == saved.target_id, CHANGED);
        Ok(Some(saved.same))
    }
}

// Only restore facts for the current pending transaction. Never cache a
// user's publication choice. A missing or replaced file invalidates the pair.
pub(crate) async fn restore(task: String, paths: Vec<PathBuf>) -> Result<Vec<Option<bool>>> {
    ensure!(paths.len() <= 128, "Too many comparisons");
    tokio::task::spawn_blocking(move || {
        paths.into_iter().map(|path| Pair::resolve(&task, &path)
            .and_then(|pair| pair.restore()).ok().flatten()).collect()
    }).await.map_err(Into::into)
}

fn checked_open(root: &Path, path: &Path, expected: &ConflictTargetSnapshot) -> Result<File> {
    extraction_transaction::ensure_commit_target_safe(root, path)?;
    let mut options = OpenOptions::new();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        options.custom_flags(windows_sys::Win32::Storage::FileSystem::FILE_FLAG_OPEN_REPARSE_POINT);
    }
    let file = options.open(path).context("文件正被占用或无法读取。")?;
    let metadata = file.metadata()?;
    let mut current = ConflictTargetSnapshot::from_metadata(&metadata);
    if expected.version.is_some() {
        current.version = ConflictTargetSnapshot::version(&file);
    }
    ensure!(
        metadata.is_file()
            && !extraction_transaction::is_link_or_reparse(&metadata)
            && &current == expected,
        CHANGED
    );
    Ok(file)
}

fn compare_readers(
    left: &mut impl Read,
    right: &mut impl Read,
    mut len: u64,
    other: u64,
    mut check: impl FnMut() -> Result<()>,
) -> Result<bool> {
    check()?;
    if len != other {
        return Ok(false);
    }
    if len == 0 {
        return Ok(true);
    }
    let mut a = vec![0; CHUNK];
    let mut b = vec![0; CHUNK];
    while len != 0 {
        check()?;
        let size = len.min(CHUNK as u64) as usize;
        left.read_exact(&mut a[..size])?;
        check()?;
        right.read_exact(&mut b[..size])?;
        if a[..size] != b[..size] {
            return Ok(false);
        }
        len -= size as u64;
    }
    Ok(true)
}

// One active check per task, with a global cap. Closing a dialog must not
// cancel the suspended extraction, and an old cancel must not hit a new request.
static ACTIVE: Lazy<DashMap<String, (String, Arc<AtomicBool>)>> = Lazy::new(DashMap::new);
static SLOTS: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(2);

struct Registration(String);
impl Drop for Registration {
    fn drop(&mut self) {
        ACTIVE.remove(&self.0);
    }
}

pub(crate) fn cancel(task: &str, request: &str) {
    if let Some(entry) = ACTIVE.get(task) {
        if entry.0 == request {
            entry.1.store(true, Ordering::Release);
        }
    }
}

pub(crate) async fn compare(task: String, dest: PathBuf, request: String) -> Result<bool> {
    ensure!(
        !request.is_empty() && request.len() <= 128,
        "核对请求无效。"
    );
    let slot = SLOTS
        .try_acquire()
        .context("正在核对其他文件，请稍后再试。")?;
    let cancelled = Arc::new(AtomicBool::new(false));
    match ACTIVE.entry(task.clone()) {
        Entry::Occupied(_) => anyhow::bail!("当前任务正在核对文件。"),
        Entry::Vacant(entry) => {
            entry.insert((request, cancelled.clone()));
        }
    }
    let registration = Registration(task.clone());
    tokio::task::spawn_blocking(move || {
        let _guard = (registration, slot);
        Pair::resolve(&task, &dest)?.compare(&task, &cancelled)
    })
    .await?
}

#[cfg(test)]
mod tests {
    use super::super::{
        CompressionService, DecompressOptions, ExtractionStaging, PendingExtraction,
    };
    use super::*;
    use std::fs;

    #[test]
    fn checks_boundaries_without_reading_past_either_end() {
        let mut empty = std::io::empty();
        assert!(compare_readers(&mut empty, &mut std::io::empty(), 0, 0, || Ok(())).unwrap());
        // Both readers would fail read_exact if touched for a length mismatch.
        assert!(!compare_readers(&mut empty, &mut std::io::empty(), 1, 2, || Ok(())).unwrap());
        let bytes = vec![5u8; CHUNK + 1];
        let mut changed = bytes.clone();
        changed[CHUNK] = 6;
        let len = bytes.len() as u64;
        assert!(!compare_readers(&mut &bytes[..], &mut &changed[..], len, len, || Ok(())).unwrap());
        assert!(
            compare_readers(&mut &bytes[..], &mut &bytes[..CHUNK], len, len, || Ok(())).is_err()
        );
    }

    #[test]
    fn cancel_only_current_request_and_stop_before_next_read() {
        let id = "preview-in-flight";
        let cancelled = Arc::new(AtomicBool::new(false));
        let _guard = Registration(id.into());
        ACTIVE.insert(id.into(), ("current".into(), cancelled.clone()));
        cancel(id, "replaced-request");
        assert!(!cancelled.load(Ordering::Acquire));
        let bytes = vec![3u8; CHUNK * 3];
        let len = bytes.len() as u64;
        let (mut a, mut b) = (&bytes[..], &bytes[..]);
        let mut checks = 0;
        let result = compare_readers(&mut a, &mut b, len, len, || {
            checks += 1;
            if checks == 3 {
                cancel(id, "current");
            }
            ensure!(!cancelled.load(Ordering::Acquire), CANCELLED);
            Ok(())
        });
        assert_eq!(result.unwrap_err().to_string(), CANCELLED);
        assert!(a.len() < bytes.len() && b.len() == bytes.len());
    }

    #[tokio::test]
    async fn pending_pane_conflicts_are_compared_in_place_and_expire() {
        let root = tempfile::tempdir().unwrap();
        let output = root.path().join("out");
        fs::create_dir_all(&output).unwrap();
        let staging = ExtractionStaging::create_for(&output).unwrap();
        let folder = staging.path().join("folder");
        fs::create_dir_all(&folder).unwrap();
        let names = ["report.txt", "changes.txt"];
        for name in names {
            fs::write(folder.join(name), b"old").unwrap();
            fs::write(
                output.join(name),
                if name == "report.txt" { b"old" } else { b"new" },
            )
            .unwrap();
        }
        let selected: Vec<String> = names.iter().map(|name| format!("folder/{name}")).collect();
        let options = DecompressOptions {
            preserve_paths: true,
            conflict_policy: "ask".into(),
            pane_roots: selected.clone(),
            selected_entries: selected,
            ..Default::default()
        };
        let mut observed = HashMap::new();
        let task = "compare-pending-pane";
        let source_archive = root.path().join("archive.zip");
        let err = CompressionService::for_testing()
            .commit_staged_extraction_recording(
                None,
                task,
                &source_archive.to_string_lossy(),
                staging.path(),
                &output,
                &options,
                &mut observed,
            )
            .unwrap_err();
        assert!(CompressionService::is_conflict_resolution_required(&err));
        assert_eq!(observed.len(), 2);
        PENDING_EXTRACTIONS.insert(
            task.into(),
            PendingExtraction {
                directory_times: Vec::new(),
                source_times: HashMap::new(),
                staging,
                source_archive,
                final_output: output.clone(),
                options,
                expected_expanded_bytes: None,
                observed_conflicts: observed,
                skipped_targets: Default::default(),
            },
        );
        let target = output.join("report.txt");
        let other = output.join("changes.txt");
        let compare_file = |p: &Path| compare(task.into(), p.to_path_buf(), "this-request".into());
        assert!(compare_file(&target).await.unwrap());
        assert!(!compare_file(&other).await.unwrap());
        assert!(compare_file(&folder.join("report.txt")).await.is_err());
        assert!(compare("unrelated".into(), target.clone(), "r".into())
            .await
            .is_err());
        assert_eq!(fs::read(&other).unwrap(), b"new");
        assert_eq!(fs::read(folder.join("changes.txt")).unwrap(), b"old");
        let pair = Pair::resolve(task, &target).unwrap();
        assert_eq!(
            pair.compare(task, &AtomicBool::new(true))
                .unwrap_err()
                .to_string(),
            CANCELLED
        );
        fs::write(&target, b"edited while waiting").unwrap();
        assert_eq!(
            compare_file(&target).await.unwrap_err().to_string(),
            CHANGED
        );
        fs::write(folder.join("changes.txt"), b"edited staging").unwrap();
        assert_eq!(compare_file(&other).await.unwrap_err().to_string(), CHANGED);
        assert!(CompressionService::discard_pending_extraction(task));
        assert!(pair.current(task, &AtomicBool::new(false)).is_err());
        assert!(compare_file(&other).await.is_err());
        assert_eq!(fs::read(&target).unwrap(), b"edited while waiting");
        assert!(!ACTIVE.contains_key(task));
    }
}
