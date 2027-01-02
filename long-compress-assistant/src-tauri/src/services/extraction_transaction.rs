use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use anyhow::Result;

use crate::models::compression::DecompressOptions;

use super::compression_service::CompressionError;
use super::published_file::Published;

#[cfg(windows)]
const FILE_ATTRIBUTE_HIDDEN: u32 = 0x0000_0002;
#[cfg(windows)]
const FILE_ATTRIBUTE_NOT_CONTENT_INDEXED: u32 = 0x0000_2000;
#[cfg(windows)]
const INVALID_FILE_ATTRIBUTES: u32 = u32::MAX;
#[cfg(windows)]
const SHCNE_UPDATEDIR: i32 = 0x0000_1000;
#[cfg(windows)]
const SHCNF_PATHW: u32 = 0x0005;
#[cfg(windows)]
const SHCNF_FLUSHNOWAIT: u32 = 0x2000;

#[cfg(windows)]
#[link(name = "kernel32")]
extern "system" {
    fn GetFileAttributesW(file_name: *const u16) -> u32;
    fn SetFileAttributesW(file_name: *const u16, attributes: u32) -> i32;
}

#[cfg(windows)]
#[link(name = "shell32")]
extern "system" {
    fn SHChangeNotify(
        event_id: i32,
        flags: u32,
        item1: *const std::ffi::c_void,
        item2: *const std::ffi::c_void,
    );
}

#[cfg(windows)]
fn wide_path(path: &Path) -> Vec<u16> {
    use std::os::windows::ffi::OsStrExt;
    path.as_os_str().encode_wide().chain(Some(0)).collect()
}

#[cfg(windows)]
fn conceal_staging_directory(path: &Path) -> std::io::Result<()> {
    let path = wide_path(path);
    // SAFETY: `path` is a NUL-terminated UTF-16 buffer that remains alive for
    // both calls. SetFileAttributesW does not retain the pointer.
    let attributes = unsafe { GetFileAttributesW(path.as_ptr()) };
    if attributes == INVALID_FILE_ATTRIBUTES {
        return Err(std::io::Error::last_os_error());
    }
    let updated = attributes | FILE_ATTRIBUTE_HIDDEN | FILE_ATTRIBUTE_NOT_CONTENT_INDEXED;
    if unsafe { SetFileAttributesW(path.as_ptr(), updated) } == 0 {
        return Err(std::io::Error::last_os_error());
    }
    Ok(())
}

#[cfg(not(windows))]
fn conceal_staging_directory(_: &Path) -> std::io::Result<()> {
    Ok(())
}

#[cfg(windows)]
fn notify_explorer_directory_changed(path: &Path) {
    let path = wide_path(path);
    // SAFETY: SHCNF_PATHW requires a NUL-terminated UTF-16 path in item1. The
    // buffer is alive for the duration of the synchronous notification call.
    unsafe {
        SHChangeNotify(
            SHCNE_UPDATEDIR,
            SHCNF_PATHW | SHCNF_FLUSHNOWAIT,
            path.as_ptr().cast(),
            std::ptr::null(),
        );
    }
}

#[cfg(not(windows))]
fn notify_explorer_directory_changed(_: &Path) {}

pub(crate) const MAX_EXTRACTED_ENTRIES: usize = 250_000;
pub(crate) const MAX_EXTRACTED_BYTES: u64 = 512 * 1024 * 1024 * 1024;
pub(crate) const MAX_EXPANSION_RATIO: u64 = 10_000;
pub(crate) use super::storage_preflight::DISK_SAFETY_RESERVE;

pub(super) fn directory_id(path: &Path) -> Result<(u64, u64)> {
    let mut options = std::fs::OpenOptions::new();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        use windows_sys::Win32::Storage::FileSystem::{
            FILE_FLAG_BACKUP_SEMANTICS, FILE_FLAG_OPEN_REPARSE_POINT,
        };
        options.custom_flags(FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT);
    }
    let handle = options.open(path)?;
    anyhow::ensure!(handle.metadata()?.is_dir(), "暂存目录已变化");
    super::delivery_inputs::identity(&handle)
}

// A legacy workspace has no ownership record. Stop and explain the ambiguity,
// never delete it or silently omit user files based on a prefix.
pub(crate) fn check_directory(path: &Path) -> Result<()> {
    let Some(base) = path.file_name().and_then(|n| n.to_str()) else { return Ok(()) };
    const PREFIX: &str = ".long-extract-";
    if !base.get(..PREFIX.len()).is_some_and(|s| s.eq_ignore_ascii_case(PREFIX)) { return Ok(()); }
    let name = &base[PREFIX.len()..];
    if name.len() != 36 || uuid::Uuid::parse_str(name).is_err() { return Ok(()); }
    if !path.is_dir() { return Ok(()); }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        let mask = FILE_ATTRIBUTE_HIDDEN | FILE_ATTRIBUTE_NOT_CONTENT_INDEXED;
        if path.symlink_metadata()?.file_attributes() & mask != mask { return Ok(()); }
    }
    anyhow::bail!("目录中可能有未提交的解压内容，请先处理对应任务或核对目录：{}", path.display())
}

pub(crate) fn check_selection(path: &Path) -> Result<()> {
    for part in path.ancestors() {
        check_directory(part)?;
    }
    Ok(())
}

/// Owns a same-volume workspace; incomplete rollback explicitly retains recovery data.
pub(crate) struct ExtractionStaging {
    path: PathBuf,
    identity: (u64, u64),
    parent_identity: (u64, u64),
    journal: Option<std::sync::Arc<super::extraction_recovery::Journal>>,
    cleanup_started: bool,
    cleaned: bool,
    retained_for_recovery: bool,
}

impl ExtractionStaging {
    pub(crate) fn create_for(output: &Path) -> Result<Self> {
        let parent = output
            .parent()
            .filter(|parent| !parent.as_os_str().is_empty())
            // A Windows volume root (for example H:\\) has no parent. The
            // staging directory must still live on that volume; falling back
            // to the process directory makes the final atomic rename cross a
            // volume and fails with os error 17.
            .unwrap_or_else(|| if output.is_absolute() { output } else { Path::new(".") });
        std::fs::create_dir_all(parent)?;
        let parent = std::path::absolute(parent)?;
        let volume = directory_id(&parent)?.0;
        let name = format!(".long-extract-{}", uuid::Uuid::new_v4());
        #[cfg(test)]
        let local = std::env::temp_dir();
        #[cfg(not(test))]
        let local = crate::utils::app_paths::preview_cache_dir().with_file_name("extraction-work");
        // Prefer the private, non-roaming workspace. On removable media keep
        // atomic moves on that volume but stay outside the enclosing order.
        let mut bases = Vec::new();
        if output.parent().is_some() && local.is_absolute()
            && ensure_no_link_ancestors(&local).is_ok()
            && std::fs::create_dir_all(&local).is_ok()
            && local.canonicalize().is_ok_and(|p| parent.canonicalize().is_ok_and(|root| !p.starts_with(root)))
        {
            bases.push(local.as_path());
        }
        bases.push(parent.parent().unwrap_or(&parent));
        let (path, parent_identity) = bases.into_iter().find_map(|base| {
            let parent_identity = directory_id(base).ok()?;
            if parent_identity.0 != volume { return None; }
            let path = base.join(&name);
            std::fs::create_dir(&path).ok().map(|_| (path, parent_identity))
        }).ok_or_else(|| anyhow::anyhow!("无法在同一盘上创建独立解压暂存，请选择其他输出目录"))?;
        let identity = match conceal_staging_directory(&path).map_err(anyhow::Error::from)
            .and_then(|_| directory_id(&path)) {
            Ok(id) => id,
            Err(error) => {
                let _ = std::fs::remove_dir(&path);
                return Err(error);
            }
        };
        Ok(Self {
            path,
            identity,
            parent_identity,
            journal: None,
            cleanup_started: false,
            cleaned: false,
            retained_for_recovery: false,
        })
    }

    pub(crate) fn path(&self) -> &Path {
        &self.path
    }

    pub(super) fn register(&mut self, task: &str, output: &Path) -> Result<std::sync::Arc<super::extraction_recovery::Journal>> {
        self.check_identity()?;
        let journal = std::sync::Arc::new(super::extraction_recovery::Journal::register(task, &self.path, output)?);
        self.journal = Some(journal.clone());
        Ok(journal)
    }

    pub(crate) fn cleanup(&mut self) -> std::io::Result<()> {
        self.remove_workspace()?;
        if let Some(journal) = &self.journal {
            journal.finish()?;
            self.journal = None;
        }
        Ok(())
    }

    fn remove_workspace(&mut self) -> std::io::Result<()> {
        if self.retained_for_recovery {
            return Err(std::io::Error::new(std::io::ErrorKind::PermissionDenied, "recovery data retained after incomplete rollback"));
        }
        if self.cleaned {
            return Ok(());
        }
        self.cleanup_started = true;
        self.verify_parent().map_err(std::io::Error::other)?;
        if self.path.try_exists()? {
            self.verify_directory().map_err(std::io::Error::other)?;
        } else {
            self.cleaned = true;
            return Ok(());
        }
        match std::fs::remove_dir_all(&self.path) {
            Ok(()) => {
                self.cleaned = true;
                if let Some(parent) = self.path.parent() {
                    notify_explorer_directory_changed(parent);
                }
                Ok(())
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                self.verify_parent().map_err(std::io::Error::other)?;
                if self.path.try_exists()? { return Err(error); }
                self.cleaned = true;
                if let Some(parent) = self.path.parent() {
                    notify_explorer_directory_changed(parent);
                }
                Ok(())
            }
            Err(error) => Err(error),
        }
    }

    pub(crate) fn check_identity(&self) -> Result<()> {
        anyhow::ensure!(!self.cleanup_started, "任务已开始清理，请重新解压");
        self.verify_parent()?;
        self.verify_directory()
    }

    fn verify_parent(&self) -> Result<()> {
        let parent = self.path.parent().ok_or_else(|| anyhow::anyhow!("暂存位置不可用"))?;
        ensure_no_link_ancestors(parent)?;
        anyhow::ensure!(directory_id(parent).ok() == Some(self.parent_identity),
            "暂存位置不可用或已更换，请接回原磁盘并恢复原目录后重试：{}", parent.display());
        Ok(())
    }

    fn verify_directory(&self) -> Result<()> {
        ensure_no_link_ancestors(&self.path)?;
        anyhow::ensure!(directory_id(&self.path)? == self.identity, "解压暂存目录已被替换，已停止操作");
        Ok(())
    }

    /// Call only after a successful commit: cleanup cannot undo published output.
    pub(crate) fn cleanup_after_commit(&mut self) -> Option<String> {
        self.cleanup().err().map(|error| format!(
            "解压输出已提交，但临时目录未能清理；无需重新解压。临时目录：{}；详情：{}",
            self.path.display(), error,
        ))
    }

    pub(crate) fn retain_after_incomplete_rollback(&mut self, error: &anyhow::Error) -> bool {
        if matches!(error.downcast_ref::<CompressionError>(), Some(CompressionError::RollbackIncomplete(_))) {
            self.retained_for_recovery = true;
        }
        self.retained_for_recovery
    }
}

impl Drop for ExtractionStaging {
    fn drop(&mut self) {
        if !self.retained_for_recovery && !std::thread::panicking() {
            let _ = self.cleanup();
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct FileConflict {
    // Internal only. Never expose staging paths in the conflict event.
    pub staged_path: PathBuf,
    pub staged_stamp: Option<super::compression_service::ConflictTargetSnapshot>,
    pub protected_input: bool,
    pub dest_is_dir: bool,
    pub file_name: String,
    pub source_path: String,
    pub dest_path: String,
    pub source_size: u64,
    pub dest_size: u64,
    pub source_modified: u64,
    pub dest_modified: u64,
}

#[derive(Debug, Default)]
pub(crate) struct DeliveryReport {
    pub written: usize,
    pub renamed: usize,
    pub overwritten: usize,
    pub protected_copies: Vec<PathBuf>,
    pub skipped: usize,
}

pub(crate) fn validate_resource_limits(
    archive_path: &Path,
    entry_count: usize,
    expanded_bytes: u64,
) -> Result<()> {
    let compressed_bytes = compressed_archive_bytes(archive_path)?;
    validate_resource_limits_for_size(compressed_bytes, entry_count, expanded_bytes)
}

fn compressed_archive_bytes(archive_path: &Path) -> Result<u64> {
    let compressed_bytes = if let Some(group) = super::split_archive_detector::SplitArchiveDetector::detect_split_archive(archive_path)? {
        anyhow::ensure!(group.is_complete, "[archive-inspection:incomplete] 缺少分卷：{}", group.missing_part_names());
        group.total_size
    } else { std::fs::metadata(archive_path)?.len() }.max(1);
    Ok(compressed_bytes)
}

pub(crate) fn validate_sparse_resource_limits(archive_path: &Path, entry_count: usize, logical_bytes: u64, payload_bytes: u64) -> Result<()> {
    validate_resource_limits_with_payload(compressed_archive_bytes(archive_path)?,entry_count,logical_bytes,payload_bytes)
}

// Recovery supplies only the sizes of physically present disks. The normal
// extraction entry point above continues to require a complete volume set.
pub(crate) fn validate_resource_limits_for_size(
    compressed_bytes: u64,
    entry_count: usize,
    expanded_bytes: u64,
) -> Result<()> {
    validate_resource_limits_with_payload(compressed_bytes,entry_count,expanded_bytes,expanded_bytes)
}

// Only a validated sparse layout can supply fewer decoded data bytes than its
// logical output. Absolute output/entry bounds still apply to the full output;
// disk capacity remains checked against that same logical size by the caller.
pub(crate) fn validate_resource_limits_with_payload(compressed_bytes: u64, entry_count: usize, expanded_bytes: u64, payload_bytes: u64) -> Result<()> {
    anyhow::ensure!(payload_bytes<=expanded_bytes,"Decoded data exceeds logical output size");
    if entry_count > MAX_EXTRACTED_ENTRIES {
        return Err(CompressionError::ExtractionFailed(format!(
            "Archive contains too many entries ({} > {})",
            entry_count, MAX_EXTRACTED_ENTRIES
        ))
        .into());
    }
    if expanded_bytes > MAX_EXTRACTED_BYTES {
        return Err(CompressionError::ExtractionFailed(format!(
            "Archive expands beyond the safety limit ({} bytes)",
            MAX_EXTRACTED_BYTES
        ))
        .into());
    }
    let compressed_bytes = compressed_bytes.max(1);
    if payload_bytes >= 1024 * 1024 * 1024
        && payload_bytes / compressed_bytes > MAX_EXPANSION_RATIO
    {
        return Err(CompressionError::ExtractionFailed(format!(
            "Archive expansion ratio exceeds the safety limit ({}:1)",
            MAX_EXPANSION_RATIO
        ))
        .into());
    }
    Ok(())
}

pub(crate) fn validate_disk_capacity(path: &Path, expanded_bytes: u64) -> Result<()> {
    if super::storage_preflight::available_disk_space(path)
        .is_some_and(|available| available < expanded_bytes.saturating_add(DISK_SAFETY_RESERVE))
    {
        return Err(CompressionError::DiskFull.into());
    }
    Ok(())
}

pub(crate) fn validate_staging_disk_reserve(staging: &Path) -> Result<()> {
    validate_disk_capacity(staging, 0)
}

#[cfg(windows)]
pub(super) fn is_link_or_reparse(metadata: &std::fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;

    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
    metadata.file_type().is_symlink()
        || metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
}

#[cfg(not(windows))]
pub(super) fn is_link_or_reparse(metadata: &std::fs::Metadata) -> bool {
    metadata.file_type().is_symlink()
}

pub(crate) fn ensure_no_link_ancestors(path: &Path) -> Result<()> {
    let mut current = Some(path);
    while let Some(candidate) = current {
        if let Ok(metadata) = std::fs::symlink_metadata(candidate) {
            if is_link_or_reparse(&metadata) {
                return Err(CompressionError::ExtractionFailed(format!(
                    "Extraction path contains a symbolic link or reparse point: {}",
                    candidate.display()
                ))
                .into());
            }
        }
        current = candidate.parent();
    }
    Ok(())
}

fn inspect_staged_resources(staging: &Path) -> Result<(usize, u64)> {
    let mut entry_count = 0usize;
    let mut expanded_bytes = 0u64;
    for entry in walkdir::WalkDir::new(staging).follow_links(false) {
        let entry = entry.map_err(|error| {
            CompressionError::ExtractionFailed(format!(
                "Unable to inspect extracted output: {}",
                error
            ))
        })?;
        if entry.path() == staging {
            continue;
        }
        let metadata = std::fs::symlink_metadata(entry.path())?;
        if is_link_or_reparse(&metadata) || (!metadata.is_file() && !metadata.is_dir()) {
            return Err(CompressionError::ExtractionFailed(format!(
                "Unsafe link or special entry was rejected: {}",
                entry.path().display()
            ))
            .into());
        }
        entry_count = entry_count.saturating_add(1);
        if metadata.is_file() {
            expanded_bytes = expanded_bytes.checked_add(metadata.len()).ok_or_else(|| {
                CompressionError::ExtractionFailed(
                    "Extracted size overflowed the supported range".to_string(),
                )
            })?;
        }
    }
    Ok((entry_count, expanded_bytes))
}

pub(crate) fn validate_staged_resources(archive_path: &Path, staging: &Path) -> Result<()> {
    let (entry_count, expanded_bytes) = inspect_staged_resources(staging)?;
    validate_resource_limits(archive_path, entry_count, expanded_bytes)?;
    validate_staging_disk_reserve(staging)
}

pub(crate) fn compile_file_filter(filter: Option<&str>) -> Vec<regex::Regex> {
    let Some(filter) = filter.map(str::trim).filter(|value| !value.is_empty()) else {
        return Vec::new();
    };
    filter
        .split([',', ';'])
        .map(str::trim)
        .filter(|pattern| !pattern.is_empty())
        .filter_map(|pattern| {
            let escaped = regex::escape(pattern)
                .replace("\\*", ".*")
                .replace("\\?", ".");
            regex::Regex::new(&format!("(?i)^{}$", escaped)).ok()
        })
        .collect()
}

pub(crate) fn matches_compiled_file_filter(path: &Path, filter: &[regex::Regex]) -> bool {
    if filter.is_empty() {
        return true;
    }
    let normalized = path.to_string_lossy().replace('\\', "/");
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("");
    filter
        .iter()
        .any(|pattern| pattern.is_match(&normalized) || pattern.is_match(file_name))
}

fn normalized_selected_entry(value: &str) -> Option<String> {
    let value = value.trim().replace('\\', "/");
    if value.is_empty() || value.starts_with('/') || value.contains('\0') {
        return None;
    }
    let mut parts = Vec::new();
    for part in value.split('/') {
        match part {
            "" | "." => {}
            ".." => return None,
            part => parts.push(part),
        }
    }
    (!parts.is_empty()).then(|| parts.join("/"))
}

pub(crate) fn matches_selected_entries(path: &Path, selected_entries: &[String]) -> bool {
    if selected_entries.is_empty() {
        return true;
    }
    let candidate = path.to_string_lossy().replace('\\', "/");
    let Some(candidate) = normalized_selected_entry(&candidate) else {
        return false;
    };
    selected_entries.iter().any(|selected| {
        normalized_selected_entry(selected).is_some_and(|selected| {
            candidate == selected || candidate.starts_with(&format!("{selected}/"))
        })
    })
}

pub(crate) fn resolve_extract_path(target: &Path, options: &DecompressOptions) -> Result<PathBuf> {
    if options.overwrite_existing || !target.exists() {
        return Ok(target.to_path_buf());
    }

    let parent = target.parent().unwrap_or_else(|| Path::new(""));
    let stem = target
        .file_stem()
        .and_then(|name| name.to_str())
        .unwrap_or("file");
    let extension = target.extension().and_then(|name| name.to_str());

    for index in 1..10_000 {
        let file_name = match extension {
            Some(ext) if !ext.is_empty() => format!("{} ({}).{}", stem, index, ext),
            _ => format!("{} ({})", stem, index),
        };
        let candidate = parent.join(file_name);
        if !candidate.exists() {
            return Ok(candidate);
        }
    }

    Err(CompressionError::ExtractionFailed(format!(
        "Unable to find available output name for {}",
        target.display()
    ))
    .into())
}

pub(crate) fn prepare_staging_layout(
    archive_path: &Path,
    staging: &Path,
    options: &DecompressOptions,
) -> Result<()> {
    prepare_staging_layout_with_tar_plan(archive_path, staging, options, None)
}

pub(crate) fn prepare_staging_layout_with_tar_plan(
    archive_path: &Path,
    staging: &Path,
    options: &DecompressOptions,
    tar_plan: Option<&super::tar_compatibility::Plan>,
) -> Result<()> {
    let file_filter = compile_file_filter(options.file_filter.as_deref());
    let mut files = Vec::new();
    let mut directories = Vec::new();
    for entry in walkdir::WalkDir::new(staging).follow_links(false) {
        let entry = entry.map_err(|error| {
            CompressionError::ExtractionFailed(format!(
                "Unable to normalize extracted output: {}",
                error
            ))
        })?;
        if entry.path() == staging {
            continue;
        }
        let metadata = std::fs::symlink_metadata(entry.path())?;
        if is_link_or_reparse(&metadata) || (!metadata.is_file() && !metadata.is_dir()) {
            return Err(CompressionError::ExtractionFailed(format!(
                "Unsafe link or special entry was rejected: {}",
                entry.path().display()
            ))
            .into());
        }
        if metadata.is_dir() {
            directories.push(entry.path().to_path_buf());
        } else {
            files.push(entry.path().to_path_buf());
        }
    }
    files.sort();

    let mut entry_count = directories.len();
    let mut retained_file_count = 0usize;
    let mut expanded_bytes = 0u64;
    for source in files {
        let relative = source.strip_prefix(staging)?;
        if !matches_compiled_file_filter(relative, &file_filter)
            || !matches_selected_entries(relative, &options.selected_entries)
        {
            std::fs::remove_file(&source)?;
            continue;
        }
        let source_size = std::fs::metadata(&source)?.len();
        retained_file_count = retained_file_count.saturating_add(1);
        entry_count = entry_count.saturating_add(1);
        expanded_bytes = expanded_bytes.checked_add(source_size).ok_or_else(|| {
            CompressionError::ExtractionFailed(
                "Extracted size overflowed the supported range".to_string(),
            )
        })?;
        if options.preserve_paths || source.parent() == Some(staging) {
            continue;
        }
        let file_name = source.file_name().ok_or_else(|| {
            CompressionError::ExtractionFailed("Extracted file has no valid name".to_string())
        })?;
        let requested = staging.join(file_name);
        let destination = if requested.exists() {
            let stem = requested
                .file_stem()
                .and_then(|value| value.to_str())
                .unwrap_or("file");
            let extension = requested.extension().and_then(|value| value.to_str());
            let mut available = None;
            for index in 1..10_000 {
                let name = match extension {
                    Some(extension) if !extension.is_empty() => {
                        format!("{} ({}).{}", stem, index, extension)
                    }
                    _ => format!("{} ({})", stem, index),
                };
                let candidate = staging.join(name);
                if !candidate.exists() {
                    available = Some(candidate);
                    break;
                }
            }
            available.ok_or_else(|| {
                CompressionError::ExtractionFailed(format!(
                    "Unable to flatten duplicate archive entry: {}",
                    relative.display()
                ))
            })?
        } else {
            requested
        };
        std::fs::rename(&source, destination)?;
    }

    // A full extraction that preserves paths must also preserve archived empty
    // folders. Prune empty remnants only after flattening or filtering entries.
    let mut retained_selected_directories = 0usize;
    if !options.preserve_paths || !file_filter.is_empty() || !options.selected_entries.is_empty() {
        directories.sort_by_key(|path| std::cmp::Reverse(path.components().count()));
        for directory in directories {
            let relative = directory.strip_prefix(staging)?.to_string_lossy().replace('\\', "/");
            if options.preserve_paths && file_filter.is_empty() && !options.selected_entries.is_empty()
                && matches_selected_entries(Path::new(&relative), &options.selected_entries) {
                retained_selected_directories += 1;
                continue;
            }
            let _ = std::fs::remove_dir(&directory);
        }
    }
    if !options.selected_entries.is_empty() && retained_file_count == 0 && retained_selected_directories == 0 {
        return Err(CompressionError::ExtractionFailed(
            "None of the selected archive entries matched the extracted file paths".to_string(),
        )
        .into());
    }
    if let Some(plan) = tar_plan {
        anyhow::ensure!(expanded_bytes <= plan.logical_bytes, "TAR output exceeds its validated logical size");
        validate_sparse_resource_limits(archive_path, entry_count, expanded_bytes, plan.payload_bytes.min(expanded_bytes))?;
    } else {
        validate_resource_limits(archive_path, entry_count, expanded_bytes)?;
    }
    validate_staging_disk_reserve(staging)
}

pub(super) fn ensure_commit_target_safe(root: &Path, target: &Path) -> Result<()> {
    ensure_no_link_ancestors(root)?;
    let relative = target.strip_prefix(root).map_err(|_| {
        CompressionError::ExtractionFailed(format!(
            "Extraction target escaped the output directory: {}",
            target.display()
        ))
    })?;
    let mut current = root.to_path_buf();
    for component in relative.components() {
        current.push(component.as_os_str());
        if let Ok(metadata) = std::fs::symlink_metadata(&current) {
            if is_link_or_reparse(&metadata) {
                return Err(CompressionError::ExtractionFailed(format!(
                    "Extraction target contains a symbolic link or reparse point: {}",
                    current.display()
                ))
                .into());
            }
        }
    }
    Ok(())
}

type CreatedDir = (PathBuf, (u64, u64));

fn create_output_dir(path: &Path, created: &mut Vec<CreatedDir>) -> Result<()> {
    if path.as_os_str().is_empty() || path.try_exists()? { return Ok(()); }
    if let Some(parent) = path.parent() {
        create_output_dir(parent, created)?;
    }
    match std::fs::create_dir(path) {
        Ok(()) => created.push((path.to_owned(), directory_id(path)?)),
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists && path.is_dir() => {
            ensure_no_link_ancestors(path)?;
        }
        Err(e) => return Err(e.into()),
    }
    Ok(())
}

fn rollback_extraction_commit(
    created_dirs: &[CreatedDir],
    backups: &[(PathBuf, Published)],
    moved_files: &[(PathBuf, Published)],
) -> std::result::Result<(), Vec<String>> {
    let mut errors = Vec::new();
    // A successful reverse move already vacated its old path. Never unlink
    // that path again: another writer may already own it.
    for (source, published) in moved_files.iter().rev() {
        if let Err(error) = published.restore(source) {
            errors.push(format!("无法将 {} 放回 {}：{}", published.path.display(), source.display(), error));
        }
    }
    for (destination, backup) in backups.iter().rev() {
        // Restore only into an empty name, even when the initial move failed
        // before we could record any output.
        if let Err(error) = backup.restore(destination) {
            errors.push(format!("无法将备份 {} 恢复到 {}：{}", backup.path.display(), destination.display(), error));
        }
    }
    for (path, id) in created_dirs.iter().rev() {
        if path.try_exists().is_ok_and(|exists| !exists) { continue; }
        if directory_id(path).ok().as_ref() != Some(id) {
            errors.push(format!("文件夹已更换或无法访问，已保留 {}", path.display()));
            continue;
        }
        if let Err(error) = std::fs::remove_dir(path) {
            if error.kind() != std::io::ErrorKind::NotFound {
                errors.push(format!("无法移除文件夹 {}：{}", path.display(), error));
            }
        }
    }
    if errors.is_empty() { Ok(()) } else { Err(errors) }
}

pub(crate) fn staged_file_is_not_newer(source: &Path, destination: &Path) -> bool {
    let source_modified = std::fs::metadata(source).and_then(|value| value.modified());
    let destination_modified = std::fs::metadata(destination).and_then(|value| value.modified());
    matches!((source_modified, destination_modified), (Ok(source), Ok(destination)) if source <= destination)
}

fn zip_source_times(source_archive: &str, options: &DecompressOptions) -> HashMap<PathBuf, u64> {
    let mut result = HashMap::new();
    let path = Path::new(source_archive);
    let numeric = path.extension().and_then(|s| s.to_str()).is_some_and(|s| s.len() >= 3 && s.bytes().all(|b| b.is_ascii_digit()));
    let logical = if numeric { Path::new(path.file_stem().unwrap_or_default()) } else { path };
    let zip_name = logical.extension().is_some_and(|s| s.eq_ignore_ascii_case("zip") || s.eq_ignore_ascii_case("zipx"));
    let zip_disk = path.file_name().and_then(|s| s.to_str()).and_then(super::split_archive_detector::SplitArchiveDetector::zip_disk_family).is_some();
    if !zip_name && !zip_disk { return result; }
    let Ok(source) = super::split_archive_detector::SplitArchiveDetector::complete_source(path) else { return result; };
    let Ok(reader) = super::numeric_volume_reader::ZipInputReader::open(&source) else { return result; };
    let Ok(mut archive) = zip_aes::ZipArchive::new(reader) else { return result; };
    if super::zip_name_preview::apply(&mut archive, options.zip_name_choice.as_ref(), || Ok(())).is_err() {
        return result;
    }
    for index in 0..archive.len() {
        let Ok(entry) = archive.by_index_raw(index) else { continue };
        if entry.is_dir() { continue; }
        let Some(relative) = entry.enclosed_name() else { continue };
        let relative = if options.preserve_paths { relative.to_path_buf() } else {
            let Some(name) = relative.file_name() else { continue };
            PathBuf::from(name)
        };
        let modified = super::zip_read_time::modified(&entry)
            .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok()).map(|time| time.as_millis() as u64);
        if let Some(modified) = modified { result.insert(relative, modified); }
    }
    result
}

pub(crate) fn commit_staged_extraction(
    source_archive: &str,
    staging: &Path,
    output: &Path,
    options: &DecompressOptions,
    on_conflict: impl FnMut(FileConflict),
) -> Result<u64> {
    commit_staged_extraction_with_resolutions(
        source_archive,
        staging,
        output,
        options,
        &HashMap::new(),
        None,
        on_conflict,
    )
}

// Only change the destination, after filtering by archive path. Derive it
// from actual staged names, never from a caller-supplied output path.
fn pane_target<'a>(relative: &'a Path, roots: &HashSet<PathBuf>) -> Option<&'a Path> {
    if roots.is_empty() {
        return Some(relative);
    }
    // A selected folder owns all of its children, even when a search also
    // selected a matching child. Keep its name and everything below it.
    let root = relative.ancestors().filter(|path| roots.contains(*path)).last()?;
    relative.strip_prefix(root.parent()?).ok()
}

pub(crate) fn commit_staged_extraction_with_resolutions(
    source_archive: &str,
    staging: &Path,
    output: &Path,
    options: &DecompressOptions,
    resolutions: &HashMap<String, String>,
    fallback_action: Option<&str>,
    mut on_conflict: impl FnMut(FileConflict),
) -> Result<u64> {
    ensure_no_link_ancestors(output)?;
    let mut pane_roots = HashSet::new();
    if !options.pane_roots.is_empty() {
        anyhow::ensure!(options.preserve_paths && !options.selected_entries.is_empty(),
            "请选择要解压的文件或文件夹");
        for path in &options.pane_roots {
            let name = normalized_selected_entry(path)
                .ok_or_else(|| anyhow::anyhow!("所选路径无效，请刷新后重选"))?;
            pane_roots.insert(PathBuf::from(name));
        }
    }
    let mut directories = Vec::new();
    let mut files = Vec::new();
    let mut staged_bytes = 0u64;
    for item in walkdir::WalkDir::new(staging).follow_links(false) {
        let item = item.map_err(|error| {
            CompressionError::ExtractionFailed(format!(
                "Unable to inspect staged output: {}",
                error
            ))
        })?;
        if item.path() == staging {
            continue;
        }
        let metadata = std::fs::symlink_metadata(item.path())?;
        if is_link_or_reparse(&metadata) || (!metadata.is_file() && !metadata.is_dir()) {
            return Err(CompressionError::ExtractionFailed(format!(
                "Unsafe link or special entry was rejected: {}",
                item.path().display()
            ))
            .into());
        }
        let relative = item.path().strip_prefix(staging)?;
        if let Some(receipt) = &options.nested_receipt {
            if metadata.is_file() {
                staged_bytes = staged_bytes.saturating_add(metadata.len());
                receipt.check_limit(Some(staged_bytes))?;
            }
        }
        let Some(target) = pane_target(relative, &pane_roots) else {
            // WalkDir visits parents of selected items too. Do not create
            // these in the destination, or silently discard unmatched files.
            anyhow::ensure!(metadata.is_dir(), "所选文件已变化，请刷新后重选");
            continue;
        };
        if metadata.is_dir() {
            directories.push(target.to_owned());
        } else {
            files.push(relative.to_owned());
        }
    }
    anyhow::ensure!(pane_roots.is_empty() || !files.is_empty() || !directories.is_empty(),
        "未找到所选文件，请刷新后重选");
    directories.sort_by_key(|path| path.components().count());
    files.sort();

    // Standalone transactions (e.g. comparisons) can have no service context.
    let source_path = Path::new(source_archive);
    let protects = |target: &Path| -> Result<bool> {
        if let Some(guard) = &options.delivery {
            return guard.protects(target);
        }
        Ok(source_path.is_file() && target.canonicalize()? == source_path.canonicalize()?)
    };
    let mut report = DeliveryReport::default();

    if options.conflict_policy == "ask" && !options.overwrite_existing && matches!(fallback_action, None | Some("overwrite")) {
        // A new target can appear while the user reviews a batch. If even one
        // decision is missing, the UI replaces its queue. Send the complete
        // current set so the next confirmation cannot alternate between subsets.
        let mut conflicts = Vec::new();
        let mut unresolved = false;
        for relative in &files {
            let target = pane_target(relative, &pane_roots)
                .ok_or_else(|| anyhow::anyhow!("所选文件已变化，请刷新后重选"))?;
            let destination = output.join(target);
            if !destination.exists()
                || (options.extract_only_newer
                    && staged_file_is_not_newer(&staging.join(relative), &destination))
            {
                continue;
            }
            let choice = resolutions.get(destination.to_string_lossy().as_ref())
                .map(String::as_str).or(fallback_action);
            unresolved |= choice.is_none() || (choice == Some("overwrite") && destination.is_dir());
            conflicts.push((relative, destination));
        }
        if unresolved {
            // Use the dates from archive headers, never staging creation times.
            let source_times = zip_source_times(source_archive, options);
            for (relative, destination) in conflicts {
                let metadata = std::fs::metadata(&destination).ok();
                let staged_path = staging.join(relative);
                let staged = std::fs::symlink_metadata(&staged_path).ok();
                on_conflict(FileConflict {
                    protected_input: protects(&destination)?,
                    dest_is_dir: metadata.as_ref().is_some_and(|m| m.is_dir()),
                    file_name: destination
                        .file_name()
                        .and_then(|name| name.to_str())
                        .unwrap_or("file")
                        .to_string(),
                    source_path: source_archive.to_string(),
                    dest_path: destination.to_string_lossy().into_owned(),
                    source_size: staged.as_ref().map_or(0, std::fs::Metadata::len),
                    staged_path,
                    staged_stamp: staged.as_ref().map(super::compression_service::ConflictTargetSnapshot::from_metadata),
                    dest_size: metadata.as_ref().map(|value| value.len()).unwrap_or(0),
                    source_modified: source_times.get(relative).copied().unwrap_or(0),
                    dest_modified: metadata
                        .and_then(|value| value.modified().ok())
                        .and_then(|value| value.duration_since(std::time::UNIX_EPOCH).ok())
                        .map(|value| value.as_millis() as u64)
                        .unwrap_or(0),
                });
            }
            return Err(CompressionError::ExtractionFailed(
                "File conflict requires resolution".to_string(),
            )
            .into());
        }
    }

    let journal = options.delivery.as_ref().and_then(|guard| guard.journal.get());
    if let Some(journal) = journal { journal.mark_publication()?; }
    let rollback_root = staging.join(format!(".rollback-{}", uuid::Uuid::new_v4()));
    let mut created_files = Vec::new();
    let mut created_dirs = Vec::new();
    let mut backups = Vec::new();
    let mut moved_files = Vec::new();
    let mut published_bytes = 0u64;
    let commit_result = (|| -> Result<()> {
        if !output.exists() {
            create_output_dir(output, &mut created_dirs)?;
        }
        for relative in directories {
            let destination = output.join(&relative);
            ensure_commit_target_safe(output, &destination)?;
            if !destination.exists() {
                create_output_dir(&destination, &mut created_dirs)?;
            }
        }
        for relative in files {
            let target = pane_target(&relative, &pane_roots)
                .ok_or_else(|| anyhow::anyhow!("所选文件已变化，请刷新后重选"))?;
            let source = staging.join(&relative);
            let requested = output.join(target);
            ensure_commit_target_safe(output, &requested)?;

            let requested_key = requested.to_string_lossy().into_owned();
            let conflict_action = resolutions
                .get(&requested_key)
                .map(String::as_str)
                .or(fallback_action)
                .unwrap_or(options.conflict_policy.as_str());

            // Only the original, explicitly replaceable name may be backed up.
            // A late arrival at a free or auto-renamed name must fail the move.
            let existed = requested.try_exists()?;
            if options.extract_only_newer
                && existed
                && staged_file_is_not_newer(&source, &requested)
            {
                report.skipped += 1;
                continue;
            }
            // An explicitly skipped item stays skipped even if the existing
            // file was deleted between the preview and the final confirmation.
            if conflict_action == "skip" && (existed || resolutions.contains_key(&requested_key)) {
                report.skipped += 1;
                continue;
            }
            let protected = existed && protects(&requested)?;
            let keep_both = protected || (existed && conflict_action == "rename");
            let destination = if keep_both {
                let mut rename_options = options.clone();
                rename_options.overwrite_existing = false;
                rename_options.conflict_policy = "rename".to_string();
                let copy = resolve_extract_path(&requested, &rename_options)?;
                if protected {
                    report.protected_copies.push(copy.clone());
                }
                copy
            } else if existed
                && conflict_action != "overwrite"
                && !options.overwrite_existing
            {
                return Err(CompressionError::ExtractionFailed(format!(
                    "File conflict has no valid resolution: {}",
                    requested.display()
                ))
                .into());
            } else {
                requested
            };
            ensure_commit_target_safe(output, &destination)?;
            if let Some(parent) = destination.parent() {
                if !parent.exists() {
                    create_output_dir(parent, &mut created_dirs)?;
                }
            }

            let replaced = existed && !keep_both;
            if replaced {
                anyhow::ensure!(!protects(&destination)?, "目标是源压缩包或分卷，请更换目录");
                if destination.is_dir() {
                    anyhow::bail!("目标位置是文件夹，不能用文件覆盖整个文件夹：{}。请选择保留两份或跳过。", destination.display());
                }
                std::fs::create_dir_all(&rollback_root)?;
                let backup = rollback_root.join(format!("{}.bak", uuid::Uuid::new_v4()));
                if let Some(journal) = journal { journal.before_backup(&destination, &backup)?; }
                let saved = Published::move_from(&destination, &backup)?;
                backups.push((destination.clone(), saved));
            }
            let file_bytes = std::fs::metadata(&source)?.len();
            let published = Published::move_from(&source, &destination)?;
            if !replaced {
                created_files.push(destination.clone());
            }
            published_bytes = published_bytes.saturating_add(file_bytes);
            report.written += 1;
            report.renamed += usize::from(keep_both);
            report.overwritten += usize::from(replaced);
            moved_files.push((source, published));
        }
        Ok(())
    })();

    if let Err(error) = commit_result {
        if let Err(rollback_errors) =
            rollback_extraction_commit(&created_dirs, &backups, &moved_files)
        {
            return Err(CompressionError::RollbackIncomplete(format!(
                "恢复目录：{}；提交详情：{}；回滚详情：{}",
                staging.display(),
                error,
                rollback_errors.join("; ")
            ))
            .into());
        }
        let _ = std::fs::remove_dir(&rollback_root);
        return Err(error);
    }
    let _ = std::fs::remove_dir_all(&rollback_root);
    if let Some(receipt) = &options.nested_receipt {
        receipt.record(&created_files, published_bytes);
    }
    if let Some(guard) = &options.delivery {
        guard.record(report);
    }
    Ok(published_bytes)
}

#[cfg(test)]
mod tests {
    #[test]
    fn delivery_overwrite_preserves_source_and_regular_overwrite_still_works() {
        for policy in ["overwrite", "explicit", "all", "legacy"] {
            let temp = tempfile::tempdir().unwrap();
            let out = temp.path();
            let source = out.join("发货.zip");
            let stage = out.join("stage");
            std::fs::create_dir(&stage).unwrap();
            std::fs::write(&source, b"original").unwrap();
            std::fs::write(out.join("另单.txt"), b"old").unwrap();
            std::fs::write(stage.join("发货.zip"), b"inner").unwrap();
            std::fs::write(stage.join("另单.txt"), b"new").unwrap();
            let options = DecompressOptions {
                conflict_policy: if policy == "overwrite" { "overwrite" } else { "ask" }.into(),
                overwrite_existing: policy == "legacy", ..Default::default()
            };
            let mut resolutions = HashMap::new();
            if policy == "explicit" {
                for name in ["发货.zip", "另单.txt"] {
                    resolutions.insert(out.join(name).to_string_lossy().to_string(), "overwrite".into());
                }
            }
            commit_staged_extraction_with_resolutions(source.to_str().unwrap(), &stage, out,
                &options, &resolutions, (policy == "all").then_some("overwrite"), |_| {}).unwrap();
            assert_eq!(std::fs::read(&source).unwrap(), b"original", "{policy}");
            assert_eq!(std::fs::read(out.join("发货 (1).zip")).unwrap(), b"inner");
            assert_eq!(std::fs::read(out.join("另单.txt")).unwrap(), b"new");
        }
    }

    #[test]
    fn published_bytes_exclude_existing_contents_skips_and_backups() {
        for policy in ["skip", "rename", "overwrite"] {
            let temp = tempfile::tempdir().unwrap();
            let staging = temp.path().join("stage");
            let output = temp.path().join("received");
            std::fs::create_dir_all(&staging).unwrap();
            std::fs::create_dir_all(&output).unwrap();
            std::fs::write(output.join("source.part1.rar"), [1; 1000]).unwrap();
            std::fs::write(output.join("existing.txt"), [2; 100]).unwrap();
            std::fs::write(staging.join("existing.txt"), [3; 7]).unwrap();
            std::fs::write(staging.join("new.txt"), [4; 11]).unwrap();
            let options = DecompressOptions { conflict_policy: policy.into(), ..Default::default() };
            let bytes = commit_staged_extraction("source.rar", &staging, &output, &options, |_| {}).unwrap();
            assert_eq!(bytes, if policy == "skip" { 11 } else { 18 });
            assert_eq!(std::fs::metadata(output.join("source.part1.rar")).unwrap().len(), 1000);
        }
    }

    #[test]
    fn confirmed_conflicts_return_only_current_published_bytes() {
        let temp = tempfile::tempdir().unwrap();
        let staging = temp.path().join("stage");
        let output = temp.path().join("output");
        std::fs::create_dir_all(&staging).unwrap();
        std::fs::create_dir_all(&output).unwrap();
        std::fs::write(staging.join("new.txt"), [1; 7]).unwrap();
        std::fs::write(output.join("new.txt"), [2; 900]).unwrap();
        std::fs::write(output.join("unrelated.txt"), [3; 1000]).unwrap();
        let options = DecompressOptions { conflict_policy: "ask".into(), ..Default::default() };
        assert!(commit_staged_extraction("source.rar", &staging, &output, &options, |_| {}).is_err());
        let bytes = commit_staged_extraction_with_resolutions("source.rar", &staging, &output, &options,
            &HashMap::new(), Some("rename"), |_| {}).unwrap();
        assert_eq!(bytes, 7);
    }

    #[test]
    fn numeric_volume_expansion_ratio_uses_the_whole_archive() {
        let temp = tempfile::tempdir().unwrap();
        for format in ["7z", "zip", "zipx", "tar.gz"] {
            let first = temp.path().join(format!("sample.{format}.001"));
            std::fs::write(&first, [0; 37]).unwrap();
            let second = temp.path().join(format!("sample.{format}.002"));
            std::fs::File::create(second).unwrap().set_len(256 * 1024).unwrap();
            super::validate_resource_limits(&first, 1, 1024 * 1024 * 1024).unwrap();
            assert!(super::validate_resource_limits(&first, 1, 4 * 1024 * 1024 * 1024).is_err());
        }
        let terminal = temp.path().join("standard.zip");
        std::fs::write(&terminal, [0; 37]).unwrap();
        std::fs::File::create(temp.path().join("standard.z01")).unwrap().set_len(256 * 1024).unwrap();
        super::validate_resource_limits(&terminal, 1, 1024 * 1024 * 1024).unwrap();
        assert!(super::validate_resource_limits(&terminal, 1, 4 * 1024 * 1024 * 1024).is_err());
    }

    use super::*;

    #[test]
    fn sparse_accounting_changes_only_validated_holes_not_global_limits() {
        let logical = 2 * 1024 * 1024 * 1024 + 17;
        assert!(validate_resource_limits_for_size(20480, 1, logical).is_err());
        validate_resource_limits_with_payload(20480, 1, logical, 16384).unwrap();
        assert!(validate_resource_limits_with_payload(20480, 1, logical, logical).is_err());
        assert!(validate_resource_limits_with_payload(20480, MAX_EXTRACTED_ENTRIES + 1, logical, 16384).is_err());
        assert!(validate_resource_limits_with_payload(20480, 1, MAX_EXTRACTED_BYTES + 1, 16384).is_err());
        assert!(validate_resource_limits_with_payload(20480, 1, 1, 16384).is_err());
    }

    #[test]
    fn staged_sparse_accounting_still_rejects_output_beyond_validated_plan() {
        let temp = tempfile::tempdir().unwrap();
        let archive = temp.path().join("source.tar");
        std::fs::write(&archive, [0u8; 512]).unwrap();
        let staging = temp.path().join("stage");
        std::fs::create_dir(&staging).unwrap();
        std::fs::write(staging.join("file"), b"1234").unwrap();
        let plan = super::super::tar_compatibility::Plan { entries: 1, logical_bytes: 3, payload_bytes: 1, directory_times:Vec::new() };
        let error = prepare_staging_layout_with_tar_plan(&archive, &staging, &DecompressOptions::default(), Some(&plan)).unwrap_err();
        assert!(error.to_string().contains("validated logical size"));
    }

    #[test]
    fn delivery_legacy_workspace_blocks_move_copy_and_rename_only_for_suspect_directories() {
        use crate::services::file_manager;
        let temp = tempfile::tempdir().unwrap();
        let order = temp.path().join("交付材料");
        let other = temp.path().join("other");
        let notes = order.join(".long-extract-notes");
        std::fs::create_dir_all(&notes).unwrap();
        conceal_staging_directory(&notes).unwrap();
        std::fs::write(notes.join("说明"), b"notes").unwrap();
        std::fs::create_dir(&other).unwrap();
        let stage = order.join(format!(".long-extract-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&stage).unwrap();
        std::fs::write(stage.join("secret"), b"price").unwrap();
        conceal_staging_directory(&stage).unwrap();
        let sources = std::slice::from_ref(&order);
        assert!(check_selection(&stage.join("secret")).is_err());
        assert!(file_manager::move_to_directory(sources, &other).is_err());
        assert!(file_manager::copy_to_directory(sources, &other).is_err());
        assert!(file_manager::rename_item(&order, "客户").is_err());
        assert!(stage.join("secret").exists());
        std::fs::remove_dir_all(&stage).unwrap();
        file_manager::copy_to_directory(sources, &other).unwrap();
        assert_eq!(std::fs::read(other.join("交付材料/.long-extract-notes/说明")).unwrap(), b"notes");
    }

    #[test]
    fn delivery_disconnected_or_replaced_parent_is_not_a_clean_workspace() {
        let temp = tempfile::tempdir().unwrap();
        let base = temp.path().join("work");
        let held = temp.path().join("offline");
        let path = base.join("order");
        std::fs::create_dir_all(&path).unwrap();
        std::fs::write(path.join("quote"), b"private").unwrap();
        let mut stage = ExtractionStaging {
            identity: super::directory_id(&path).unwrap(),
            parent_identity: super::directory_id(&base).unwrap(),
            path: path.clone(), journal: None, cleaned: false, cleanup_started: false, retained_for_recovery: false,
        };
        std::fs::rename(&base, &held).unwrap();
        assert!(stage.cleanup().is_err() && !stage.cleaned);
        std::fs::create_dir(&base).unwrap();
        assert!(stage.cleanup().is_err() && !stage.cleaned);
        assert_eq!(std::fs::read(held.join("order/quote")).unwrap(), b"private");
        std::fs::remove_dir(&base).unwrap();
        std::fs::rename(&held, &base).unwrap();
        stage.cleanup().unwrap();
        assert!(!path.exists());
    }

    #[test]
    fn delivery_cleanup_does_not_delete_replacement_directory() {
        let temp = tempfile::tempdir().unwrap();
        let mut stage = ExtractionStaging::create_for(&temp.path().join("output")).unwrap();
        let path = stage.path().to_owned();
        let moved = path.with_extension("moved");
        std::fs::rename(&path, &moved).unwrap();
        std::fs::create_dir(&path).unwrap();
        std::fs::write(path.join("owned"), b"mine").unwrap();
        assert!(stage.cleanup().is_err());
        assert_eq!(std::fs::read(path.join("owned")).unwrap(), b"mine");
        std::fs::remove_file(path.join("owned")).unwrap();
        std::fs::remove_dir(&path).unwrap();
        std::fs::rename(&moved, &path).unwrap();
        stage.cleanup().unwrap();
    }

    #[test]
    fn staging_guard_removes_output_on_drop() {
        let temp = tempfile::tempdir().expect("temp dir");
        let output = temp.path().join("output");
        let path;
        {
            let staging = ExtractionStaging::create_for(&output).expect("staging");
            path = staging.path().to_path_buf();
            std::fs::write(path.join("partial.txt"), b"partial").expect("partial");
        }
        assert!(!path.exists());
    }

    #[cfg(windows)]
    #[test]
    fn volume_root_staging_stays_on_the_selected_volume() {
        let root = std::env::current_dir()
            .expect("current directory")
            .ancestors()
            .last()
            .expect("volume root")
            .to_path_buf();
        let staging = ExtractionStaging::create_for(&root).expect("root staging");
        assert_eq!(staging.path().parent(), Some(root.as_path()));
    }

    #[cfg(windows)]
    #[test]
    fn staging_directory_is_hidden_from_explorer() {
        let temp = tempfile::tempdir().expect("temp dir");
        let output = temp.path().join("output");
        let staging = ExtractionStaging::create_for(&output).expect("staging");
        let wide = wide_path(staging.path());

        // SAFETY: `wide` is a live, NUL-terminated UTF-16 path buffer.
        let attributes = unsafe { GetFileAttributesW(wide.as_ptr()) };
        assert_ne!(attributes, INVALID_FILE_ATTRIBUTES);
        assert_ne!(attributes & FILE_ATTRIBUTE_HIDDEN, 0);
        assert_ne!(attributes & FILE_ATTRIBUTE_NOT_CONTENT_INDEXED, 0);
    }

    #[test]
    fn full_extraction_preserves_empty_directories_but_filtered_layout_prunes_them() {
        for (preserve_paths, filter, expected) in [(true, None, true), (false, None, false), (true, Some("*.txt"), false)] {
            let temp = tempfile::tempdir().unwrap();
            let staging = temp.path().join("staging");
            std::fs::create_dir_all(staging.join("资料/空目录")).unwrap();
            std::fs::write(temp.path().join("source.zip"), b"resource-size fixture").unwrap();
            let options = DecompressOptions {
                preserve_paths, file_filter: filter.map(str::to_owned), ..Default::default()
            };
            prepare_staging_layout(&temp.path().join("source.zip"), &staging, &options).unwrap();
            assert_eq!(staging.join("资料/空目录").is_dir(), expected);
        }
    }

    #[test]
    fn zpaq1537_selected_empty_directory_is_published_without_unselected_remnants() {
        for with_file in [false,true] {
            let temp=tempfile::tempdir().unwrap();let source=temp.path().join("source.zpaq");std::fs::write(&source,b"resource fixture").unwrap();let staging=temp.path().join("staging");
            std::fs::create_dir_all(staging.join("资料/保留空目录")).unwrap();std::fs::create_dir_all(staging.join("资料/未选空目录")).unwrap();
            let mut selected=vec!["资料/保留空目录".into()];if with_file{std::fs::write(staging.join("资料/说明.txt"),b"selected").unwrap();selected.push("资料/说明.txt".into());}
            let options=DecompressOptions{zpaq_catalog_id:Some("a".repeat(64)),zpaq_snapshot:Some(crate::models::compression::ZpaqSnapshot{version:1,date:20261020130000}),selected_entries:selected,preserve_paths:true,..Default::default()};
            prepare_staging_layout(&source,&staging,&options).unwrap();assert!(staging.join("资料/保留空目录").is_dir());assert!(!staging.join("资料/未选空目录").exists());assert_eq!(staging.join("资料/说明.txt").is_file(),with_file);
        }
    }

    #[test]
    fn staged_resource_scan_counts_directories_and_files() {
        let temp = tempfile::tempdir().expect("temp dir");
        let staging = temp.path().join("staging");
        std::fs::create_dir_all(staging.join("a/b")).expect("directories");
        std::fs::write(staging.join("a/b/file.txt"), b"payload").expect("file");

        assert_eq!(inspect_staged_resources(&staging).unwrap(), (3, 7));
    }

    #[test]
    fn directory_conflict_rejects_blanket_overwrite_and_can_keep_both() {
        let temp = tempfile::tempdir().unwrap();
        let staging = temp.path().join("staging");
        let output = temp.path().join("output");
        std::fs::create_dir_all(&staging).unwrap();
        std::fs::create_dir_all(output.join("contract")).unwrap();
        std::fs::write(output.join("contract/old"), b"old").unwrap();
        std::fs::write(staging.join("contract"), b"new").unwrap();
        let options = DecompressOptions { conflict_policy: "ask".into(), ..Default::default() };
        let mut conflicts = vec![];
        let result = commit_staged_extraction_with_resolutions("archive.zip", &staging, &output,
            &options, &HashMap::new(), Some("overwrite"), |item| conflicts.push(item));
        assert!(result.is_err());
        assert!(conflicts[0].dest_is_dir);
        assert_eq!(commit_staged_extraction_with_resolutions("archive.zip", &staging, &output,
            &options, &HashMap::new(), Some("rename"), |_| panic!()).unwrap(), 3);
        assert_eq!(std::fs::read(output.join("contract/old")).unwrap(), b"old");
        assert_eq!(std::fs::read_dir(output).unwrap().count(), 2);
    }

    #[test]
    fn ask_conflict_reports_without_mutating_destination() {
        let temp = tempfile::tempdir().expect("temp dir");
        let staging = temp.path().join("staging");
        let output = temp.path().join("output");
        std::fs::create_dir_all(&staging).expect("staging");
        std::fs::create_dir_all(&output).expect("output");
        for name in ["same.txt", "second.txt"] {
            std::fs::write(staging.join(name), b"new").expect("staged");
            std::fs::write(output.join(name), b"old").expect("destination");
        }
        let options = DecompressOptions {
            conflict_policy: "ask".to_string(),
            ..Default::default()
        };
        let mut conflicts = Vec::new();

        assert!(
            commit_staged_extraction("archive.zip", &staging, &output, &options, |value| {
                conflicts.push(value)
            },)
            .is_err()
        );
        assert_eq!(std::fs::read(output.join("same.txt")).unwrap(), b"old");
        assert_eq!(std::fs::read(output.join("second.txt")).unwrap(), b"old");
        assert_eq!(conflicts.len(), 2);
        assert!(conflicts.iter().any(|item| item.file_name == "same.txt"));
        assert!(conflicts.iter().any(|item| item.file_name == "second.txt"));
    }

    #[test]
    fn corrected_zip_conflict_uses_original_header_timestamp() {
        use super::super::zip_name_preview::{preview, NameEncoding};
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("legacy.zip");
        let mut writer = zip_aes::ZipWriter::new(std::io::Cursor::new(Vec::new()));
        writer.start_file("abcd.txt", zip_aes::write::SimpleFileOptions::default()
            .last_modified_time(zip_aes::DateTime::from_date_and_time(2020, 3, 4, 5, 6, 8).unwrap())).unwrap();
        let mut bytes = writer.finish().unwrap().into_inner();
        for index in 0..bytes.len() - 7 {
            if bytes[index..].starts_with(b"abcd.txt") {
                bytes[index..index+4].copy_from_slice(b"\xd7\xca\xc1\xcf");
            }
        }
        std::fs::write(&path, bytes).unwrap();
        let choice = preview(&path, NameEncoding::Cp936, &false.into()).unwrap().choice.unwrap();
        let opts = DecompressOptions { zip_name_choice: Some(choice), ..Default::default() };
        let times = zip_source_times(path.to_str().unwrap(), &opts);
        let expected = super::super::native_extraction::zip::system_time(2020, 3, 4, 5, 6, 8).unwrap()
            .duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() as u64;
        assert_eq!(times.get(std::path::Path::new("资料.txt")), Some(&expected));
    }

    #[test]
    fn conflict_dates_come_from_zip_headers_for_nested_and_flat_output() {
        use std::io::Write;
        for preserve_paths in [true, false] {
            let temp = tempfile::tempdir().unwrap();
            let archive_path = temp.path().join("source.zip");
            let mut writer = zip_aes::ZipWriter::new(std::fs::File::create(&archive_path).unwrap());
            writer.start_file("folder/file.txt", zip_aes::write::SimpleFileOptions::default()
                .last_modified_time(zip_aes::DateTime::from_date_and_time(2020, 3, 4, 5, 6, 8).unwrap())).unwrap();
            writer.write_all(b"new").unwrap();
            writer.finish().unwrap();
            let relative = if preserve_paths { "folder/file.txt" } else { "file.txt" };
            let staging = temp.path().join("staging");
            let output = temp.path().join("output");
            std::fs::create_dir_all(staging.join(relative).parent().unwrap()).unwrap();
            std::fs::create_dir_all(output.join(relative).parent().unwrap()).unwrap();
            std::fs::write(staging.join(relative), b"new").unwrap();
            std::fs::write(output.join(relative), b"old").unwrap();
            let options = DecompressOptions { preserve_paths, conflict_policy: "ask".into(), ..Default::default() };
            let mut conflicts = Vec::new();
            assert!(commit_staged_extraction(archive_path.to_str().unwrap(), &staging, &output, &options, |c| conflicts.push(c)).is_err());
            assert_eq!(conflicts.len(), 1);
            let expected = super::super::native_extraction::zip::system_time(2020, 3, 4, 5, 6, 8).unwrap()
                .duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() as u64;
            assert_eq!(conflicts[0].source_modified, expected);
            assert_eq!(std::fs::read(output.join(relative)).unwrap(), b"old");
        }
    }

    #[test]
    fn directory_conflict_never_replaces_contents_and_rolls_back_previous_files() {
        for action in ["overwrite", "skip", "rename"] {
            let temp = tempfile::tempdir().unwrap();
            let staging = temp.path().join("staging");
            let output = temp.path().join("output");
            std::fs::create_dir_all(&staging).unwrap();
            std::fs::create_dir_all(output.join("z.txt/nested")).unwrap();
            std::fs::write(output.join("z.txt/nested/precious.txt"), b"keep me").unwrap();
            std::fs::write(output.join("a.txt"), b"original").unwrap();
            std::fs::write(staging.join("a.txt"), b"replacement").unwrap();
            std::fs::write(staging.join("z.txt"), b"new file").unwrap();
            let options = DecompressOptions { conflict_policy: action.into(), ..Default::default() };
            let result = commit_staged_extraction("archive.zip", &staging, &output, &options, |_| {});
            assert_eq!(std::fs::read(output.join("z.txt/nested/precious.txt")).unwrap(), b"keep me");
            if action == "overwrite" {
                assert!(result.unwrap_err().to_string().contains("不能用文件覆盖整个文件夹"));
                assert_eq!(std::fs::read(output.join("a.txt")).unwrap(), b"original");
                assert_eq!(std::fs::read(staging.join("a.txt")).unwrap(), b"replacement");
                assert_eq!(std::fs::read(staging.join("z.txt")).unwrap(), b"new file");
            } else {
                result.unwrap();
                if action == "rename" {
                    assert_eq!(std::fs::read(output.join("z (1).txt")).unwrap(), b"new file");
                } else {
                    assert!(!output.join("z (1).txt").exists());
                }
            }
        }
    }

    #[test]
    fn batch_review_reprompts_every_conflict_after_a_late_arrival() {
        let root = tempfile::tempdir().unwrap();
        let output = root.path().join("out");
        let stage = root.path().join("staged");
        std::fs::create_dir_all(&output).unwrap();
        std::fs::create_dir_all(&stage).unwrap();
        let options = DecompressOptions { conflict_policy: "ask".into(), ..Default::default() };
        for name in ["first.txt", "late.txt", "skip.txt"] {
            std::fs::write(stage.join(name), b"new").unwrap();
            std::fs::write(output.join(name), b"old").unwrap();
        }
        let key = |name: &str| output.join(name).to_string_lossy().into_owned();
        let mut decisions = HashMap::from([
            (key("first.txt"), "overwrite".to_string()),
            (key("skip.txt"), "skip".to_string()),
        ]);
        let mut seen = Vec::new();
        let result = commit_staged_extraction_with_resolutions("archive.zip", &stage, &output,
            &options, &decisions, None, |conflict| seen.push(conflict.file_name));
        assert!(result.is_err());
        assert_eq!(seen, ["first.txt", "late.txt", "skip.txt"]);
        assert_eq!(std::fs::read(output.join("first.txt")).unwrap(), b"old");
        std::fs::remove_file(output.join("skip.txt")).unwrap();
        decisions.insert(key("late.txt"), "rename".into());
        commit_staged_extraction_with_resolutions("archive.zip", &stage, &output,
            &options, &decisions, None, |_| panic!("all items reviewed")).unwrap();
        assert_eq!(std::fs::read(output.join("first.txt")).unwrap(), b"new");
        assert_eq!(std::fs::read(output.join("late (1).txt")).unwrap(), b"new");
        assert_eq!(std::fs::read(output.join("late.txt")).unwrap(), b"old");
        assert!(!output.join("skip.txt").exists());
    }

    #[test]
    fn resolved_conflicts_commit_once_with_mixed_actions() {
        let temp = tempfile::tempdir().expect("temp dir");
        let staging = temp.path().join("staging");
        let output = temp.path().join("output");
        std::fs::create_dir_all(&staging).expect("staging");
        std::fs::create_dir_all(&output).expect("output");
        for name in ["overwrite.txt", "skip.txt", "rename.txt"] {
            std::fs::write(staging.join(name), format!("new-{name}"))
                .expect("staged file");
            std::fs::write(output.join(name), format!("old-{name}"))
                .expect("destination file");
        }
        let options = DecompressOptions {
            conflict_policy: "ask".to_string(),
            ..Default::default()
        };
        let resolutions = HashMap::from([
            (output.join("overwrite.txt").to_string_lossy().into_owned(), "overwrite".to_string()),
            (output.join("skip.txt").to_string_lossy().into_owned(), "skip".to_string()),
            (output.join("rename.txt").to_string_lossy().into_owned(), "rename".to_string()),
        ]);

        commit_staged_extraction_with_resolutions(
            "archive.zip", &staging, &output, &options, &resolutions, None,
            |_| panic!("every conflict has an explicit resolution"),
        ).expect("resolved commit");

        assert_eq!(std::fs::read_to_string(output.join("overwrite.txt")).unwrap(), "new-overwrite.txt");
        assert_eq!(std::fs::read_to_string(output.join("skip.txt")).unwrap(), "old-skip.txt");
        assert_eq!(std::fs::read_to_string(output.join("rename.txt")).unwrap(), "old-rename.txt");
        assert_eq!(std::fs::read_to_string(output.join("rename (1).txt")).unwrap(), "new-rename.txt");
    }

    #[cfg(windows)]
    #[test]
    fn committed_cleanup_lock_warns_without_changing_published_output() {
        use std::os::windows::fs::OpenOptionsExt;
        let temp = tempfile::tempdir().unwrap();
        let output = temp.path().join("output");
        let mut staging = ExtractionStaging::create_for(&output).unwrap();
        std::fs::create_dir_all(&output).unwrap();
        std::fs::write(output.join("same.txt"), b"old").unwrap();
        std::fs::write(staging.path().join("same.txt"), b"new").unwrap();
        let options = DecompressOptions { conflict_policy: "ask".into(), ..Default::default() };
        let resolutions = HashMap::from([
            (output.join("same.txt").to_string_lossy().into_owned(), "overwrite".into()),
        ]);
        commit_staged_extraction_with_resolutions(
            "archive.zip", staging.path(), &output, &options, &resolutions, None,
            |_| panic!("resolved conflict must not prompt again"),
        ).unwrap();
        let lock_path = staging.path().join("locked.tmp");
        let handle = std::fs::OpenOptions::new().write(true).create_new(true).share_mode(0).open(&lock_path).unwrap();
        let warning = staging.cleanup_after_commit().expect("locked staging must report warning");
        assert!(warning.contains("输出已提交"));
        assert!(warning.contains("无需重新解压"));
        assert!(warning.contains(staging.path().to_string_lossy().as_ref()));
        assert_eq!(std::fs::read(output.join("same.txt")).unwrap(), b"new");
        drop(handle);
        assert!(staging.cleanup_after_commit().is_none());
        assert!(staging.cleanup_after_commit().is_none(), "cleanup remains idempotent");
        assert!(!staging.path().exists());
        assert_eq!(std::fs::read(output.join("same.txt")).unwrap(), b"new");
    }

    #[test]
    #[cfg(windows)]
    fn delivery_rollback_when_target_is_open_without_delete_sharing() {
        use std::os::windows::fs::OpenOptionsExt;
        let temp = tempfile::tempdir().unwrap();
        let stage = temp.path().join("stage");
        let out = temp.path().join("out");
        for (dir, body) in [(&stage, "new"), (&out, "accepted")] {
            std::fs::create_dir(dir).unwrap();
            for name in ["a.txt","b.txt"] {
                std::fs::write(dir.join(name), body).unwrap();
            }
        }
        let held = std::fs::File::options().read(true).share_mode(1).open(out.join("b.txt")).unwrap();
        let options = DecompressOptions { conflict_policy:"overwrite".into(), ..Default::default() };
        let commit = || commit_staged_extraction_with_resolutions("sample.zip",&stage,&out,
            &options,&HashMap::new(),None,|_| {});
        let err = commit().unwrap_err();
        assert!(err.chain().any(|e| e.downcast_ref::<std::io::Error>()
            .is_some_and(|io| io.raw_os_error()==Some(32))), "{err:#}");
        for name in ["a.txt","b.txt"] {
            assert_eq!(std::fs::read(out.join(name)).unwrap(), b"accepted");
            assert_eq!(std::fs::read(stage.join(name)).unwrap(), b"new");
        }
        drop(held);
        assert_eq!(commit().unwrap(), 6);
        for name in ["a.txt","b.txt"] {
            assert_eq!(std::fs::read(out.join(name)).unwrap(), b"new");
        }
    }

    #[test]
    fn delivery_rollback_keeps_new_arrival_between_backup_and_publish() {
        let temp = tempfile::tempdir().unwrap();
        let destination = temp.path().join("报价.txt");
        let backup = temp.path().join("previous.bak");
        std::fs::write(&destination, b"accepted").unwrap();
        std::fs::rename(&destination, &backup).unwrap();
        std::fs::write(&destination, b"new arrival").unwrap();
        let result = rollback_extraction_commit(&[], &[(destination.clone(), Published::observed(&backup))], &[]);
        assert_eq!(std::fs::read(&destination).unwrap(), b"new arrival");
        assert_eq!(std::fs::read(&backup).unwrap(), b"accepted");
        assert!(result.is_err());
    }

    #[test]
    fn delivery_rollback_preserves_replacements_and_edits_for_old_and_new_targets() {
        for existed in [false, true] {
            for mode in ["normal", "replaced", "edited", "staging-occupied"] {
                let temp = tempfile::tempdir().unwrap();
                let path = |name: &str| temp.path().join(name);
                let stage = path("incoming.txt");
                let out = path("报价.txt");
                let backup = path("previous.bak");
                let mut backups = Vec::new();
                if existed {
                    std::fs::write(&out, b"accepted").unwrap();
                    backups.push((out.clone(), Published::move_from(&out, &backup).unwrap()));
                }
                std::fs::write(&stage, b"sent").unwrap();
                let moved = Published::move_from(&stage, &out).unwrap();
                match mode {
                    "edited" => {
                        let time = std::fs::metadata(&out).unwrap().modified().unwrap();
                        std::thread::sleep(std::time::Duration::from_millis(20));
                        std::fs::write(&out, b"user").unwrap();
                        std::fs::File::options().write(true).open(&out).unwrap().set_modified(time).unwrap();
                    }
                    "replaced" => {
                        std::fs::rename(&out, path("old")).unwrap();
                        std::fs::write(&out, b"user").unwrap();
                    }
                    "staging-occupied" => std::fs::write(&stage, b"user").unwrap(),
                    _ => {}
                }
                let result = rollback_extraction_commit(&[], &backups, &[(stage.clone(), moved)]);
                if mode == "normal" {
                    result.unwrap();
                    assert_eq!(std::fs::read(stage).unwrap(), b"sent");
                    if existed { assert_eq!(std::fs::read(out).unwrap(), b"accepted"); }
                    else { assert!(!out.exists()); }
                    assert!(!backup.exists());
                } else {
                    assert!(result.is_err(), "{mode}");
                    if mode == "staging-occupied" {
                        assert_eq!(std::fs::read(stage).unwrap(), b"user");
                        assert_eq!(std::fs::read(out).unwrap(), b"sent");
                    } else {
                        assert!(!stage.exists());
                        assert_eq!(std::fs::read(out).unwrap(), b"user");
                    }
                    if existed { assert_eq!(std::fs::read(backup).unwrap(), b"accepted"); }
                }
            }
        }
    }

    #[test]
    fn delivery_rollback_missing_or_replaced_backup_never_deletes_new_data() {
        for replaced in [false, true] {
            let temp = tempfile::tempdir().unwrap();
            let out = temp.path().join("out");
            let backup = temp.path().join("original");
            std::fs::write(&out, b"accepted").unwrap();
            let saved = Published::move_from(&out, &backup).unwrap();
            std::fs::remove_file(&backup).unwrap();
            if replaced { std::fs::write(&backup, b"unrelated").unwrap(); }
            else { std::fs::write(&out, b"new").unwrap(); }
            assert!(rollback_extraction_commit(&[], &[(out.clone(), saved)], &[]).is_err());
            if replaced {
                assert!(!out.exists());
                assert_eq!(std::fs::read(backup).unwrap(), b"unrelated");
            } else { assert_eq!(std::fs::read(out).unwrap(), b"new"); }
        }
    }

    #[test]
    fn rollback_failures_are_reported_instead_of_silently_ignored() {
        let temp = tempfile::tempdir().expect("temp dir");
        let destination = temp.path().join("destination.txt");
        let missing_backup = temp.path().join("missing.bak");

        let errors =
            rollback_extraction_commit(&[], &[(destination.clone(), Published::observed(&missing_backup))], &[])
                .expect_err("missing backup must be reported");
        assert!(errors.iter().any(|error| {
            error.contains(&destination.to_string_lossy().to_string())
                && error.contains(&missing_backup.to_string_lossy().to_string())
        }));
    }

    #[test]
    fn rollback_does_not_delete_output_when_staging_restore_is_blocked() {
        let temp = tempfile::tempdir().unwrap();
        let source = temp.path().join("source");
        let destination = temp.path().join("destination");
        let backup = temp.path().join("backup");
        std::fs::write(&source, b"unexpected staging occupant").unwrap();
        std::fs::write(&destination, b"new output").unwrap();
        std::fs::write(&backup, b"old output").unwrap();
        assert!(rollback_extraction_commit(&[], &[(destination.clone(), Published::observed(&backup))], &[(source.clone(), Published::observed(&destination))]).is_err());
        assert_eq!(std::fs::read(source).unwrap(), b"unexpected staging occupant");
        assert_eq!(std::fs::read(destination).unwrap(), b"new output");
        assert_eq!(std::fs::read(backup).unwrap(), b"old output");
    }

    #[test]
    fn incomplete_rollback_disables_explicit_and_drop_cleanup() {
        let temp = tempfile::tempdir().unwrap();
        let mut staging = ExtractionStaging::create_for(&temp.path().join("output")).unwrap();
        let path = staging.path().to_path_buf();
        std::fs::write(path.join("backup"), b"keep original").unwrap();
        assert!(!staging.retain_after_incomplete_rollback(&anyhow::anyhow!("ordinary failure")));
        let error = CompressionError::RollbackIncomplete(format!("恢复目录：{}", path.display())).into();
        assert!(staging.retain_after_incomplete_rollback(&error));
        assert!(staging.cleanup().is_err());
        drop(staging);
        assert_eq!(std::fs::read(path.join("backup")).unwrap(), b"keep original");
    }

    #[cfg(windows)]
    #[test]
    fn failed_commit_restores_staging_for_a_complete_retry() {
        use std::os::windows::fs::OpenOptionsExt;
        let temp = tempfile::tempdir().unwrap();
        let staging = temp.path().join("staging");
        let output = temp.path().join("output");
        std::fs::create_dir_all(&staging).unwrap();
        std::fs::create_dir_all(&output).unwrap();
        for name in ["a.txt", "b.txt", "z.txt"] {
            std::fs::write(staging.join(name), format!("new-{name}")).unwrap();
        }
        std::fs::write(output.join("a.txt"), b"original-a").unwrap();
        std::fs::write(output.join("z.txt"), b"original-z").unwrap();
        let handle = std::fs::OpenOptions::new().read(true).share_mode(0).open(output.join("z.txt")).unwrap();
        let options = DecompressOptions { conflict_policy: "overwrite".into(), ..Default::default() };
        let result = commit_staged_extraction_with_resolutions("archive.zip", &staging, &output, &options, &HashMap::new(), None, |_| {});
        assert!(result.is_err());
        assert_eq!(std::fs::read(output.join("a.txt")).unwrap(), b"original-a");
        assert!(!output.join("b.txt").exists());
        for name in ["a.txt", "b.txt", "z.txt"] {
            assert_eq!(std::fs::read(staging.join(name)).unwrap(), format!("new-{name}").as_bytes());
        }
        assert!(!staging.join(".rollback").exists());
        drop(handle);
        commit_staged_extraction_with_resolutions("archive.zip", &staging, &output, &options, &HashMap::new(), None, |_| {}).unwrap();
        for name in ["a.txt", "b.txt", "z.txt"] {
            assert_eq!(std::fs::read(output.join(name)).unwrap(), format!("new-{name}").as_bytes());
        }
    }

    #[cfg(windows)]
    #[test]
    fn rollback_restores_the_original_mark_of_web_stream() {
        use crate::services::mark_of_web;

        let temp = tempfile::tempdir().expect("temp dir");
        let archive = temp.path().join("download.zip");
        std::fs::write(&archive, b"archive").expect("archive fixture");
        let internet_zone = b"[ZoneTransfer]\r\nZoneId=3\r\n";
        std::fs::write(
            format!("{}:Zone.Identifier", archive.display()),
            internet_zone,
        )
        .expect("archive zone stream");
        let mark = mark_of_web::read_from(&archive)
            .expect("read archive mark")
            .expect("archive is marked");

        let staging = temp.path().join("staging");
        let output = temp.path().join("output");
        std::fs::create_dir_all(staging.join("z")).expect("staging tree");
        std::fs::create_dir_all(&output).expect("output tree");
        std::fs::write(staging.join("a.txt"), b"new").expect("staged overwrite");
        std::fs::write(staging.join("z/child.txt"), b"child").expect("later staged file");
        mark_of_web::propagate_to_tree(&staging, &mark, || false).expect("propagate mark");

        let destination = output.join("a.txt");
        let original_zone = b"[ZoneTransfer]\r\nZoneId=2\r\n";
        std::fs::write(&destination, b"old").expect("old destination");
        std::fs::write(
            format!("{}:Zone.Identifier", destination.display()),
            original_zone,
        )
        .expect("original destination zone stream");
        std::fs::write(output.join("z"), b"blocks directory creation").expect("blocking file");

        let result = commit_staged_extraction(
            "archive.zip",
            &staging,
            &output,
            &DecompressOptions {
                overwrite_existing: true,
                conflict_policy: "overwrite".to_string(),
                ..Default::default()
            },
            |_| {},
        );

        assert!(result.is_err());
        assert_eq!(std::fs::read(&destination).unwrap(), b"old");
        assert_eq!(
            std::fs::read(format!("{}:Zone.Identifier", destination.display())).unwrap(),
            original_zone
        );
        assert!(!output.join("z/child.txt").exists());
    }

    #[test]
    fn extract_only_newer_handles_older_equal_and_newer_staged_files() {
        let scenarios = [
            ("older", 1_000, 2_000, b"destination".as_slice()),
            ("equal", 2_000, 2_000, b"destination".as_slice()),
            ("newer", 3_000, 2_000, b"staged".as_slice()),
        ];

        for (name, staged_seconds, destination_seconds, expected) in scenarios {
            let temp = tempfile::tempdir().expect("temp dir");
            let staging = temp.path().join("staging");
            let output = temp.path().join("output");
            std::fs::create_dir_all(&staging).expect("staging");
            std::fs::create_dir_all(&output).expect("output");
            let staged = staging.join("same.txt");
            let destination = output.join("same.txt");
            std::fs::write(&staged, b"staged").expect("staged fixture");
            std::fs::write(&destination, b"destination").expect("destination fixture");
            filetime::set_file_mtime(
                &staged,
                filetime::FileTime::from_unix_time(staged_seconds, 0),
            )
            .expect("staged timestamp");
            filetime::set_file_mtime(
                &destination,
                filetime::FileTime::from_unix_time(destination_seconds, 0),
            )
            .expect("destination timestamp");

            commit_staged_extraction(
                "archive.7z",
                &staging,
                &output,
                &DecompressOptions {
                    extract_only_newer: true,
                    overwrite_existing: true,
                    conflict_policy: "overwrite".to_string(),
                    ..Default::default()
                },
                |_| panic!("extract-only-newer must not request conflict resolution"),
            )
            .unwrap_or_else(|error| panic!("{name} scenario failed: {error}"));

            assert_eq!(
                std::fs::read(&destination).expect("committed destination"),
                expected,
                "{name} scenario"
            );
        }
    }

    #[test]
    fn compiled_file_filter_preserves_multi_pattern_matching() {
        let filter = compile_file_filter(Some("*.txt; assets/*.PNG"));

        assert!(matches_compiled_file_filter(
            Path::new("notes/readme.TXT"),
            &filter,
        ));
        assert!(matches_compiled_file_filter(
            Path::new("assets/logo.png"),
            &filter,
        ));
        assert!(!matches_compiled_file_filter(
            Path::new("assets/logo.svg"),
            &filter,
        ));
        assert!(matches_compiled_file_filter(Path::new("anything.bin"), &[]));
    }

    #[test]
    fn selected_entries_are_exact_safe_archive_paths() {
        let selected = vec!["docs/readme.txt".to_string(), "images".to_string()];
        assert!(matches_selected_entries(
            Path::new("docs/readme.txt"),
            &selected
        ));
        assert!(matches_selected_entries(
            Path::new("images/icon.png"),
            &selected
        ));
        assert!(!matches_selected_entries(
            Path::new("docs/readme.txt.bak"),
            &selected
        ));
        assert!(!matches_selected_entries(
            Path::new("other/icon.png"),
            &selected
        ));
        assert!(!matches_selected_entries(
            Path::new("../docs/readme.txt"),
            &selected
        ));
    }

    #[test]
    fn archive_opening_selected_folders_preserve_empty_children_and_exclude_other_folders() {
        let temp=tempfile::tempdir().unwrap();let staging=temp.path().join("staging");
        std::fs::create_dir_all(staging.join("资料/空目录/内层")).unwrap();
        std::fs::create_dir_all(staging.join("未选空目录")).unwrap();
        let source=temp.path().join("source.zip");std::fs::write(&source,b"fixture").unwrap();
        let options=DecompressOptions{selected_entries:vec!["资料/".into()],preserve_paths:true,..Default::default()};
        prepare_staging_layout(&source,&staging,&options).unwrap();
        assert!(staging.join("资料/空目录/内层").is_dir());assert!(!staging.join("未选空目录").exists());
    }

    #[test]
    fn pane_extraction_keeps_only_the_selected_subtrees_and_renames_conflicts() {
        let tmp = tempfile::tempdir().unwrap();
        let stage = tmp.path().join("stage");
        let out = tmp.path().join("out");
        let archive = tmp.path().join("demo.zip");
        std::fs::write(&archive, [1; 256]).unwrap();
        std::fs::create_dir_all(&out).unwrap();
        std::fs::write(out.join("cover.jpg"), b"old").unwrap();
        for file in ["a/b/cover.jpg", "other/cover.jpg", "a/b/pics/sub/test.jpg", "a/b/skip.txt"] {
            std::fs::create_dir_all(stage.join(file).parent().unwrap()).unwrap();
            std::fs::write(stage.join(file), file).unwrap();
        }
        std::fs::create_dir_all(stage.join("a/b/pics/empty")).unwrap();
        std::fs::create_dir_all(stage.join("a/b/blank")).unwrap();
        let options = DecompressOptions {
            preserve_paths: true,
            conflict_policy: "rename".into(),
            selected_entries: vec!["a/b/cover.jpg".into(), "other/cover.jpg".into(),
                "a/b/pics/sub/test.jpg".into(), "a/b/pics/empty/".into(), "a/b/blank/".into()],
            pane_roots: vec![r"a\b\cover.jpg".into(), "other/cover.jpg".into(),
                "a/b/pics/".into(), "a/b/pics/sub/test.jpg".into(), "a/b/blank/".into()],
            ..Default::default()
        };
        prepare_staging_layout(&archive, &stage, &options).unwrap();
        commit_staged_extraction("demo.zip", &stage, &out, &options, |_| {}).unwrap();
        assert_eq!(std::fs::read(out.join("cover.jpg")).unwrap(), b"old");
        assert_eq!(std::fs::read_to_string(out.join("cover (1).jpg")).unwrap(), "a/b/cover.jpg");
        assert_eq!(std::fs::read_to_string(out.join("cover (2).jpg")).unwrap(), "other/cover.jpg");
        assert!(out.join("pics/sub/test.jpg").is_file());
        assert!(out.join("pics/empty").is_dir() && out.join("blank").is_dir());
        for unwanted in ["a", "other", "skip.txt", "test.jpg"] {
            assert!(!out.join(unwanted).exists());
        }
    }

    #[test]
    fn staging_layout_keeps_only_exact_selected_files() {
        let temp = tempfile::tempdir().expect("temp dir");
        let staging = temp.path().join("staging");
        std::fs::create_dir_all(staging.join("docs")).unwrap();
        std::fs::create_dir_all(staging.join("images")).unwrap();
        std::fs::write(staging.join("docs/readme.txt"), b"keep").unwrap();
        std::fs::write(staging.join("docs/notes.txt"), b"remove").unwrap();
        std::fs::write(staging.join("images/icon.png"), b"remove").unwrap();
        let archive = temp.path().join("fixture.zip");
        std::fs::write(&archive, b"fixture").unwrap();

        prepare_staging_layout(
            &archive,
            &staging,
            &DecompressOptions {
                preserve_paths: true,
                selected_entries: vec!["docs/readme.txt".to_string()],
                ..Default::default()
            },
        )
        .unwrap();

        assert!(staging.join("docs/readme.txt").is_file());
        assert!(!staging.join("docs/notes.txt").exists());
        assert!(!staging.join("images/icon.png").exists());
    }

    #[test]
    fn staging_layout_rejects_empty_explicit_selection_results() {
        let temp = tempfile::tempdir().expect("temp dir");
        let staging = temp.path().join("staging");
        std::fs::create_dir_all(&staging).unwrap();
        std::fs::write(staging.join("actual.txt"), b"payload").unwrap();
        let archive = temp.path().join("fixture.zip");
        std::fs::write(&archive, b"fixture").unwrap();

        let error = prepare_staging_layout(
            &archive,
            &staging,
            &DecompressOptions {
                preserve_paths: true,
                selected_entries: vec!["missing.txt".to_string()],
                ..Default::default()
            },
        )
        .expect_err("an explicit selection must never report success with no output");

        assert!(error.to_string().contains("selected archive entries"));
    }
}
