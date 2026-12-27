use super::ExtractionRuntime;
use crate::models::compression::{DecompressOptions, TaskLogSeverity};
use crate::services::compression_service::CompressionError;
use crate::services::extraction_transaction;
use anyhow::Result;
use std::fs::File;
use std::io::{Read, Write, Seek, SeekFrom};
use crate::services::numeric_volume_reader::ZipInputReader;
use std::path::{Path, PathBuf};
use tauri::Window;

const PROGRESS_EMIT_INTERVAL_BYTES: u64 = 4 * 1024 * 1024;

struct IncompleteExtractedFile {
    path: PathBuf,
    complete: bool,
}

impl IncompleteExtractedFile {
    fn new(path: PathBuf) -> Self {
        Self {
            path,
            complete: false,
        }
    }

    fn complete(&mut self) {
        self.complete = true;
    }
}

impl Drop for IncompleteExtractedFile {
    fn drop(&mut self) {
        if !self.complete {
            let _ = std::fs::remove_file(&self.path);
        }
    }
}

pub(crate) fn requires_password(file_path: &Path) -> Result<bool> {
    let mut archive_file = ZipInputReader::open_seven_zip(file_path)?;
    let len = archive_file.seek(SeekFrom::End(0))?;
    validate_archive_extent(&mut archive_file, len)?;
    archive_file.seek(SeekFrom::Start(0))?;
    match sevenz_rust::Archive::read(&mut archive_file, len, &[]) {
        Ok(archive) => Ok(archive.folders.iter().any(|folder| {
            folder.coders.iter().any(|coder| {
                coder.decompression_method_id() == sevenz_rust::SevenZMethod::ID_AES256SHA256
            })
        })),
        Err(error) => {
            let message = error.to_string().to_ascii_lowercase();
            if message.contains("password")
                || message.contains("encrypted")
                || message.contains("aes")
            {
                Ok(true)
            } else {
                Err(CompressionError::ExtractionFailed(format!(
                    "Unable to inspect 7z encryption metadata: {error}"
                ))
                .into())
            }
        }
    }
}

// The volume numbering cannot reveal a missing final volume. Check the size
// declared by a CRC-validated start header before interpreting encrypted data.
pub(crate) fn validate_archive_extent(reader: &mut (impl Read + Seek), length: u64) -> Result<()> {
    reader.seek(SeekFrom::Start(0))?;
    let mut header = [0u8; 32];
    if let Err(error) = reader.read_exact(&mut header) {
        if error.kind() == std::io::ErrorKind::UnexpectedEof {
            anyhow::bail!("[archive-inspection:incomplete] 7Z 文件或卷组不完整：归档头被截断，请重新下载或补齐分卷");
        }
        return Err(error.into());
    }
    if let Some(end) = declared_archive_extent(&header)? {
        if end > length {
            anyhow::bail!("[archive-inspection:incomplete] 7Z 文件或卷组不完整：归档声明至少 {end} 字节，实际只有 {length} 字节，可能缺少尾卷或文件被截断，请补齐分卷或重新下载");
        }
    }
    Ok(())
}

pub(crate) fn declared_archive_extent(header: &[u8; 32]) -> Result<Option<u64>> {
    // Leave unsupported signatures/versions to the archive decoder.
    if &header[..6] != b"7z\xbc\xaf\x27\x1c" || header[6] != 0 {
        return Ok(None);
    }
    let expected_crc = u32::from_le_bytes(header[8..12].try_into().unwrap());
    if crc32fast::hash(&header[12..]) != expected_crc {
        anyhow::bail!("[archive-inspection:damaged] 7Z 归档头校验失败：文件已损坏，请重新下载；更换密码无法修复归档头");
    }
    let offset = u64::from_le_bytes(header[12..20].try_into().unwrap());
    let size = u64::from_le_bytes(header[20..28].try_into().unwrap());
    let end = 32u64.checked_add(offset).and_then(|value| value.checked_add(size))
        .ok_or_else(|| anyhow::anyhow!("[archive-inspection:damaged] 7Z 归档头长度无效：文件已损坏"))?;
    Ok(Some(end))
}

pub(crate) fn ambiguous_password_error() -> CompressionError {
    CompressionError::ExtractionFailed("[archive-inspection:ambiguous-data] 7Z 加密数据未能通过解码或完整性校验：可能是密码不匹配，也可能是文件损坏或分卷混用，不能确定为密码错误。请核对密码，并检查分卷是否来自同一份完整归档；必要时重新下载。".to_string())
}

/// Decoder errors may be password-dependent; operating-system failures are not.
/// Preserve the latter instead of trying another password against an unreadable file.
pub(crate) fn password_candidate_result(
    result: std::result::Result<(), sevenz_rust::Error>,
    tested_file: bool,
) -> Result<bool> {
    match result {
        Ok(()) => Ok(tested_file),
        Err(sevenz_rust::Error::UnsupportedCompressionMethod(method)) => anyhow::bail!(
            "[archive-inspection:unsupported] 7Z 使用暂不支持的压缩方法 {method}，不能判定为密码错误"),
        Err(sevenz_rust::Error::MaxMemLimited { max_kb, actaul_kb }) => anyhow::bail!(
            "[archive-inspection:unsupported] 7Z 解码需要 {actaul_kb} KiB 内存，超过限制 {max_kb} KiB，不能判定为密码错误"),
        Err(sevenz_rust::Error::Io(error, context))
            if error.raw_os_error().is_some() || matches!(error.kind(),
                std::io::ErrorKind::PermissionDenied | std::io::ErrorKind::NotFound
                | std::io::ErrorKind::StorageFull | std::io::ErrorKind::TimedOut
                | std::io::ErrorKind::Interrupted | std::io::ErrorKind::BrokenPipe) => {
            let category = if error.kind() == std::io::ErrorKind::PermissionDenied { "permission" } else { "io" };
            let message = format!("[archive-inspection:{category}] 7Z 密码验证过程中读取失败，不能判定为密码不匹配：{error}；{context}");
            Err(anyhow::Error::new(error).context(message))
        }
        Err(_) => Ok(false),
    }
}

fn classify_error(
    error: sevenz_rust::Error,
    archive_encrypted: bool,
    password_provided: bool,
) -> CompressionError {
    let error = match error {
        sevenz_rust::Error::Io(cause, detail) if cause.raw_os_error().is_some() || matches!(cause.kind(),
            std::io::ErrorKind::StorageFull | std::io::ErrorKind::PermissionDenied |
            std::io::ErrorKind::NotFound | std::io::ErrorKind::TimedOut |
            std::io::ErrorKind::BrokenPipe | std::io::ErrorKind::WriteZero) =>
                return CompressionError::IoFailure { cause, detail: format!("7Z 文件读写未完成：{detail}") },
        other => other,
    };

    if archive_encrypted {
        if !password_provided {
            return CompressionError::PasswordRequired;
        }

        let error_message = error.to_string().to_ascii_lowercase();
        let invalid_decoder_input = matches!(
            &error,
            sevenz_rust::Error::Io(io_error, _)
                if matches!(io_error.kind(), std::io::ErrorKind::InvalidInput | std::io::ErrorKind::InvalidData | std::io::ErrorKind::UnexpectedEof)
        );
        let password_failure = matches!(
            &error,
            sevenz_rust::Error::PasswordRequired | sevenz_rust::Error::ChecksumVerificationFailed
        ) || invalid_decoder_input
            || error_message.contains("checksumverificationfailed")
            || error_message.contains("corrupted input data");
        if password_failure {
            return ambiguous_password_error();
        }
    }

    if !archive_encrypted && (is_data_corruption(&error) || matches!(
        &error, sevenz_rust::Error::Io(io, _) if matches!(io.kind(),
            std::io::ErrorKind::InvalidData | std::io::ErrorKind::UnexpectedEof)
    )) {
        return CompressionError::ExtractionFailed(format!(
            "[archive-inspection:damaged] 7Z 数据损坏或不完整，未通过解码/完整性校验；请重新下载或补齐原始分卷，更换密码无法修复未加密的数据。详细原因：{error}"));
    }
    CompressionError::ExtractionFailed(error.to_string())
}

fn into_sevenz_error(error: anyhow::Error) -> sevenz_rust::Error {
    if let Some(io_error) = error
        .chain()
        .find_map(|cause| cause.downcast_ref::<std::io::Error>())
    {
        let mapped = match io_error.raw_os_error() {
            Some(code) => std::io::Error::from_raw_os_error(code),
            None => std::io::Error::new(io_error.kind(), error.to_string()),
        };
        return sevenz_rust::Error::io_msg(mapped, error.to_string());
    }
    sevenz_rust::Error::other(error.to_string())
}

fn is_data_corruption(error: &sevenz_rust::Error) -> bool {
    let message = error.to_string().to_ascii_lowercase();
    matches!(
        error,
        sevenz_rust::Error::ChecksumVerificationFailed | sevenz_rust::Error::NextHeaderCrcMismatch
    ) || matches!(
        error,
        sevenz_rust::Error::Io(io_error, _)
            if io_error.kind() == std::io::ErrorKind::InvalidInput
    ) || message.contains("checksumverificationfailed")
        || message.contains("corrupted input data")
        || message.contains("dist overflow")
        || message.contains("crc mismatch")
}

fn apply_entry_mtime(
    target: &Path,
    entry: &sevenz_rust::SevenZArchiveEntry,
    options: &DecompressOptions,
) -> Result<()> {
    if (options.preserve_timestamps || options.extract_only_newer) && entry.has_last_modified_date {
        let modified: std::time::SystemTime = entry.last_modified_date().into();
        filetime::set_file_mtime(target, filetime::FileTime::from_system_time(modified))?;
    }
    Ok(())
}

fn copy_with_progress<Rt, Rd, Wr, F>(
    runtime: &Rt,
    reader: &mut Rd,
    writer: &mut Wr,
    buffer: &mut [u8],
    mut on_chunk: F,
) -> Result<u64>
where
    Rt: ExtractionRuntime,
    Rd: Read + ?Sized,
    Wr: Write,
    F: FnMut(u64),
{
    let mut copied = 0u64;
    loop {
        runtime.check_cancellation()?;
        let read = reader.read(buffer)?;
        if read == 0 {
            break;
        }
        runtime.write_extracted_chunk(writer, &buffer[..read])?;
        let read = read as u64;
        copied = copied.checked_add(read).ok_or_else(|| {
            CompressionError::ExtractionFailed(
                "Copied byte count overflowed the supported range".to_string(),
            )
        })?;
        on_chunk(read);
    }
    Ok(copied)
}

pub(crate) fn extract<R: ExtractionRuntime>(
    runtime: &R,
    window: Option<&Window>,
    task_id: &str,
    file: &str,
    output: &str,
    password: Option<&str>,
    options: &DecompressOptions,
) -> Result<()> {
    extract_with_directory_times(runtime, window, task_id, file, output, password, options).map(|_| ())
}

/// Capture dates from the same decoded entry callbacks; publication restores
/// retained directories after writing children and removing staging.
pub(crate) fn extract_with_directory_times<R: ExtractionRuntime>(
    runtime: &R,
    window: Option<&Window>,
    task_id: &str,
    file: &str,
    output: &str,
    password: Option<&str>,
    options: &DecompressOptions,
) -> Result<crate::services::lzop::selected::DirectoryTimes> {
    let archive_encrypted = requires_password(Path::new(file))?;
    let output_root = PathBuf::from(output);
    let opts = options.clone();
    let file_filter = extraction_transaction::compile_file_filter(opts.file_filter.as_deref());
    let mut copy_buffer = vec![0u8; runtime.copy_buffer_size()];
    let mut processed = 0usize;
    let total_uncompressed_bytes = {
        let archive_file = ZipInputReader::open_seven_zip(Path::new(file));
        archive_file
            .and_then(|mut archive_file| {
                let len = archive_file.seek(SeekFrom::End(0))?;
                archive_file.seek(SeekFrom::Start(0))?;
                let archive = if let Some(password) = password {
                    let password = sevenz_rust::Password::from(password);
                    sevenz_rust::Archive::read(&mut archive_file, len, password.as_slice())
                        .map_err(|error| std::io::Error::other(error.to_string()))
                } else {
                    sevenz_rust::Archive::read(&mut archive_file, len, &[])
                        .map_err(|error| std::io::Error::other(error.to_string()))
                }?;
                Ok(archive
                    .files
                    .iter()
                    .filter(|entry| !entry.is_directory())
                    .fold(0u64, |total, entry| total.saturating_add(entry.size()))
                    .max(1))
            })
            .unwrap_or(1)
    };
    let mut processed_bytes = 0u64;
    let mut last_emitted_bytes = 0u64;
    let mut directory_times = crate::services::seven_zip_directory_times::Collector::default();

    let mut extract_entry = |entry: &sevenz_rust::SevenZArchiveEntry,
                             reader: &mut dyn Read,
                             _default_dest: &PathBuf|
     -> Result<bool, sevenz_rust::Error> {
        runtime
            .check_cancellation()
            .map_err(|error| sevenz_rust::Error::other(error.to_string()))?;

        let relative =
            match runtime.normalized_archive_path(Path::new(entry.name()), true) {
                Some(path) => path,
                None => {
                    copy_with_progress(
                        runtime,
                        reader,
                        &mut std::io::sink(),
                        &mut copy_buffer,
                        |read| {
                            processed_bytes = processed_bytes.saturating_add(read);
                            if processed_bytes.saturating_sub(last_emitted_bytes)
                                >= PROGRESS_EMIT_INTERVAL_BYTES
                                || processed_bytes >= total_uncompressed_bytes
                            {
                                if let Some(window) = window {
                                    runtime.emit_progress(
                                        window,
                                        task_id,
                                        processed_bytes as f32 / total_uncompressed_bytes as f32,
                                        Some(entry.name().to_string()),
                                        processed_bytes,
                                        total_uncompressed_bytes,
                                    );
                                }
                                last_emitted_bytes = processed_bytes;
                            }
                        },
                    )
                    .map_err(into_sevenz_error)?;
                    return Ok(true);
                }
            };

        directory_times.observe(entry, &relative, &opts);
        // Select against the original archive identity. Flatten only during
        // staging normalization, otherwise nested selected files disappear.
        if !extraction_transaction::matches_selected_entries(Path::new(entry.name()), &opts.selected_entries)
            || !extraction_transaction::matches_compiled_file_filter(&relative, &file_filter) {
            let current_file = relative.to_string_lossy().to_string();
            copy_with_progress(
                runtime,
                reader,
                &mut std::io::sink(),
                &mut copy_buffer,
                |read| {
                    processed_bytes = processed_bytes.saturating_add(read);
                    if processed_bytes.saturating_sub(last_emitted_bytes)
                        >= PROGRESS_EMIT_INTERVAL_BYTES
                        || processed_bytes >= total_uncompressed_bytes
                    {
                        if let Some(window) = window {
                            runtime.emit_progress(
                                window,
                                task_id,
                                processed_bytes as f32 / total_uncompressed_bytes as f32,
                                Some(current_file.clone()),
                                processed_bytes,
                                total_uncompressed_bytes,
                            );
                        }
                        last_emitted_bytes = processed_bytes;
                    }
                },
            )
            .map_err(into_sevenz_error)?;
            return Ok(true);
        }

        let entry_result = (|| -> Result<()> {
            let target = output_root.join(&relative);
            if entry.is_directory() {
                std::fs::create_dir_all(&target)?;
                processed += 1;
                return Ok(());
            }

            let target = extraction_transaction::resolve_extract_path(&target, &opts)?;
            if let Some(parent) = target.parent() {
                std::fs::create_dir_all(parent)?;
            }

            let mut incomplete_file = IncompleteExtractedFile::new(target.clone());
            let mut outfile = File::create(&target)?;
            let current_file = relative.to_string_lossy().to_string();
            copy_with_progress(runtime, reader, &mut outfile, &mut copy_buffer, |read| {
                processed_bytes = processed_bytes.saturating_add(read);
                if processed_bytes.saturating_sub(last_emitted_bytes)
                    >= PROGRESS_EMIT_INTERVAL_BYTES
                    || processed_bytes >= total_uncompressed_bytes
                {
                    if let Some(window) = window {
                        runtime.emit_progress(
                            window,
                            task_id,
                            processed_bytes as f32 / total_uncompressed_bytes as f32,
                            Some(current_file.clone()),
                            processed_bytes,
                            total_uncompressed_bytes,
                        );
                    }
                    last_emitted_bytes = processed_bytes;
                }
            })?;
            outfile.flush()?;
            drop(outfile);
            apply_entry_mtime(&target, entry, &opts)?;
            incomplete_file.complete();
            processed += 1;
            Ok(())
        })();

        if let Err(error) = entry_result {
            copy_with_progress(
                runtime,
                reader,
                &mut std::io::sink(),
                &mut copy_buffer,
                |_| {},
            )
            .map_err(into_sevenz_error)?;
            if error.chain().any(|cause| {
                cause
                    .downcast_ref::<std::io::Error>()
                    .is_some_and(|io_error| io_error.kind() == std::io::ErrorKind::StorageFull)
            }) {
                return Err(into_sevenz_error(error));
            }
            if opts.skip_corrupted {
                if let Some(window) = window {
                    runtime.emit_log(
                        window,
                        task_id,
                        &format!("Skipped 7z entry {}: {}", entry.name(), error),
                        TaskLogSeverity::Warning,
                    );
                }
                return Ok(true);
            }
            return Err(into_sevenz_error(error));
        }

        Ok(true)
    };

    let result = if let Some(password) = password {
        sevenz_rust::decompress_with_extract_fn_and_password(
            ZipInputReader::open_seven_zip(Path::new(file))?,
            output,
            sevenz_rust::Password::from(password),
            &mut extract_entry,
        )
    } else {
        sevenz_rust::decompress_with_extract_fn(ZipInputReader::open_seven_zip(Path::new(file))?, output, &mut extract_entry)
    };

    if let Err(error) = result {
        if runtime.check_cancellation().is_err() {
            return Err(CompressionError::Cancelled.into());
        }
        if opts.skip_corrupted && !archive_encrypted && is_data_corruption(&error) {
            if let Some(window) = window {
                runtime.emit_log(
                    window,
                    task_id,
                    &format!("Skipped corrupted 7z data stream: {error}"),
                    TaskLogSeverity::Warning,
                );
            }
        } else {
            return Err(classify_error(error, archive_encrypted, password.is_some()).into());
        }
    }

    if processed == 0 {
        if let Some(window) = window {
            runtime.emit_log(
                window,
                task_id,
                "No 7z entries matched the current extraction options.",
                TaskLogSeverity::Warning,
            );
        }
    }

    Ok(directory_times.finish())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn output_os_failures_are_not_password_or_corruption_failures() {
        for code in [5, 123] {
            for encrypted in [false, true] {
                let mapped = into_sevenz_error(anyhow::Error::new(std::io::Error::from_raw_os_error(code)).context("creating output file"));
                assert!(matches!(&mapped, sevenz_rust::Error::Io(io, _) if io.raw_os_error() == Some(code)));
                let classified = classify_error(mapped, encrypted, false);
                let error: anyhow::Error = classified.into();
                let text = crate::services::archive_io::message(&error);
                assert!(text.contains("creating output file") && !text.contains("archive-inspection:damaged") && !text.contains("ambiguous-data"), "{text}");
                assert!(error.chain().any(|cause| cause.downcast_ref::<std::io::Error>().is_some_and(|io| io.raw_os_error() == Some(code))));
            }
        }
    }
    #[test]
    fn unsupported_method_and_memory_limit_are_not_wrong_passwords() {
        for error in [sevenz_rust::Error::UnsupportedCompressionMethod("future-codec".into()),
            sevenz_rust::Error::MaxMemLimited { max_kb: 1, actaul_kb: 2 }] {
            let message = password_candidate_result(Err(error), false).unwrap_err().to_string();
            assert!(message.contains("[archive-inspection:unsupported]"));
            assert!(message.contains("不能判定为密码错误"));
        }
    }
    #[test]
    fn original_157_method_matrix_decodes_and_filters() {
        use sha2::{Digest, Sha256};
        let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures/archives/sevenz-157");
        let manifest: serde_json::Value = serde_json::from_slice(&std::fs::read(root.join("manifest.json")).unwrap()).unwrap();
        let mut failures = Vec::new();
        for case in manifest["cases"].as_array().unwrap() {
            let name = case["name"].as_str().unwrap();
            let source = root.join(name).join(case["archive"].as_str().unwrap());
            for filtered in [false, true] {
                let output = tempfile::tempdir().unwrap();
                let result = extract(&TestRuntime::default(), None, "methods-157", source.to_str().unwrap(), output.path().to_str().unwrap(), case["password"].as_str(), &DecompressOptions {
                    preserve_paths: true, file_filter: filtered.then(|| "*.txt".to_string()), ..Default::default()
                });
                if let Err(error) = result { failures.push(format!("{name} filtered={filtered}: {error}")); continue; }
                for expected in case["expected"].as_array().unwrap() {
                    let relative = expected["path"].as_str().unwrap();
                    if filtered && !relative.ends_with(".txt") { assert!(!output.path().join(relative).exists()); continue; }
                    let bytes = std::fs::read(output.path().join(relative)).unwrap();
                    assert_eq!(hex::encode(Sha256::digest(&bytes)), expected["sha256"].as_str().unwrap(), "{name}: {relative}");
                }
            }
        }
        assert!(failures.is_empty(), "{}", failures.join("\n"));
    }
    #[test]
    fn candidate_verification_preserves_operating_system_errors() {
        for kind in [std::io::ErrorKind::PermissionDenied, std::io::ErrorKind::NotFound,
            std::io::ErrorKind::StorageFull, std::io::ErrorKind::TimedOut] {
            let error = password_candidate_result(Err(sevenz_rust::Error::io(
                std::io::Error::new(kind, "fixture read failure"))), false).unwrap_err();
            assert_eq!(error.downcast_ref::<std::io::Error>().unwrap().kind(), kind);
            assert!(error.to_string().contains("fixture read failure"));
        }
        assert!(!password_candidate_result(Err(sevenz_rust::Error::ChecksumVerificationFailed), false).unwrap());
        assert!(!password_candidate_result(Err(sevenz_rust::Error::io(std::io::Error::new(
            std::io::ErrorKind::InvalidInput, "corrupted input data"))), false).unwrap());
        assert!(password_candidate_result(Ok(()), true).unwrap());
        assert!(!password_candidate_result(Ok(()), false).unwrap());
    }
    #[test]
    fn start_header_extent_rejects_truncation_corruption_and_overflow() {
        fn header(offset: u64, size: u64) -> Vec<u8> {
            let mut bytes = vec![0u8; 32];
            bytes[..6].copy_from_slice(b"7z\xbc\xaf\x27\x1c");
            bytes[12..20].copy_from_slice(&offset.to_le_bytes());
            bytes[20..28].copy_from_slice(&size.to_le_bytes());
            let crc = crc32fast::hash(&bytes[12..]);
            bytes[8..12].copy_from_slice(&crc.to_le_bytes());
            bytes
        }
        let bytes = header(100, 20);
        assert!(validate_archive_extent(&mut std::io::Cursor::new(&bytes), 152).is_ok());
        assert!(validate_archive_extent(&mut std::io::Cursor::new(&bytes), 200).is_ok());
        let error = validate_archive_extent(&mut std::io::Cursor::new(&bytes), 151).unwrap_err().to_string();
        assert!(error.contains("[archive-inspection:incomplete]"), "{error}");
        let mut corrupt = bytes.clone(); corrupt[12] ^= 1;
        assert!(validate_archive_extent(&mut std::io::Cursor::new(corrupt), 152).unwrap_err().to_string().contains("[archive-inspection:damaged]"));
        assert!(validate_archive_extent(&mut std::io::Cursor::new(header(u64::MAX, 1)), u64::MAX).unwrap_err().to_string().contains("[archive-inspection:damaged]"));
        assert!(validate_archive_extent(&mut std::io::Cursor::new(&bytes[..20]), 20).unwrap_err().to_string().contains("[archive-inspection:incomplete]"));
    }
    use crate::services::extraction_transaction::ExtractionStaging;
    use crate::services::io_buffer_pool::IOBufferPool;
    use crate::utils::archive_tools::find_7z_command;
    use std::path::Component;
    use std::process::Command;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Mutex;

    struct TestRuntime {
        cancelled: AtomicBool,
        buffer_pool: IOBufferPool,
        storage_bytes_remaining: Mutex<Option<usize>>,
    }

    impl Default for TestRuntime {
        fn default() -> Self {
            Self {
                cancelled: AtomicBool::new(false),
                buffer_pool: IOBufferPool::default(),
                storage_bytes_remaining: Mutex::new(None),
            }
        }
    }

    impl TestRuntime {
        fn cancel(&self) {
            self.cancelled.store(true, Ordering::SeqCst);
        }

        fn storage_full_after(bytes: usize) -> Self {
            Self {
                storage_bytes_remaining: Mutex::new(Some(bytes)),
                ..Self::default()
            }
        }
    }

    impl ExtractionRuntime for TestRuntime {
        fn check_cancellation(&self) -> Result<()> {
            if self.cancelled.load(Ordering::Relaxed) {
                Err(CompressionError::Cancelled.into())
            } else {
                Ok(())
            }
        }

        fn write_extracted_chunk(&self, writer: &mut dyn Write, bytes: &[u8]) -> Result<()> {
            let mut remaining = self
                .storage_bytes_remaining
                .lock()
                .expect("storage fault lock");
            let Some(available) = *remaining else {
                writer.write_all(bytes)?;
                return Ok(());
            };
            let writable = available.min(bytes.len());
            if writable > 0 {
                writer.write_all(&bytes[..writable])?;
            }
            *remaining = Some(available.saturating_sub(writable));
            if writable < bytes.len() {
                return Err(std::io::Error::new(
                    std::io::ErrorKind::StorageFull,
                    "injected extraction storage exhaustion",
                )
                .into());
            }
            Ok(())
        }

        fn buffer_pool(&self) -> &IOBufferPool {
            &self.buffer_pool
        }

        fn copy_buffer_size(&self) -> usize {
            256 * 1024
        }

        fn normalized_archive_path(&self, path: &Path, preserve_paths: bool) -> Option<PathBuf> {
            let source = if preserve_paths {
                path.to_path_buf()
            } else {
                path.file_name().map(PathBuf::from)?
            };
            let mut safe_path = PathBuf::new();
            for component in source.components() {
                if let Component::Normal(part) = component {
                    safe_path.push(part);
                }
            }
            (!safe_path.as_os_str().is_empty()).then_some(safe_path)
        }

        fn emit_log(
            &self,
            _window: &Window,
            _task_id: &str,
            _message: &str,
            _severity: TaskLogSeverity,
        ) {
        }

        fn emit_progress(
            &self,
            _window: &Window,
            _task_id: &str,
            _progress: f32,
            _current_file: Option<String>,
            _processed_bytes: u64,
            _total_bytes: u64,
        ) {
        }
    }

    fn create_fixture(archive: &Path, entries: &[(&Path, &str)]) {
        let mut writer = sevenz_rust::SevenZWriter::create(archive).expect("create 7z writer");
        for (source, name) in entries {
            let entry = sevenz_rust::SevenZArchiveEntry::from_path(source, (*name).to_string());
            writer
                .push_archive_entry(entry, Some(File::open(source).expect("open fixture entry")))
                .expect("write fixture entry");
        }
        writer.finish().expect("finish 7z fixture");
    }

    #[test]
    fn genuine_haozip_forum_seven_zip_extracts_passwords_and_preserves_empty_directories() {
        use sha2::{Digest, Sha256};
        let fixtures = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../tests/fixtures/archives/haozip-forum-7z-1417");
        let options = DecompressOptions { preserve_paths: true, ..Default::default() };
        for stem in ["论坛7Z内容密码", "论坛7Z文件名密码"] {
            for index in 1..=3 {
                let member = fixtures.join(format!("{stem}.haozip{index:02}.7z"));
                assert!(requires_password(&member).unwrap());
                let output = tempfile::tempdir().unwrap();
                let error = extract(&TestRuntime::default(), None, "forum-wrong", &member.to_string_lossy(),
                    &output.path().to_string_lossy(), Some("wrong"), &options).unwrap_err();
                assert!(matches!(error.downcast_ref::<CompressionError>(), Some(CompressionError::InvalidPassword | CompressionError::ExtractionFailed(_))), "{error}");
                assert_eq!(std::fs::read_dir(output.path()).unwrap().count(), 0);
                extract(&TestRuntime::default(), None, "forum-correct", &member.to_string_lossy(),
                    &output.path().to_string_lossy(), Some("ForumTest-1411"), &options).unwrap();
                for (file, hash) in [("说明.txt", "b70dfbde85c5ad302aae256db376bb19c84c991ca9c25de18696e93f1178910b"),
                    ("中文目录/原文件.bin", "47eb7c96a9dea6493faca0336c5225f1d83e0d3e987e96c2287e764b669002c6")] {
                    assert_eq!(hex::encode(Sha256::digest(std::fs::read(output.path().join(file)).unwrap())), hash);
                }
                assert!(output.path().join("中文目录/空目录").is_dir());
            }
        }
    }

    fn corrupt_first_packed_stream(archive: &Path) {
        let mut archive_file = File::open(archive).expect("open 7z fixture");
        let archive_len = archive_file.metadata().expect("archive metadata").len();
        let metadata = sevenz_rust::Archive::read(&mut archive_file, archive_len, &[])
            .expect("read archive metadata");
        let packed_size = *metadata.pack_sizes.first().expect("packed stream");
        let corrupt_offset = 32 + metadata.pack_pos + packed_size / 2;
        let mut bytes = std::fs::read(archive).expect("read archive bytes");
        bytes[corrupt_offset as usize] ^= 0x5a;
        std::fs::write(archive, bytes).expect("corrupt packed payload");
    }

    #[test]
    fn encryption_detection_reads_metadata_without_testing_payload() {
        let temp = tempfile::tempdir().expect("temp dir");
        let source = temp.path().join("payload.bin");
        let plain = temp.path().join("plain.7z");
        let encrypted = temp.path().join("encrypted.7z");
        std::fs::write(&source, vec![5u8; 64 * 1024]).expect("write fixture");
        sevenz_rust::compress_to_path(&source, &plain).expect("plain 7z");
        sevenz_rust::compress_to_path_encrypted(
            &source,
            &encrypted,
            sevenz_rust::Password::from("correct-password"),
        )
        .expect("encrypted 7z");

        assert!(!requires_password(&plain).expect("inspect plain 7z"));
        assert!(requires_password(&encrypted).expect("inspect encrypted 7z"));
    }

    #[test]
    fn mixed_seven_zip_ciphertext_cannot_publish_empty_files_as_success() {
        // Synthetic independent 7-Zip fixture from the desktop mixed-volume
        // regression (37-byte .002 replaced by a different encrypted archive).
        // Fixed bytes retain the early-decoder-EOF case regardless of random IVs.
        let bytes = hex::decode("377ABCAF271C00046060A0E4D40000000000000022000000000000008E62691070F33A75D3913C3910922144242E7705F052C8293BCE0EFFF5203FE908AFF9E7A4753F1413EAE1D6789BC8654C84D7C48C8A553880FD5289EC9C49699BCFA41F0000813307AE0FD1F2FBFD40BB94643B39A47AE76A2346294B89D0A8C0004B477E30090F9573F1BDF9A2B2EC23CF60FBD9C7A61A05D016B7879189872F2D882B5EEC7BDE9D3C97FB95B5C318829749AA23784C65ACCE674C6978F9736BC011ACD95B48E58E2974C8FDF7BD5654B1A9D162AF34F3250BB42A3B63B12003BB365230C9139E478999D30C78DAD7BEB2432696961E201706400109809400070B01000123030101055D001000000C80CE0A01BEE8891D0000").unwrap();
        let temp = tempfile::tempdir().unwrap();
        let archive = temp.path().join("mixed.7z");
        std::fs::write(&archive, &bytes).unwrap();
        let output = temp.path().join("output");
        let error = extract(&TestRuntime::default(), None, "short-decoder", &archive.to_string_lossy(),
            &output.to_string_lossy(), Some("中文密码 + !测试"), &DecompressOptions::default()).unwrap_err();
        assert!(error.to_string().contains("[archive-inspection:ambiguous-data]"), "{error}");
        assert!(!output.join("资料/内容.txt").exists());
        assert_eq!(std::fs::read(&archive).unwrap(), bytes);
        #[cfg(windows)]
        {
            let engine = Path::new(env!("CARGO_MANIFEST_DIR")).join("resources/archive-engine/7z.exe");
            let result = std::process::Command::new(engine).args(["t", "-p中文密码 + !测试", "-y"])
                .arg(&archive).output().unwrap();
            assert!(!result.status.success(), "Independent reader must also reject this fixed corrupt fixture");
        }
    }

    #[test]
    fn corrupt_plain_crc_is_not_classified_as_a_password_failure() {
        let errors = [
            sevenz_rust::Error::ChecksumVerificationFailed,
            sevenz_rust::Error::NextHeaderCrcMismatch,
            sevenz_rust::Error::other("CRC mismatch"),
        ];
        for error in errors {
            assert!(matches!(
                classify_error(error, false, false),
                CompressionError::ExtractionFailed(message) if message.contains("[archive-inspection:damaged]")
            ));
        }
    }

    #[test]
    fn real_corrupt_plain_archive_does_not_enter_password_flow() {
        let temp = tempfile::tempdir().expect("temp dir");
        let source = temp.path().join("plain-payload.bin");
        let archive = temp.path().join("corrupt-plain.7z");
        let payload: Vec<u8> = (0..256 * 1024)
            .map(|index| ((index * 31 + index / 251) % 256) as u8)
            .collect();
        std::fs::write(&source, payload).expect("write source");
        sevenz_rust::compress_to_path(&source, &archive).expect("create plain 7z");
        assert!(!requires_password(&archive).expect("plain archive encryption state"));
        corrupt_first_packed_stream(&archive);

        let mut drain_entry = |_entry: &sevenz_rust::SevenZArchiveEntry,
                               reader: &mut dyn Read,
                               _destination: &PathBuf|
         -> Result<bool, sevenz_rust::Error> {
            std::io::copy(reader, &mut std::io::sink()).map_err(sevenz_rust::Error::io)?;
            Ok(true)
        };
        let error = sevenz_rust::decompress_file_with_extract_fn(
            &archive,
            temp.path().join("corrupt-output"),
            &mut drain_entry,
        )
        .expect_err("corrupt plain archive must fail");
        assert!(matches!(
            classify_error(error, false, false),
            CompressionError::ExtractionFailed(_)
        ));
    }

    #[test]
    fn encrypted_password_failures_are_classified_from_archive_metadata() {
        assert!(matches!(
            classify_error(sevenz_rust::Error::PasswordRequired, true, false),
            CompressionError::PasswordRequired
        ));
        assert!(matches!(
            classify_error(sevenz_rust::Error::ChecksumVerificationFailed, true, true,),
            CompressionError::ExtractionFailed(message) if message.contains("[archive-inspection:ambiguous-data]")
        ));
        assert!(matches!(
            classify_error(
                sevenz_rust::Error::io(std::io::Error::other(
                    sevenz_rust::Error::ChecksumVerificationFailed,
                )),
                true,
                true,
            ),
            CompressionError::ExtractionFailed(message) if message.contains("[archive-inspection:ambiguous-data]")
        ));
    }

    #[test]
    fn real_encrypted_archive_covers_missing_wrong_and_correct_passwords() {
        let temp = tempfile::tempdir().expect("temp dir");
        let source = temp.path().join("secret.txt");
        let archive = temp.path().join("secret.7z");
        let payload: Vec<u8> = (0..256 * 1024)
            .map(|index| ((index * 31 + index / 251) % 256) as u8)
            .collect();
        std::fs::write(&source, payload).expect("write source");

        // Generate the fixture with the same real 7-Zip engine used by users. A
        // sevenz-rust self-generated tiny fixture has accepted a wrong password
        // on some Windows runners, so it cannot prove the interoperability gate.
        let seven_zip = find_7z_command().expect("7-Zip command available");
        let output = Command::new(seven_zip)
            .current_dir(temp.path())
            .arg("a")
            .arg("-t7z")
            .arg("-mhe=on")
            .arg("-pcorrect-password")
            .arg("-y")
            .arg(&archive)
            .arg(&source)
            .output()
            .expect("run 7-Zip");
        assert!(
            output.status.success(),
            "7-Zip fixture creation failed: {}{}",
            String::from_utf8_lossy(&output.stdout),
            String::from_utf8_lossy(&output.stderr)
        );
        assert!(requires_password(&archive).expect("encrypted archive state"));

        let drain = || {
            |_entry: &sevenz_rust::SevenZArchiveEntry,
             reader: &mut dyn Read,
             _destination: &PathBuf|
             -> Result<bool, sevenz_rust::Error> {
                std::io::copy(reader, &mut std::io::sink()).map_err(sevenz_rust::Error::io)?;
                Ok(true)
            }
        };
        let mut missing_entry = drain();
        let missing = sevenz_rust::decompress_file_with_extract_fn(
            &archive,
            temp.path().join("missing-password"),
            &mut missing_entry,
        )
        .expect_err("missing password must fail");
        assert!(matches!(
            classify_error(missing, true, false),
            CompressionError::PasswordRequired
        ));

        let mut wrong_entry = drain();
        let wrong = sevenz_rust::decompress_with_extract_fn_and_password(
            File::open(&archive).expect("open encrypted fixture"),
            temp.path().join("wrong-password"),
            sevenz_rust::Password::from("wrong-password"),
            &mut wrong_entry,
        )
        .expect_err("wrong password must fail");
        let wrong_debug = format!("{wrong:?}");
        assert!(
            matches!(
                classify_error(wrong, true, true),
                CompressionError::ExtractionFailed(message) if message.contains("[archive-inspection:ambiguous-data]")
            ),
            "unexpected wrong-password error: {wrong_debug}"
        );

        let mut correct_entry = drain();
        sevenz_rust::decompress_with_extract_fn_and_password(
            File::open(&archive).expect("open encrypted fixture"),
            temp.path().join("correct-password"),
            sevenz_rust::Password::from("correct-password"),
            &mut correct_entry,
        )
        .expect("correct password must extract");
    }

    #[test]
    fn entry_timestamp_is_restored_for_preserve_and_newer_modes() {
        let temp = tempfile::tempdir().expect("temp dir");
        let source = temp.path().join("timestamp-source.txt");
        let archive = temp.path().join("timestamp.7z");
        let output = temp.path().join("timestamp-output.txt");
        let expected = filetime::FileTime::from_unix_time(1_700_000_000, 0);
        std::fs::write(&source, b"timestamp fixture").expect("write source");
        filetime::set_file_mtime(&source, expected).expect("set source timestamp");
        sevenz_rust::compress_to_path(&source, &archive).expect("create 7z fixture");

        let mut archive_file = File::open(&archive).expect("open 7z fixture");
        let archive_len = archive_file.metadata().expect("archive metadata").len();
        let metadata = sevenz_rust::Archive::read(&mut archive_file, archive_len, &[])
            .expect("read 7z metadata");
        let entry = metadata
            .files
            .iter()
            .find(|entry| !entry.is_directory())
            .expect("file entry");
        std::fs::write(&output, b"output").expect("write output");

        apply_entry_mtime(
            &output,
            entry,
            &DecompressOptions {
                preserve_timestamps: true,
                ..Default::default()
            },
        )
        .expect("restore preserved timestamp");
        let restored = filetime::FileTime::from_last_modification_time(
            &std::fs::metadata(&output).expect("output metadata"),
        );
        assert_eq!(restored.unix_seconds(), expected.unix_seconds());

        filetime::set_file_mtime(&output, filetime::FileTime::from_unix_time(2_000, 0))
            .expect("reset output timestamp");
        apply_entry_mtime(
            &output,
            entry,
            &DecompressOptions {
                extract_only_newer: true,
                ..Default::default()
            },
        )
        .expect("restore timestamp for newer comparison");
        let restored_for_newer = filetime::FileTime::from_last_modification_time(
            &std::fs::metadata(&output).expect("output metadata"),
        );
        assert_eq!(restored_for_newer.unix_seconds(), expected.unix_seconds());
    }

    #[test]
    fn timestamp_is_unchanged_when_timestamp_options_are_disabled() {
        let temp = tempfile::tempdir().expect("temp dir");
        let source = temp.path().join("source.txt");
        let output = temp.path().join("output.txt");
        std::fs::write(&source, b"source").expect("write source");
        std::fs::write(&output, b"output").expect("write output");
        filetime::set_file_mtime(
            &source,
            filetime::FileTime::from_unix_time(1_700_000_000, 0),
        )
        .expect("source timestamp");
        let unchanged = filetime::FileTime::from_unix_time(2_000, 0);
        filetime::set_file_mtime(&output, unchanged).expect("output timestamp");
        let entry = sevenz_rust::SevenZArchiveEntry::from_path(&source, "source.txt".to_string());

        apply_entry_mtime(&output, &entry, &DecompressOptions::default())
            .expect("leave timestamp unchanged");
        let actual = filetime::FileTime::from_last_modification_time(
            &std::fs::metadata(&output).expect("output metadata"),
        );
        assert_eq!(actual.unix_seconds(), unchanged.unix_seconds());
    }

    #[test]
    fn real_filter_extracts_only_matching_entries() {
        let temp = tempfile::tempdir().expect("temp dir");
        let keep = temp.path().join("keep.txt");
        let drop = temp.path().join("drop.bin");
        let archive = temp.path().join("filter.7z");
        let output = temp.path().join("filter-output");
        std::fs::write(&keep, b"keep").expect("write matching entry");
        std::fs::write(&drop, b"drop").expect("write filtered entry");
        create_fixture(
            &archive,
            &[(&keep, "nested/keep.txt"), (&drop, "nested/drop.bin")],
        );

        extract(
            &TestRuntime::default(),
            None,
            "filter-task",
            archive.to_string_lossy().as_ref(),
            output.to_string_lossy().as_ref(),
            None,
            &DecompressOptions {
                preserve_paths: true,
                file_filter: Some("*.txt".to_string()),
                ..Default::default()
            },
        )
        .expect("filtered extraction");
        assert_eq!(
            std::fs::read(output.join("nested/keep.txt")).expect("matching output"),
            b"keep"
        );
        assert!(!output.join("nested/drop.bin").exists());
    }

    #[test]
    fn real_cancellation_stays_cancelled_and_writes_no_file() {
        let temp = tempfile::tempdir().expect("temp dir");
        let source = temp.path().join("large.bin");
        let archive = temp.path().join("cancel.7z");
        let output = temp.path().join("cancel-output");
        std::fs::write(&source, vec![7u8; 2 * 1024 * 1024]).expect("write source");
        sevenz_rust::compress_to_path(&source, &archive).expect("create 7z fixture");
        let runtime = TestRuntime::default();
        runtime.cancel();

        let error = extract(
            &runtime,
            None,
            "cancel-task",
            archive.to_string_lossy().as_ref(),
            output.to_string_lossy().as_ref(),
            None,
            &DecompressOptions::default(),
        )
        .expect_err("cancelled extraction must fail");
        assert!(matches!(
            error.downcast_ref::<CompressionError>(),
            Some(CompressionError::Cancelled)
        ));
        assert!(!output.join("large.bin").exists());
    }

    #[test]
    fn real_storage_full_is_classified_and_staging_is_removed() {
        let temp = tempfile::tempdir().expect("temp dir");
        let source = temp.path().join("disk-full.bin");
        let archive = temp.path().join("disk-full.7z");
        let destination = temp.path().join("disk-full-output");
        std::fs::write(&source, vec![13u8; 2 * 1024 * 1024]).expect("write source");
        sevenz_rust::compress_to_path(&source, &archive).expect("create 7z fixture");
        std::fs::create_dir_all(&destination).expect("create destination");
        std::fs::write(destination.join("existing.txt"), b"original")
            .expect("write destination fixture");

        let staging_path;
        {
            let staging = ExtractionStaging::create_for(&destination).expect("create staging");
            staging_path = staging.path().to_path_buf();
            let error = extract(
                &TestRuntime::storage_full_after(64 * 1024),
                None,
                "disk-full-task",
                archive.to_string_lossy().as_ref(),
                staging.path().to_string_lossy().as_ref(),
                None,
                &DecompressOptions::default(),
            )
            .expect_err("injected storage exhaustion must fail");
            assert_eq!(crate::services::archive_io::kind(&error).unwrap().0, "disk-full");
            assert!(!staging.path().join("disk-full.bin").exists());
        }

        assert!(!staging_path.exists());
        assert_eq!(
            std::fs::read(destination.join("existing.txt")).expect("original destination"),
            b"original"
        );
    }

    #[test]
    fn corrupt_staging_is_removed_without_mutating_destination() {
        let temp = tempfile::tempdir().expect("temp dir");
        let source = temp.path().join("payload.bin");
        let archive = temp.path().join("rollback.7z");
        let output = temp.path().join("rollback-output");
        std::fs::write(&source, vec![3u8; 256 * 1024]).expect("write source");
        sevenz_rust::compress_to_path(&source, &archive).expect("create 7z fixture");
        corrupt_first_packed_stream(&archive);
        std::fs::create_dir_all(&output).expect("create destination");
        std::fs::write(output.join("existing.txt"), b"original").expect("destination fixture");
        let staging_path;
        {
            let staging = ExtractionStaging::create_for(&output).expect("create staging");
            staging_path = staging.path().to_path_buf();
            extract(
                &TestRuntime::default(),
                None,
                "rollback-task",
                archive.to_string_lossy().as_ref(),
                staging.path().to_string_lossy().as_ref(),
                None,
                &DecompressOptions::default(),
            )
            .expect_err("corrupt extraction must fail");
        }
        assert!(!staging_path.exists());
        assert_eq!(
            std::fs::read(output.join("existing.txt")).expect("original destination"),
            b"original"
        );
    }

    #[test]
    fn real_corrupt_archive_can_be_skipped_without_partial_output() {
        let temp = tempfile::tempdir().expect("temp dir");
        let source = temp.path().join("payload.bin");
        let archive = temp.path().join("skip-corrupt.7z");
        let output = temp.path().join("skip-corrupt-output");
        std::fs::write(&source, vec![11u8; 256 * 1024]).expect("write source");
        sevenz_rust::compress_to_path(&source, &archive).expect("create 7z fixture");
        corrupt_first_packed_stream(&archive);

        extract(
            &TestRuntime::default(),
            None,
            "skip-corrupt-task",
            archive.to_string_lossy().as_ref(),
            output.to_string_lossy().as_ref(),
            None,
            &DecompressOptions {
                skip_corrupted: true,
                ..Default::default()
            },
        )
        .expect("skip corrupted entry");
        assert!(!output.join("payload.bin").exists());
    }
}
