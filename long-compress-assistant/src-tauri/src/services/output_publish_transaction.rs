use std::path::{Path, PathBuf};

use thiserror::Error;
use super::published_file::{undo_files, Published};

#[derive(Debug, Error)]
pub(crate) enum PublishError {
    #[error("output publication was cancelled")]
    Cancelled,
    #[error("verified staged output is missing or is not a regular file: {0}")]
    InvalidStagedOutput(PathBuf),
    #[error("staged output must be created beside its final destination")]
    CrossDirectoryPublish,
    #[error("output appeared while processing was running; it was not overwritten: {0}")]
    TargetAppeared(PathBuf),
    #[error(transparent)]
    Io(#[from] std::io::Error),
}

pub(crate) fn staged_output_path(final_output: &Path, namespace: &str) -> Result<PathBuf, PublishError> {
    let parent = final_output.parent().unwrap_or_else(|| Path::new("."));
    let file_name = final_output
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or_else(|| PublishError::InvalidStagedOutput(final_output.to_path_buf()))?;
    let safe_namespace: String = namespace
        .chars()
        .filter(|value| value.is_ascii_alphanumeric() || *value == '-')
        .collect();
    let safe_namespace = if safe_namespace.is_empty() {
        "publish"
    } else {
        &safe_namespace
    };

    Ok(parent.join(format!(
        ".{}-{}.{}",
        safe_namespace,
        uuid::Uuid::new_v4(),
        file_name
    )))
}

fn transaction_family_prefix(staged_output: &Path) -> Option<String> {
    let file_name = staged_output.file_name()?.to_str()?;
    let (transaction_id, _) = file_name.strip_prefix('.')?.split_once('.')?;
    let uuid_start = transaction_id.len().checked_sub(36)?;
    uuid::Uuid::parse_str(transaction_id.get(uuid_start..)?).ok()?;
    Some(format!(".{}.", transaction_id))
}

fn staged_output_belongs_to_destination(staged_output: &Path, final_output: &Path) -> bool {
    let Some(final_name) = final_output.file_name().and_then(|name| name.to_str()) else {
        return false;
    };
    let Some(staged_name) = staged_output.file_name().and_then(|name| name.to_str()) else {
        return false;
    };
    transaction_family_prefix(staged_output)
        .and_then(|prefix| staged_name.strip_prefix(&prefix))
        .is_some_and(|staged_final_name| staged_final_name == final_name)
}

pub(crate) fn cleanup_staged_output_family(staged_output: &Path) {
    let Some(family_prefix) = transaction_family_prefix(staged_output) else {
        return;
    };
    let _ = std::fs::remove_file(staged_output);

    let Some(parent) = staged_output.parent() else {
        return;
    };
    let Some(file_name) = staged_output.file_name().and_then(|name| name.to_str()) else {
        return;
    };
    if let Ok(entries) = std::fs::read_dir(parent) {
        for entry in entries.flatten() {
            let candidate = entry.path();
            let name = candidate
                .file_name()
                .and_then(|value| value.to_str())
                .unwrap_or("");
            let belongs_to_transaction = name.starts_with(file_name)
                || name.starts_with(&family_prefix);
            if belongs_to_transaction {
                let _ = std::fs::remove_file(candidate);
            }
        }
    }
}

/// A .zip and a .zip.001 can both be absent while an old .z01 is present.
/// Check both naming conventions before creating any member of a new family.
pub(crate) fn check_zip_family(output: &Path) -> Result<(), PublishError> {
    if !output.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("zip") || ext.eq_ignore_ascii_case("zipx")) {
        return Ok(());
    }
    if output.parent().is_some_and(|parent| !parent.exists()) {
        return Ok(());
    }
    let paths = super::archive_volumes::volume_paths(output)
        .map_err(|_| PublishError::InvalidStagedOutput(output.to_owned()))?;
    if let Some((_, existing)) = paths.first() {
        return Err(PublishError::TargetAppeared(existing.clone()));
    }
    Ok(())
}

pub(crate) fn publish_verified_file(
    staged_output: &Path,
    final_output: &Path,
    is_cancelled: impl FnOnce() -> bool,
) -> Result<(), PublishError> {
    let result = (|| {
        if is_cancelled() {
            return Err(PublishError::Cancelled);
        }
        if staged_output.parent() != final_output.parent() {
            return Err(PublishError::CrossDirectoryPublish);
        }
        if !staged_output_belongs_to_destination(staged_output, final_output) {
            return Err(PublishError::InvalidStagedOutput(staged_output.to_path_buf()));
        }
        let metadata = std::fs::symlink_metadata(staged_output)
            .map_err(|_| PublishError::InvalidStagedOutput(staged_output.to_path_buf()))?;
        if !metadata.file_type().is_file() || metadata.file_type().is_symlink() {
            return Err(PublishError::InvalidStagedOutput(staged_output.to_path_buf()));
        }
        if final_output.exists() {
            return Err(PublishError::TargetAppeared(final_output.to_path_buf()));
        }

        check_zip_family(final_output)?;
        #[cfg(windows)]
        transfer_no_replace(staged_output, final_output)?;
        #[cfg(not(windows))]
        std::fs::rename(staged_output, final_output)?;
        Ok(())
    })();

    if result.is_err() {
        cleanup_staged_output_family(staged_output);
    }
    result
}

pub(super) fn publish_part(source: &Path, target: &Path) -> Result<Published, PublishError> {
    Published::move_from(source, target).map_err(|error| {
        if error.kind() == std::io::ErrorKind::AlreadyExists {
            PublishError::TargetAppeared(target.to_path_buf())
        } else {
            PublishError::Io(error)
        }
    })
}

fn finish_parts(staged: &Path, published: &[Published], result: Result<(), PublishError>) -> Result<(), PublishError> {
    let rollback = if result.is_err() { undo_files(published) } else { Ok(()) };
    cleanup_staged_output_family(staged);
    rollback?;
    result
}

/// Publish a numeric volume set without overwriting any destination. This is
/// rollback-capable, not an atomic multi-file filesystem transaction.
pub(crate) fn publish_verified_volumes(
    staged: &Path,
    destination: &Path,
    mut is_cancelled: impl FnMut() -> bool,
) -> Result<(), PublishError> {
    if staged.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("swm")) {
        let mut published = Vec::new();
        let result = (|| {
            if staged.parent() != destination.parent() { return Err(PublishError::CrossDirectoryPublish); }
            if !staged_output_belongs_to_destination(staged, destination) { return Err(PublishError::InvalidStagedOutput(staged.to_path_buf())); }
            let parts = crate::services::archive_volumes::complete_volume_paths(staged).map_err(|_| PublishError::InvalidStagedOutput(staged.to_path_buf()))?;
            if let Some((_, path)) = crate::services::archive_volumes::volume_paths(destination).map_err(|_| PublishError::InvalidStagedOutput(destination.to_path_buf()))?.first() { return Err(PublishError::TargetAppeared(path.clone())); }
            for (i, source) in parts.iter().enumerate() {
                if is_cancelled() { return Err(PublishError::Cancelled); }
                let target = if i == 0 { destination.to_path_buf() } else { destination.with_file_name(format!("{}{}.{}", destination.file_stem().unwrap().to_string_lossy(), i+1, destination.extension().unwrap().to_string_lossy())) };
                published.push(publish_part(source, &target)?);
            }
            if is_cancelled() { return Err(PublishError::Cancelled); }
            Ok(())
        })();
        return finish_parts(staged, &published, result);
    }
    if staged.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("zip") || ext.eq_ignore_ascii_case("zipx"))
        && (staged.is_file() || crate::services::archive_volumes::volume_paths(staged).is_ok_and(|paths|
            paths.iter().any(|(_, path)| path.extension().is_some_and(|ext| ext.to_string_lossy().starts_with('z')))))
    {
        return publish_standard_zip(staged, destination, is_cancelled);
    }
    let mut published = Vec::new();
    let result = (|| {
        if staged.parent() != destination.parent() {
            return Err(PublishError::CrossDirectoryPublish);
        }
        if !staged_output_belongs_to_destination(staged, destination) {
            return Err(PublishError::InvalidStagedOutput(staged.to_path_buf()));
        }
        let parent = staged.parent().unwrap_or_else(|| Path::new("."));
        check_zip_family(destination)?;
        let rar = destination.extension().is_some_and(|extension| extension.eq_ignore_ascii_case("rar"));
        let prefix = if rar { format!("{}.part", staged.file_stem().unwrap().to_string_lossy()) }
            else { format!("{}.", staged.file_name().unwrap().to_string_lossy()) };
        let final_prefix = if rar { format!("{}.part", destination.file_stem().unwrap().to_string_lossy()) }
            else { format!("{}.", destination.file_name().unwrap().to_string_lossy()) };
        let mut parts = Vec::new();
        let mut recovery = Vec::new();
        for entry in std::fs::read_dir(parent)? {
            let entry = entry?;
            let name = entry.file_name();
            let name = name.to_string_lossy();
            if name == destination.file_name().unwrap().to_string_lossy()
                || name.to_ascii_lowercase().strip_prefix(&final_prefix.to_ascii_lowercase()).is_some_and(|suffix| {
                    let number = if rar { suffix.strip_suffix(".rar").or_else(|| suffix.strip_suffix(".rev")).unwrap_or("") } else { suffix };
                    !number.is_empty() && number.bytes().all(|value| value.is_ascii_digit())
                }) {
                return Err(PublishError::TargetAppeared(entry.path()));
            }
            if let Some(suffix) = name.strip_prefix(&prefix) {
                if rar && suffix.to_ascii_lowercase().ends_with(".rev") {
                    let number = &suffix[..suffix.len()-4];
                    let index = number.parse::<usize>().map_err(|_| PublishError::InvalidStagedOutput(entry.path()))?;
                    let metadata = std::fs::symlink_metadata(entry.path())?;
                    if index == 0 || !metadata.file_type().is_file() || metadata.len() == 0 { return Err(PublishError::InvalidStagedOutput(entry.path())); }
                    recovery.push((index, entry.path(), parent.join(format!("{final_prefix}{suffix}"))));
                    continue;
                }
                let number = if rar { suffix.rsplit_once('.').filter(|(_, ext)| ext.eq_ignore_ascii_case("rar")).map(|(number, _)| number).unwrap_or("") } else { suffix };
                let index = number.parse::<usize>().map_err(|_| PublishError::InvalidStagedOutput(entry.path()))?;
                let metadata = std::fs::symlink_metadata(entry.path())?;
                if !metadata.file_type().is_file() || metadata.len() == 0 || (!rar && suffix != format!("{index:03}")) {
                    return Err(PublishError::InvalidStagedOutput(entry.path()));
                }
                parts.push((index, entry.path(), parent.join(format!("{final_prefix}{suffix}"))));
            }
        }
        parts.sort_by_key(|part| part.0);
        if parts.is_empty() || parts.iter().enumerate().any(|(index, part)| part.0 != index + 1) {
            return Err(PublishError::InvalidStagedOutput(staged.to_path_buf()));
        }
        recovery.sort_by_key(|part| part.0);
        if recovery.iter().enumerate().any(|(index, part)| part.0 != index + 1) { return Err(PublishError::InvalidStagedOutput(staged.to_path_buf())); }
        parts.extend(recovery);
        for (_, source, target) in &parts {
            if is_cancelled() { return Err(PublishError::Cancelled); }
            // Explicitly omit REPLACE_EXISTING (std::fs::rename replaces files).
            // Moving also supports FAT/exFAT without requiring hard links.
            published.push(publish_part(source, target)?);
        }
        if is_cancelled() { return Err(PublishError::Cancelled); }
        Ok(())
    })();
    finish_parts(staged, &published, result)
}

pub(crate) fn transfer_no_replace(source: &Path, target: &Path) -> Result<(), PublishError> {
    #[cfg(windows)]
    let transfer = {
        use std::os::windows::ffi::OsStrExt;
        // canonicalize supplies Windows' extended-length drive/UNC prefix. The
        // staged name can exceed MAX_PATH even when the final name is short.
        let source_path = source.canonicalize()?;
        let parent = target.parent().filter(|path| !path.as_os_str().is_empty()).unwrap_or_else(|| Path::new("."));
        let target_path = parent.canonicalize()?.join(target.file_name().ok_or_else(|| std::io::Error::new(std::io::ErrorKind::InvalidInput,"output filename is missing"))?);
        let source_wide: Vec<u16> = source_path.as_os_str().encode_wide().chain(Some(0)).collect();
        let target_wide: Vec<u16> = target_path.as_os_str().encode_wide().chain(Some(0)).collect();
        // Deliberately omit REPLACE_EXISTING; supports FAT/exFAT too.
        let moved = unsafe { windows_sys::Win32::Storage::FileSystem::MoveFileExW(source_wide.as_ptr(), target_wide.as_ptr(), 0) };
        if moved == 0 { Err(std::io::Error::last_os_error()) } else { Ok(()) }
    };
    #[cfg(not(windows))]
    let transfer = std::fs::hard_link(source, target);
    transfer.map_err(|error| if error.kind() == std::io::ErrorKind::AlreadyExists {
        PublishError::TargetAppeared(target.to_path_buf())
    } else { PublishError::Io(error) })
}

fn publish_standard_zip(staged: &Path, destination: &Path, mut cancelled: impl FnMut() -> bool) -> Result<(), PublishError> {
    let mut published = Vec::new();
    let result = (|| {
        if staged.parent() != destination.parent() { return Err(PublishError::CrossDirectoryPublish); }
        if !staged_output_belongs_to_destination(staged, destination) { return Err(PublishError::InvalidStagedOutput(staged.to_path_buf())); }
        if destination.exists() { return Err(PublishError::TargetAppeared(destination.to_path_buf())); }
        if let Some((_, path)) = crate::services::archive_volumes::volume_paths(destination)
            .map_err(|_| PublishError::InvalidStagedOutput(destination.to_path_buf()))?.first() {
            return Err(PublishError::TargetAppeared(path.clone()));
        }
        let paths = crate::services::archive_volumes::complete_volume_paths(staged)
            .map_err(|_| PublishError::InvalidStagedOutput(staged.to_path_buf()))?;
        for source in paths {
            if cancelled() { return Err(PublishError::Cancelled); }
            let metadata = std::fs::symlink_metadata(&source)?;
            if !metadata.file_type().is_file() { return Err(PublishError::InvalidStagedOutput(source)); }
            let target = if source == staged { destination.to_path_buf() }
                else { destination.with_extension(source.extension().unwrap()) };
            published.push(publish_part(&source, &target)?);
        }
        if cancelled() { return Err(PublishError::Cancelled); }
        Ok(())
    })();
    finish_parts(staged, &published, result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn delivery_volumes_preserve_external_changes_on_cancel_and_late_conflict() {
        let samples = Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures/archives");
        for ext in ["7z", "zip", "swm", "rar"] {
            for mode in ["cancel", "conflict", "edited", "ordinary-cancel"] {
                let temp = tempfile::tempdir().unwrap();
                let target = temp.path().join(format!("交付.{ext}"));
                let staged = staged_output_path(&target, "pack").unwrap();
                let (first, second) = match ext {
                    "zip" => {
                        for suffix in ["z01", "z02", "z03", "zip"] {
                            std::fs::copy(samples.join(format!("partial-zip-1413/AES256/完整卷组.{suffix}")),
                                staged.with_extension(suffix)).unwrap();
                        }
                        (target.with_extension("z01"), target.with_extension("z02"))
                    }
                    "swm" => {
                        for suffix in ["", "2", "3"] {
                            std::fs::copy(samples.join(format!("native-swm-1529/xpress/install{suffix}.swm")),
                                staged.with_file_name(format!("{}{suffix}.swm", staged.file_stem().unwrap().to_string_lossy()))).unwrap();
                        }
                        (target.clone(), target.with_file_name("交付2.swm"))
                    }
                    _ => {
                        let member = |base: &Path, i: usize| if ext == "rar" {
                            base.with_extension(format!("part{i:02}.rar"))
                        } else { base.with_extension(format!("7z.{i:03}")) };
                        for i in 1..=2 { std::fs::write(member(&staged, i), b"original").unwrap(); }
                        (member(&target, 1), member(&target, 2))
                    }
                };
                let mut reached = false;
                let result = publish_verified_volumes(&staged, &target, || {
                    if reached || !first.exists() { return false; }
                    reached = true;
                    if mode == "ordinary-cancel" { return true; }
                    if mode != "edited" { std::fs::rename(&first, temp.path().join("held")).unwrap(); }
                    std::fs::write(&first, b"external").unwrap();
                    if mode == "conflict" { std::fs::write(&second, b"other").unwrap(); }
                    mode != "conflict"
                });
                assert!(reached, "{ext} {mode}: {result:?}");
                if mode == "ordinary-cancel" {
                    assert!(matches!(result, Err(PublishError::Cancelled)));
                    assert!(!first.exists());
                } else {
                    assert!(result.unwrap_err().to_string().contains("未删除"));
                    assert_eq!(std::fs::read(&first).unwrap(), b"external");
                }
                if mode == "conflict" { assert_eq!(std::fs::read(&second).unwrap(), b"other"); }
                else { assert!(!second.exists()); }
            }
        }
    }

    #[test]
    fn rar_volumes_publish_together_and_preserve_existing_parts_on_failure() {
        for scenario in ["success", "conflict", "gap", "cancel", "recovery-conflict", "recovery-cancel"] {
            let temp = tempfile::tempdir().unwrap();
            let target = temp.path().join("资料.rar");
            let staged = staged_output_path(&target, "rar").unwrap();
            let part = |base: &Path, index: usize| base.with_file_name(format!("{}.part{index:02}.rar", base.file_stem().unwrap().to_string_lossy()));
            for index in 1..=3 {
                if scenario != "gap" || index != 2 { std::fs::write(part(&staged, index), [index as u8; 8]).unwrap(); }
            }
            let recovery = |base: &Path, index: usize| base.with_file_name(format!("{}.part{index:02}.rev", base.file_stem().unwrap().to_string_lossy()));
            for index in 1..=2 { std::fs::write(recovery(&staged, index), b"recovery").unwrap(); }
            if scenario == "conflict" { std::fs::write(part(&target, 2), b"existing").unwrap(); }
            if scenario == "recovery-conflict" { std::fs::write(recovery(&target, 2), b"existing recovery").unwrap(); }
            let mut checks = 0;
            let result = publish_verified_volumes(&staged, &target, || { checks += 1; (scenario == "cancel" && checks == 2) || (scenario == "recovery-cancel" && checks == 5) });
            assert_eq!(result.is_ok(), scenario == "success");
            for index in 1..=3 {
                assert!(!part(&staged, index).exists());
                if scenario == "success" { assert_eq!(std::fs::read(part(&target, index)).unwrap(), [index as u8; 8]); }
                else if scenario == "conflict" && index == 2 { assert_eq!(std::fs::read(part(&target, index)).unwrap(), b"existing"); }
                else { assert!(!part(&target, index).exists()); }
            }
            for index in 1..=2 {
                assert!(!recovery(&staged, index).exists());
                if scenario == "success" { assert_eq!(std::fs::read(recovery(&target, index)).unwrap(), b"recovery"); }
                else if scenario == "recovery-conflict" && index == 2 { assert_eq!(std::fs::read(recovery(&target, index)).unwrap(), b"existing recovery"); }
                else { assert!(!recovery(&target, index).exists()); }
            }
        }
    }

    #[test]
    fn delivery_refuses_old_zip_siblings_before_single_or_split_publication() {
        for (name, other) in [("交付.zip", "交付.Z01"), ("交付.zipx", "交付.zx02"), ("交付.zip", "交付.zip.002")] {
            for split in [false, true] {
                let temp = tempfile::tempdir().unwrap();
                let target = temp.path().join(name);
                let neighbor = temp.path().join(other);
                std::fs::write(&neighbor, b"original").unwrap();
                let stage = staged_output_path(&target, "compress").unwrap();
                let numeric = |path: &Path| PathBuf::from(format!("{}.001", path.display()));
                let content = if split { numeric(&stage) } else { stage.clone() };
                std::fs::write(&content, b"new").unwrap();
                let result = if split { publish_verified_volumes(&stage, &target, || false) }
                    else { publish_verified_file(&stage, &target, || false) };
                assert!(matches!(result, Err(PublishError::TargetAppeared(_))), "{name} {other} {split}");
                assert!(!target.exists() && !numeric(&target).exists() && !content.exists());
                assert_eq!(std::fs::read(&neighbor).unwrap(), b"original");
            }
        }
    }

    #[test]
    fn volume_publication_handles_success_conflict_cancellation_and_gaps() {
        for scenario in ["success", "conflict", "cancel", "gap", "late-conflict"] {
            let temp = tempfile::tempdir().unwrap();
            let target = temp.path().join("archive.zip");
            let staged = staged_output_path(&target, "compress").unwrap();
            let part = |base: &Path, index: usize| PathBuf::from(format!("{}.{index:03}", base.display()));
            for index in 1..=3 {
                if scenario != "gap" || index != 2 {
                    std::fs::write(part(&staged, index), vec![index as u8; 10]).unwrap();
                }
            }
            if scenario == "conflict" { std::fs::write(part(&target, 2), b"user data").unwrap(); }
            let mut checks = 0;
            let result = publish_verified_volumes(&staged, &target, || {
                checks += 1;
                if scenario == "late-conflict" && checks == 2 {
                    std::fs::write(part(&target, 2), b"user data").unwrap();
                }
                scenario == "cancel" && checks == 2
            });
            assert_eq!(result.is_ok(), scenario == "success", "{scenario}");
            for index in 1..=3 {
                assert!(!part(&staged, index).exists());
                if scenario == "success" {
                    assert_eq!(std::fs::read(part(&target, index)).unwrap(), vec![index as u8; 10]);
                } else if (scenario == "conflict" || scenario == "late-conflict") && index == 2 {
                    assert_eq!(std::fs::read(part(&target, index)).unwrap(), b"user data");
                } else { assert!(!part(&target, index).exists(), "{scenario}: {index}"); }
            }
        }
    }

    #[test]
    fn real_file_publish_preserves_bytes_and_removes_staging() {
        let temp = tempfile::tempdir().expect("temp directory");
        let final_output = temp.path().join("result.bin");
        let staged_output = staged_output_path(&final_output, "media-publish").expect("staging path");
        let expected = (0..=255).cycle().take(1024 * 1024 + 37).collect::<Vec<u8>>();
        std::fs::write(&staged_output, &expected).expect("write staged bytes");

        publish_verified_file(&staged_output, &final_output, || false).expect("publish file");

        assert_eq!(std::fs::read(&final_output).expect("read final bytes"), expected);
        assert!(!staged_output.exists());
    }

    #[test]
    fn target_race_preserves_existing_file_and_cleans_staged_family() {
        let temp = tempfile::tempdir().expect("temp directory");
        let final_output = temp.path().join("result.bin");
        let staged_output = staged_output_path(&final_output, "media-publish").expect("staging path");
        let sidecar = staged_output.with_file_name(format!(
            "{}.001",
            staged_output.file_name().unwrap().to_string_lossy()
        ));
        std::fs::write(&staged_output, b"new bytes").expect("write staged bytes");
        std::fs::write(&sidecar, b"sidecar").expect("write sidecar");
        std::fs::write(&final_output, b"existing bytes").expect("write existing output");

        let error = publish_verified_file(&staged_output, &final_output, || false)
            .expect_err("target race must fail");

        assert!(matches!(error, PublishError::TargetAppeared(_)));
        assert_eq!(std::fs::read(&final_output).unwrap(), b"existing bytes");
        assert!(!staged_output.exists());
        assert!(!sidecar.exists());
    }

    #[test]
    fn cancellation_keeps_destination_absent_and_cleans_staging() {
        let temp = tempfile::tempdir().expect("temp directory");
        let final_output = temp.path().join("result.bin");
        let staged_output = staged_output_path(&final_output, "media-publish").expect("staging path");
        std::fs::write(&staged_output, b"verified but cancelled").expect("write staged bytes");

        let error = publish_verified_file(&staged_output, &final_output, || true)
            .expect_err("cancelled publish must fail");

        assert!(matches!(error, PublishError::Cancelled));
        assert!(!staged_output.exists());
        assert!(!final_output.exists());
    }

    #[test]
    fn missing_staged_file_never_creates_destination() {
        let temp = tempfile::tempdir().expect("temp directory");
        let final_output = temp.path().join("result.bin");
        let staged_output = staged_output_path(&final_output, "media-publish").expect("staging path");

        let error = publish_verified_file(&staged_output, &final_output, || false)
            .expect_err("missing staged output must fail");

        assert!(matches!(error, PublishError::InvalidStagedOutput(_)));
        assert!(!final_output.exists());
    }

    #[test]
    fn arbitrary_neighbor_cannot_be_published_or_family_cleaned() {
        let temp = tempfile::tempdir().expect("temp directory");
        let final_output = temp.path().join("result.bin");
        let arbitrary = temp.path().join("user-file.bin");
        let neighbor = temp.path().join("user-file.bin.backup");
        std::fs::write(&arbitrary, b"not transaction owned").expect("write arbitrary file");
        std::fs::write(&neighbor, b"must survive").expect("write neighbor");

        let error = publish_verified_file(&arbitrary, &final_output, || false)
            .expect_err("arbitrary file must not publish");

        assert!(matches!(error, PublishError::InvalidStagedOutput(_)));
        assert_eq!(std::fs::read(&arbitrary).unwrap(), b"not transaction owned");
        assert_eq!(std::fs::read(&neighbor).unwrap(), b"must survive");
        assert!(!final_output.exists());
    }
}

#[cfg(all(test,windows))]
#[test]
fn zip1534_long_numeric_volume_publication_moves_complete_set_and_preserves_existing_result() {
    let temp=tempfile::tempdir().unwrap();let parent=temp.path().join("用户资料".repeat(20)).join("归档结果".repeat(20));std::fs::create_dir_all(&parent).unwrap();
    let target=parent.join("result.zip");let staged=staged_output_path(&target,"archive-compression").unwrap();assert!(staged.to_string_lossy().len()>260);
    for index in 1..=2 {std::fs::write(format!("{}.{index:03}",staged.display()),format!("part{index}")).unwrap();}
    publish_verified_volumes(&staged,&target,||false).unwrap();
    for index in 1..=2 {assert_eq!(std::fs::read(format!("{}.{index:03}",target.display())).unwrap(),format!("part{index}").as_bytes());}
    let next=staged_output_path(&target,"archive-compression").unwrap();std::fs::write(format!("{}.001",next.display()),b"new").unwrap();assert!(publish_verified_volumes(&next,&target,||false).is_err());assert_eq!(std::fs::read(format!("{}.001",target.display())).unwrap(),b"part1");
}
