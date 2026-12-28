//! A locked, local record per workspace. Never infer ownership from a name alone.
use super::extraction_transaction::{directory_id, ensure_no_link_ancestors};
use anyhow::{ensure, Context, Result};
use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File, OpenOptions},
    io::{BufRead, BufReader, Read, Write},
    path::{Path, PathBuf},
};
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize)]
struct Registration {
    task: String,
    workspace: PathBuf,
    output: PathBuf,
    identity: (u64, u64),
    #[serde(default)]
    parent_identity: Option<(u64, u64)>,
    created: std::time::SystemTime,
}

#[derive(Debug)]
pub(super) struct Journal {
    path: PathBuf,
    file: File,
}

fn registry() -> PathBuf {
    crate::utils::app_paths::preview_cache_dir().with_file_name("extraction-records")
}

impl Journal {
    pub(super) fn register(task: &str, workspace: &Path, output: &Path) -> Result<Self> {
        Self::create(&registry(), task, workspace, output)
    }

    fn create(root: &Path, task: &str, workspace: &Path, output: &Path) -> Result<Self> {
        ensure_no_link_ancestors(root)?;
        fs::create_dir_all(root)?;
        ensure_no_link_ancestors(workspace)?;
        let name = workspace.file_name().context("缺少暂存目录名称")?;
        let path = root.join(name).with_extension("jsonl");
        let mut file = OpenOptions::new()
            .create_new(true)
            .read(true)
            .write(true)
            .open(&path)?;
        file.try_lock()?;
        let record = Registration {
            task: task.to_owned(),
            workspace: workspace.to_owned(),
            output: std::path::absolute(output)?,
            identity: directory_id(workspace)?,
            parent_identity: Some(directory_id(workspace.parent().context("暂存位置不可用")?)?),
            created: workspace.metadata()?.created()?,
        };
        serde_json::to_writer(&mut file, &record)?;
        file.write_all(b"\n")?;
        file.sync_all()?;
        Ok(Self { path, file })
    }

    // A partial second line is treated as a possible move, even if JSON was
    // never fully written. The command must stop if the journal is not durable.
    pub(super) fn mark_publication(&self) -> Result<()> {
        self.append(b"\"publishing\"\n")
    }
    pub(super) fn before_backup(&self, original: &Path, backup: &Path) -> Result<()> {
        let mut line = serde_json::to_vec(&(original, backup))?;
        line.push(b'\n');
        self.append(&line)
    }
    fn append(&self, line: &[u8]) -> Result<()> {
        let mut file = &self.file;
        file.write_all(line)?;
        file.sync_all()?;
        Ok(())
    }
    pub(super) fn finish(&self) -> std::io::Result<()> {
        fs::remove_file(&self.path)
    }
}

fn recover_one(path: &Path) -> Result<Option<String>> {
    ensure_no_link_ancestors(path)?;
    let file = OpenOptions::new().read(true).write(true).open(path)?;
    match file.try_lock() {
        Err(std::fs::TryLockError::WouldBlock) => return Ok(None),
        Err(error) => return Err(error.into()),
        Ok(()) => {}
    }
    let mut reader = BufReader::new(&file);
    let mut line = String::new();
    reader.by_ref().take(262144).read_line(&mut line)?;
    ensure!(
        line.ends_with('\n') && line.len() < 262144,
        "登记记录不完整"
    );
    let registration: Registration = serde_json::from_str(&line)?;
    let dir = &registration.workspace;
    let name = dir
        .file_name()
        .and_then(|s| s.to_str())
        .context("暂存目录名称无效")?;
    let id = name
        .strip_prefix(".long-extract-")
        .context("暂存标识无效")?;
    ensure!(
        Uuid::parse_str(id)?.to_string() == id
            && path.file_stem() == dir.file_name()
            && dir.is_absolute()
            && registration.identity.1 != 0,
        "登记标识不匹配"
    );
    ensure_no_link_ancestors(dir)?;
    let publishing = !reader.fill_buf()?.is_empty();
    if publishing {
        return Ok(Some(format!(
            "上次写入可能中断，请核对目标和原件，已保留恢复资料。目标 {}，暂存 {}，替换记录 {}",
            registration.output.display(),
            dir.display(),
            path.display()
        )));
    }
    let parent = dir.parent().context("暂存位置不可用")?;
    let current = directory_id(parent)?;
    ensure!(current.0 == registration.identity.0 && registration.parent_identity.is_none_or(|p| p == current),
        "磁盘或暂存父目录不可用或已更换，请恢复原位置后重试：{}", parent.display());
    if dir.try_exists()? {
        ensure!(
            directory_id(dir)? == registration.identity
                && dir.metadata()?.created()? == registration.created,
            "暂存目录已更换，已保留 {}",
            dir.display()
        );
        for item in walkdir::WalkDir::new(dir).follow_links(false) {
            let item = item?;
            let meta = item.path().symlink_metadata()?;
            ensure!(
                !super::extraction_transaction::is_link_or_reparse(&meta),
                "目录内出现链接，已停止清理"
            );
        }
        ensure!(
            directory_id(dir)? == registration.identity,
            "暂存目录已更换"
        );
        fs::remove_dir_all(dir)
            .with_context(|| format!("请解除占用后重试清理 {}", dir.display()))?;
    }
    fs::remove_file(path)?;
    Ok(None)
}

fn recover_from(root: &Path) -> Result<Vec<String>> {
    ensure_no_link_ancestors(root)?;
    if !root.try_exists()? {
        return Ok(vec![]);
    }
    let mut warnings = vec![];
    for item in fs::read_dir(root)? {
        let path = item?.path();
        if path.extension().is_none_or(|s| s != "jsonl") {
            continue;
        }
        match recover_one(&path) {
            Ok(Some(message)) => warnings.push(message),
            Ok(None) => {}
            Err(e) => warnings.push(format!("暂存未清理，请核对登记 {}。{e:#}", path.display())),
        }
    }
    Ok(warnings)
}

pub(crate) fn recover() -> Result<Vec<String>> {
    recover_from(&registry())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn delivery_restart_only_cleans_registered_inactive_unpublished_workspace() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path().join("registry");
        let output = temp.path().join("invoice");
        let dir = temp
            .path()
            .join(format!(".long-extract-{}", Uuid::new_v4()));
        fs::create_dir(&dir).unwrap();
        let guard = Journal::create(&root, "order", &dir, &output).unwrap();
        fs::write(dir.join("quote"), b"private").unwrap();
        assert!(recover_from(&root).unwrap().is_empty());
        assert!(dir.exists());
        drop(guard);
        let other = temp.path().join("moved");
        fs::rename(&dir, &other).unwrap();
        fs::create_dir(&dir).unwrap();
        fs::write(dir.join("important"), b"mine").unwrap();
        assert_eq!(recover_from(&root).unwrap().len(), 1);
        assert_eq!(fs::read(dir.join("important")).unwrap(), b"mine");
        fs::rename(&dir, temp.path().join("mine")).unwrap();
        fs::rename(&other, &dir).unwrap();
        assert!(recover_from(&root).unwrap().is_empty());
        assert!(!dir.exists());
        assert!(recover_from(&root).unwrap().is_empty());
    }

    #[test]
    fn delivery_restart_preserves_registration_until_original_parent_returns() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path().join("registry");
        let base = temp.path().join("disk");
        let held = temp.path().join("offline");
        let dir = base.join(format!(".long-extract-{}", Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let journal = Journal::create(&root, "order", &dir, temp.path()).unwrap();
        let record = journal.path.clone();
        drop(journal);
        fs::rename(&base, &held).unwrap();
        assert_eq!(recover_from(&root).unwrap().len(), 1);
        fs::create_dir(&base).unwrap();
        assert_eq!(recover_from(&root).unwrap().len(), 1);
        assert!(record.is_file());
        fs::remove_dir(&base).unwrap();
        fs::rename(&held, &base).unwrap();
        assert!(recover_from(&root).unwrap().is_empty());
        assert!(!dir.exists() && !record.exists());
    }

    // End a real child process without running destructors. No production
    // fault switch and no access to the user's registry or extraction paths.
    #[test]
    fn delivery_restart_after_abrupt_process_exit() {
        use crate::services::published_file::Published;
        const CASE: &str = "LONG_TEST_PUBLICATION_CHECKPOINT";
        if let Ok(phase) = std::env::var(CASE) {
            let root = std::env::current_dir().unwrap().join("sample");
            fs::create_dir(&root).unwrap();
            let dir = root.join(format!(".long-extract-{}", Uuid::new_v4()));
            fs::create_dir(&dir).unwrap();
            fs::write(root.join("name"), dir.file_name().unwrap().to_str().unwrap()).unwrap();
            let target = root.join("quote.txt");
            let draft = dir.join("quote.txt");
            let backup = dir.join("previous.bak");
            fs::write(&target, b"accepted").unwrap();
            let journal = Journal::create(&root.join("records"), "task", &dir, &root).unwrap();
            let stop = |at: &str| if at == phase { std::process::exit(73) };
            stop("registered");
            fs::write(&draft, b"new").unwrap();
            stop("written");
            journal.mark_publication().unwrap();
            journal.before_backup(&target, &backup).unwrap();
            let _original = Published::move_from(&target, &backup).unwrap();
            stop("backup");
            let placed = Published::move_from(&draft, &target).unwrap();
            stop("moved");
            placed.restore(&draft).unwrap();
            stop("undo");
            panic!("unknown checkpoint");
        }
        for phase in ["registered", "written", "backup", "moved", "undo"] {
            let temp = tempfile::tempdir().unwrap();
            let status = std::process::Command::new(std::env::current_exe().unwrap())
                .current_dir(temp.path()).env(CASE, phase)
                .args(["--exact", "services::extraction_recovery::tests::delivery_restart_after_abrupt_process_exit"])
                .status().unwrap();
            assert_eq!(status.code(), Some(73), "{phase}");
            let root = temp.path().join("sample");
            let dir = root.join(fs::read_to_string(root.join("name")).unwrap());
            let target = root.join("quote.txt");
            for _ in 0..2 {
                let warnings = recover_from(&root.join("records")).unwrap();
                if matches!(phase, "registered" | "written") {
                    assert!(warnings.is_empty() && !dir.exists());
                    assert_eq!(fs::read(&target).unwrap(), b"accepted");
                } else {
                    assert_eq!(warnings.len(), 1);
                    assert!(warnings[0].contains(dir.file_name().unwrap().to_str().unwrap()));
                    assert_eq!(fs::read(dir.join("previous.bak")).unwrap(), b"accepted");
                    assert_eq!(target.exists(), phase == "moved");
                    let new = if phase == "moved" { target.clone() } else { dir.join("quote.txt") };
                    assert_eq!(fs::read(new).unwrap(), b"new");
                }
            }
        }
    }

    #[test]
    fn delivery_restart_during_publication_never_removes_original() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path().join("registry");
        let dir = temp
            .path()
            .join(format!(".long-extract-{}", Uuid::new_v4()));
        fs::create_dir(&dir).unwrap();
        let journal = Journal::create(&root, "order", &dir, temp.path()).unwrap();
        let original = temp.path().join("报价.txt");
        let backup = dir.join("old.bak");
        fs::write(&original, b"accepted").unwrap();
        journal.mark_publication().unwrap();
        journal.before_backup(&original, &backup).unwrap();
        fs::rename(&original, &backup).unwrap();
        drop(journal);
        for _ in 0..2 {
            assert_eq!(recover_from(&root).unwrap().len(), 1);
            assert_eq!(fs::read(&backup).unwrap(), b"accepted");
        }
    }
}
