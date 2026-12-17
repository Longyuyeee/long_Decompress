use anyhow::Result;
use crate::models::compression::{ArchiveBrowseResult, ArchiveEntryInfo};
use std::io::{Read, Write};
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::process::Stdio;
use tokio::io::AsyncReadExt;
use crate::models::compression::TaskLogSeverity;
use super::archive_engine::ArchiveEngine;
use crate::services::compression_service::CompressionError;
use crate::utils::archive_tools::{find_7z_command, missing_7z_message};

pub struct UniversalCliEngine;

fn is_unix_compress(path: &Path) -> bool {
    let mut header = [0u8; 3];
    std::fs::File::open(path).and_then(|mut file| file.read_exact(&mut header)).is_ok()
        && header[..2] == [0x1f, 0x9d]
}

impl Default for UniversalCliEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl UniversalCliEngine {
    const COPY_BUFFER_SIZE: usize = 256 * 1024;
    const RESOURCE_SCAN_INTERVAL: std::time::Duration = std::time::Duration::from_secs(5);
    const ENCRYPTION_INSPECTION_TIMEOUT: std::time::Duration =
        std::time::Duration::from_secs(15);

    pub fn new() -> Self {
        Self
    }

    fn is_zip_password_input(path: &Path) -> Result<bool> {
        if super::sfx_archive::is_executable_path(path) {
            return Ok(super::archive_browser::detect_format(path)? == super::archive_format::ArchiveFormat::Zip);
        }
        // ZIPX and renamed ZIPs must use the same native password path. The
        // logical reader also recognizes numeric and standard disk groups.
        if crate::services::archive_format::ArchiveFormat::from_extension(path.extension().and_then(|value| value.to_str()).unwrap_or(""))
            == crate::services::archive_format::ArchiveFormat::Zip { return Ok(true); }
        let mut reader = crate::services::numeric_volume_reader::ZipInputReader::open(path)?;
        let mut header = [0u8; 4];
        match reader.read_exact(&mut header) {
            Ok(()) => Ok(matches!(&header, b"PK\x03\x04" | b"PK\x05\x06" | b"PK\x07\x08")),
            Err(error) if error.kind() == std::io::ErrorKind::UnexpectedEof => Ok(false),
            Err(error) => Err(error.into()),
        }
    }

    pub fn overwrite_mode_arg(overwrite_existing: bool) -> &'static str {
        if overwrite_existing { "-aoa" } else { "-aou" }
    }

    /// 共享辅助：运行 7z 命令并返回输出
    async fn run_7z_command(args: &[String]) -> Result<std::process::Output> {
        let cmd = Self::get_7z_command()
            .ok_or_else(|| anyhow::anyhow!(missing_7z_message()))?;
        crate::utils::process::async_command(&cmd)
            .args(args)
            .output()
            .await
            .map_err(|e| anyhow::anyhow!("7z command failed: {}", e))
    }

    /// 共享辅助：仅运行不含密码的 7z 命令。
    async fn run_7z_command_with_password(args: &[String], password: Option<&str>) -> Result<std::process::Output> {
        if password.is_some() {
            return Err(anyhow::anyhow!(
                "Password-protected CLI operations are disabled because 7z has no reliable non-argv password channel"
            ));
        }
        let cmd = Self::get_7z_command()
            .ok_or_else(|| anyhow::anyhow!(missing_7z_message()))?;
        crate::utils::process::async_command(&cmd)
            .args(args)
            .output()
            .await
            .map_err(|e| anyhow::anyhow!("7z command failed: {}", e))
    }

    pub(crate) fn zip_requires_password(file_path: &Path) -> Result<bool> {
        Self::zip_requires_password_for_selection(file_path, &crate::models::compression::DecompressOptions::default())
    }

    pub(crate) fn zip_requires_password_for_selection(file_path: &Path, options: &crate::models::compression::DecompressOptions) -> Result<bool> {
        let file = crate::services::numeric_volume_reader::ZipInputReader::open(file_path)
            .map_err(|error| {
                if let Some(cause) = error.downcast_ref::<std::io::Error>() {
                    Self::zip_inspection_error(std::io::Error::new(cause.kind(), cause.to_string()).into())
                } else {
                    anyhow::anyhow!("[archive-inspection:incomplete] 无法读取完整 ZIP 卷组：{}", error)
                }
            })?;
        let mut archive = zip_aes::ZipArchive::new(file)
            .map_err(Self::zip_inspection_error)?;

        Ok(crate::services::zip_selection::ZipSelection::read(&mut archive, options, || Ok(()))?.password_required)
    }

    fn zip_inspection_error(error: zip_aes::result::ZipError) -> anyhow::Error {
        use zip_aes::result::ZipError;
        if let ZipError::Io(cause) = &error {
            if let Some(encoding) = cause.get_ref().and_then(|cause| cause.downcast_ref::<super::zip_password::ZipPasswordEncodingError>()) {
                let summary = if encoding.is_unrepresentable() { "此密码无法按所选 ZIP 编码无损表示，请更换编码" }
                    else { "ZIP 密码编码转换失败，请查看原始错误后重试" };
                let message = format!("[archive-inspection:password-encoding] {summary}：{cause}");
                return anyhow::Error::new(error).context(message);
            }
        }
        let (code, summary) = match &error {
            ZipError::InvalidArchive(_) => ("damaged", "ZIP 归档结构损坏或不完整，请确认下载完整后重试"),
            ZipError::Io(cause) if cause.kind() == std::io::ErrorKind::UnexpectedEof =>
                ("damaged", "ZIP 数据提前结束，文件可能损坏或下载不完整"),
            ZipError::Io(cause) if cause.kind() == std::io::ErrorKind::PermissionDenied =>
                ("permission", "无法读取 ZIP，请检查文件访问权限"),
            ZipError::Io(_) => ("io", "读取 ZIP 失败，请检查文件是否存在及存储设备是否可用"),
            ZipError::UnsupportedArchive(_) => ("unknown", "当前无法检测此 ZIP 特性，不能据此判定文件损坏或密码错误"),
            _ => ("unknown", "无法完成 ZIP 归档检测，请查看原始错误详情"),
        };
        // Keep the typed IO cause as well as the ZIP message for diagnostics.
        let detail = match &error {
            ZipError::Io(cause) => cause.to_string(),
            _ => error.to_string(),
        };
        anyhow::anyhow!("[archive-inspection:{}] {}：{}", code, summary, detail)
    }

    pub(crate) fn try_zip_password(file_path: &Path, password: &str) -> Result<bool> {
        Self::try_zip_password_cancellable(file_path, password, || Ok(()))
    }

    pub(crate) fn try_zip_password_cancellable(
        file_path: &Path,
        password: &str,
        check_control: impl FnMut() -> Result<()>,
    ) -> Result<bool> {
        Self::try_zip_password_for_selection_cancellable(file_path, password,
            &crate::models::compression::DecompressOptions::default(), check_control)
    }

    pub(crate) fn try_zip_password_for_selection_cancellable(
        file_path: &Path,
        password: &str,
        options: &crate::models::compression::DecompressOptions,
        mut check_control: impl FnMut() -> Result<()>,
    ) -> Result<bool> {
        let file = crate::services::numeric_volume_reader::ZipInputReader::open(file_path)?;
        let mut archive = zip_aes::ZipArchive::new(file)?;
        let selection = crate::services::zip_selection::ZipSelection::read(&mut archive, options, &mut check_control)?;
        let found_encrypted_entry = !selection.encrypted_indices.is_empty();
        let mut buffer = None;
        for index in selection.encrypted_indices {
            check_control()?;
            match crate::services::zip_password::open_entry_with_encoding(
                &mut archive, index, password, options.zip_password_encoding) {
                Ok(mut entry) => {
                    if entry.is_dir() {
                        continue;
                    }
                    let mut sink = std::io::sink();
                    let buffer = buffer.get_or_insert_with(|| vec![0u8; Self::COPY_BUFFER_SIZE]);
                    loop {
                        check_control()?;
                        let read = match entry.read(buffer) {
                            Ok(read) => read,
                            Err(error) => {
                                let code = match error.kind() {
                                    std::io::ErrorKind::PermissionDenied => "permission",
                                    std::io::ErrorKind::InvalidData | std::io::ErrorKind::UnexpectedEof => "ambiguous-data",
                                    _ => "io",
                                };
                                let message = format!(
                                    "[archive-inspection:{}] ZIP 条目「{}」读取或完整性校验失败，不能仅判定为密码不匹配：{}",
                                    code, entry.name(), error
                                );
                                return Err(anyhow::Error::new(error).context(message));
                            },
                        };
                        if read == 0 {
                            break;
                        }
                        sink.write_all(&buffer[..read])?;
                    }
                }
                Err(zip_aes::result::ZipError::InvalidPassword) => return Ok(false),
                Err(error) => return Err(Self::zip_inspection_error(error)),
            }
        }

        Ok(found_encrypted_entry)
    }

    fn available_output_path(target: &Path, overwrite_existing: bool) -> Result<std::path::PathBuf> {
        if overwrite_existing || !target.exists() {
            return Ok(target.to_path_buf());
        }

        let parent = target.parent().unwrap_or_else(|| Path::new(""));
        let stem = target.file_stem().and_then(|name| name.to_str()).unwrap_or("file");
        let extension = target.extension().and_then(|name| name.to_str());
        for index in 1..10_000 {
            let name = match extension {
                Some(extension) if !extension.is_empty() => {
                    format!("{} ({}).{}", stem, index, extension)
                }
                _ => format!("{} ({})", stem, index),
            };
            let candidate = parent.join(name);
            if !candidate.exists() {
                return Ok(candidate);
            }
        }

        Err(anyhow::anyhow!("Unable to find an available output name for {}", target.display()))
    }

    fn extract_zip_with_password(
        file_path: &Path,
        output_dir: &Path,
        password: &str,
        overwrite_existing: bool,
        on_progress: &Arc<dyn Fn(f32) + Send + Sync>,
        on_log: &Arc<dyn Fn(String, TaskLogSeverity) + Send + Sync>,
        is_cancelled: &Arc<AtomicBool>,
    ) -> Result<()> {
        let file = crate::services::numeric_volume_reader::ZipInputReader::open(file_path)?;
        let mut archive = zip_aes::ZipArchive::new(file)?;
        let total = archive.len().max(1);
        let mut buffer = vec![0u8; Self::COPY_BUFFER_SIZE];
        std::fs::create_dir_all(output_dir)?;
        // ZIP directory headers may be unencrypted. Defer empty directories
        // so a rejected password on the first file leaves no directory tree.
        let mut pending_directories = Vec::new();

        for index in 0..archive.len() {
            crate::services::task_control::wait_if_paused(is_cancelled);
            if is_cancelled.load(Ordering::Relaxed) {
                return Err(CompressionError::Cancelled.into());
            }

            let mut entry = match crate::services::zip_password::open_entry(&mut archive, index, password) {
                Ok(entry) => entry,
                Err(zip_aes::result::ZipError::InvalidPassword) => {
                    return Err(CompressionError::InvalidPassword.into());
                }
                Err(error) => return Err(error.into()),
            };
            let Some(target) = crate::utils::file_utils::verify_extract_path(
                Path::new(entry.name()),
                output_dir,
                true,
            ) else {
                on_log(
                    format!("Skipped unsafe ZIP entry: {}", entry.name()),
                    TaskLogSeverity::Warning,
                );
                continue;
            };

            if entry.is_dir() {
                pending_directories.push(target);
            } else {
                let modified = crate::services::zip_read_time::modified(&entry);
                let target = Self::available_output_path(&target, overwrite_existing)?;
                if let Some(parent) = target.parent() {
                    std::fs::create_dir_all(parent)?;
                }
                let mut output = std::fs::File::create(&target)?;
                loop {
                    crate::services::task_control::wait_if_paused(is_cancelled);
                    if is_cancelled.load(Ordering::Relaxed) {
                        return Err(CompressionError::Cancelled.into());
                    }
                    let read = entry.read(&mut buffer)?;
                    if read == 0 {
                        break;
                    }
                    output.write_all(&buffer[..read])?;
                }
                output.flush()?;
                if let Some(modified) = modified {
                    filetime::set_file_mtime(
                        &target,
                        filetime::FileTime::from_system_time(modified),
                    )?;
                }
                on_log(target.to_string_lossy().to_string(), TaskLogSeverity::Info);
            }
            on_progress((index + 1) as f32 / total as f32);
        }
        for directory in pending_directories {
            crate::services::task_control::wait_if_paused(is_cancelled);
            if is_cancelled.load(Ordering::Relaxed) {
                return Err(CompressionError::Cancelled.into());
            }
            std::fs::create_dir_all(directory)?;
        }

        Ok(())
    }

    /// 检查系统中是否安装了 7z 或 7za
    fn get_7z_command() -> Option<String> {
        find_7z_command()
    }

    /// 解析 7z -bsp1 的进度行
    fn parse_progress(text: &str) -> Option<f32> {
        if let Some(idx) = text.find('%') {
            let mut start_idx = idx;
            while start_idx > 0
                && (text.as_bytes()[start_idx - 1].is_ascii_digit()
                    || text.as_bytes()[start_idx - 1] == b'.')
            {
                start_idx -= 1;
            }
            if start_idx < idx {
                if let Ok(percent) = text[start_idx..idx].parse::<f32>() {
                    return Some((percent / 100.0).clamp(0.0, 1.0));
                }
            }
        }
        None
    }

    fn current_file_from_progress(text: &str) -> Option<String> {
        let trimmed = text.trim();
        let candidate = text
            .find('%')
            .and_then(|percent| text.get(percent + 1..))
            .map(str::trim)
            .and_then(|tail| tail.strip_prefix("- "))
            .or_else(|| trimmed.strip_prefix("- "))
            .or_else(|| trimmed.strip_prefix("Extracting  "))
            .or_else(|| trimmed.strip_prefix("Extracting "))
            .map(str::trim)
            .filter(|path| !path.is_empty())?;
        Some(candidate.to_string())
    }

    fn publish_progress_record(
        text: &str,
        on_progress: &Arc<dyn Fn(f32) + Send + Sync>,
        on_log: &Arc<dyn Fn(String, TaskLogSeverity) + Send + Sync>,
        last_file: &mut Option<String>,
    ) {
        if let Some(progress) = Self::parse_progress(text) {
            on_progress(progress);
        }
        if let Some(current_file) = Self::current_file_from_progress(text) {
            if last_file.as_deref() != Some(current_file.as_str()) {
                on_log(
                    format!("正在解压：{}", current_file),
                    TaskLogSeverity::Info,
                );
                *last_file = Some(current_file);
            }
        }
    }

    fn encryption_state_from_listing(
        output: &std::process::Output,
    ) -> Result<bool> {
        let stdout = String::from_utf8_lossy(&output.stdout);
        let stderr = String::from_utf8_lossy(&output.stderr);
        Self::encryption_state_from_listing_text(output.status.success(), &stdout, &stderr)
    }

    fn encryption_state_from_listing_text(
        succeeded: bool,
        stdout: &str,
        stderr: &str,
    ) -> Result<bool> {
        let combined = format!("{}\n{}", stdout, stderr);
        let stderr_lower = stderr.to_ascii_lowercase();

        // Match diagnostics only: archive entry names in stdout are not errors.
        // Concrete file/I/O failures take precedence over password suggestions.
        if !succeeded {
            for (markers, code, summary) in [
                (&["missing volume", "cannot find volume", "can not find volume"][..], "missing-volume", "分卷不完整，请补齐缺失分卷"),
                (&["access is denied", "permission denied"][..], "permission", "无法读取归档，请检查访问权限或文件占用"),
                (&["unexpected end of archive", "unexpected end of data", "headers error", "is not archive"][..], "damaged", "归档损坏或不完整，无法读取完整目录"),
                (&["data error in encrypted file", "crc failed in encrypted file"][..], "ambiguous-data", "加密数据校验失败，尚不能确定是密码问题还是文件损坏"),
            ] {
                if markers.iter().any(|marker| stderr_lower.contains(marker)) {
                    return Err(anyhow::anyhow!("[archive-inspection:{}] {}：{}", code, summary, combined.trim()));
                }
            }
        }

        if [
            "cannot open encrypted archive",
            "can not open encrypted archive",
            "enter password",
            "wrong password",
        ]
        .iter()
        .any(|marker| stderr_lower.contains(marker))
        {
            return Ok(true);
        }

        // A truncated RAR can expose an encrypted entry before 7-Zip exits
        // with an error. Partial metadata is not proof that password discovery
        // is the correct next action; preserve the corruption result instead.
        if !succeeded {
            return Err(anyhow::anyhow!(
                "[archive-inspection:unknown] 无法确认归档加密状态，请查看引擎详情：{}",
                combined.trim()
            ));
        }

        Ok(stdout.lines().any(|line| {
            line.split_once(" = ")
                .is_some_and(|(key, value)| key.trim() == "Encrypted" && value.trim() == "+")
        }))
    }

    /// 列出归档文件中的内容条目（通过 7z CLI 的 l 命令）
    pub async fn list_contents(file_path: &Path, password: Option<&str>) -> Result<Vec<String>> {
        let mut args = vec!["l".to_string(), "-slt".to_string(), "-ba".to_string()];
        if password.is_some() {
            args.push("-p".to_string()); // 使用环境变量传递密码
        }
        args.push(file_path.to_string_lossy().to_string());

        let output = Self::run_7z_command_with_password(&args, password).await?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        let entries: Vec<String> = stdout.lines()
            .filter_map(|line| {
                line.strip_prefix("Path = ")
                    .map(|p| p.trim().to_string())
                    .filter(|p| !p.is_empty())
            })
            .collect();

        if !entries.is_empty() {
            return Ok(entries);
        }

        if is_unix_compress(file_path) {
            return Ok(vec![file_path.file_stem().unwrap_or_default().to_string_lossy().to_string()]);
        }

        // 回退：解析普通列表模式的最后列
        Ok(stdout.lines()
            .filter(|line| {
                let t = line.trim();
                !t.starts_with("---") && !t.starts_with("Date") && !t.is_empty() && !t.contains("files, ")
            })
            .filter_map(|line| {
                let parts: Vec<&str> = line.split_whitespace().collect();
                (parts.len() >= 6).then(|| {
                    let name = parts.last().unwrap();
                    name.to_string()
                })
            })
            .filter(|name| !name.starts_with("---") && name != "Name")
            .collect())
    }

    pub(crate) fn parse_metadata_listing(stdout: &str, format: String) -> ArchiveBrowseResult {
        let mut entries = Vec::new();
        let mut current = std::collections::HashMap::<String, String>::new();
        let flush = |current: &mut std::collections::HashMap<String, String>, entries: &mut Vec<ArchiveEntryInfo>| {
            let Some(path) = current.remove("Path") else {
                current.clear();
                return;
            };
            let path = path.replace('\\', "/");
            let attributes = current.get("Attributes").map(String::as_str).unwrap_or("");
            let is_dir = current.get("Folder").is_some_and(|value| value == "+")
                || attributes.contains('D') || path.ends_with('/');
            let name = path.trim_end_matches('/').rsplit('/').next().unwrap_or(&path).to_string();
            entries.push(ArchiveEntryInfo { link_target: None,
                name,
                path,
                size: current.get("Size").and_then(|value| value.parse().ok()).unwrap_or(0),
                size_known: Some(is_dir || current.get("Size").is_some_and(|value| value.parse::<u64>().is_ok())),
                compressed_size: current.get("Packed Size").and_then(|value| value.parse().ok()),
                modified: current.get("Modified").cloned(),
                crc: current.get("CRC").cloned().filter(|value| !value.is_empty()),
                encrypted: current.get("Encrypted").is_some_and(|value| value == "+"),
                is_dir,
            });
            current.clear();
        };

        for line in stdout.lines() {
            let line = line.trim_end();
            if line.is_empty() {
                flush(&mut current, &mut entries);
            } else if let Some((key, value)) = line.split_once(" = ") {
                current.insert(key.trim().to_string(), value.trim().to_string());
            }
        }
        flush(&mut current, &mut entries);

        ArchiveBrowseResult {
            zpaq_history: None,
            format,
            total_files: entries.iter().filter(|entry| !entry.is_dir).count(),
            total_directories: entries.iter().filter(|entry| entry.is_dir).count(),
            total_uncompressed_size: entries.iter().filter(|entry| !entry.is_dir).map(|entry| entry.size).sum(),
            total_compressed_size: entries.iter().filter_map(|entry| entry.compressed_size).sum(),
            encrypted: entries.iter().any(|entry| entry.encrypted),
            entries,
        }
    }

    /// Reads structured metadata without placing passwords in process arguments.
    pub async fn list_metadata(file_path: &Path, format: String) -> Result<ArchiveBrowseResult> {
        Self::list_metadata_cancellable(
            file_path,
            format,
            Arc::new(AtomicBool::new(false)),
        )
        .await
    }

    pub async fn list_metadata_cancellable(
        file_path: &Path,
        format: String,
        cancelled: Arc<AtomicBool>,
    ) -> Result<ArchiveBrowseResult> {
        let args = vec![
            "l".to_string(), "-slt".to_string(), "-ba".to_string(), "-p-".to_string(),
            file_path.to_string_lossy().to_string(),
        ];
        let mut args = args;
        if format.eq_ignore_ascii_case("wim") { args.push("-sccUTF-8".into()); args.push(super::wim_preview::type_argument(file_path).into()); }
        let executable = Self::get_7z_command()
            .ok_or_else(|| anyhow::anyhow!(missing_7z_message()))?;
        let mut command = crate::utils::process::async_command(executable);
        command.args(&args).kill_on_drop(true);
        let output = tokio::select! {
            output = command.output() => output
                .map_err(|error| anyhow::anyhow!("7z command failed: {error}"))?,
            _ = async {
                while !cancelled.load(Ordering::Relaxed) {
                    tokio::time::sleep(std::time::Duration::from_millis(25)).await;
                }
            } => anyhow::bail!("ARCHIVE_BROWSE_CANCELLED"),
        };
        if !output.status.success() {
            anyhow::bail!("Unable to read archive metadata safely");
        }
        let is_z = is_unix_compress(file_path);
        let mut result = Self::parse_metadata_listing(&String::from_utf8_lossy(&output.stdout), if is_z { "Z".into() } else { format.to_ascii_uppercase() });
        if format.eq_ignore_ascii_case("wim") {
            result.total_compressed_size = super::split_archive_detector::SplitArchiveDetector::detect_split_archive(file_path)?.map(|group| group.total_size).unwrap_or(std::fs::metadata(file_path)?.len());
        }
        // Unix compress stores neither the original file name nor expanded size.
        // Keep browsing instantaneous and show an unknown size, rather than
        // decompressing the whole stream just to populate a file-list row.
        if is_z && result.entries.is_empty() {
            let name = file_path.file_stem().unwrap_or_default().to_string_lossy().to_string();
            let packed = file_path.metadata()?.len();
            result.entries.push(ArchiveEntryInfo { link_target: None, name: name.clone(), path: name, size: 0,
                size_known: Some(false), compressed_size: Some(packed), modified: None,
                crc: None, encrypted: false, is_dir: false });
            result.total_files = 1;
            result.total_compressed_size = packed;
        }
        if result.entries.is_empty() {
            anyhow::bail!("The archive did not expose any browseable entries");
        }
        Ok(result)
    }

    /// Read declared entry count and expanded size without extracting data.
    /// Passwords are deliberately not accepted here because 7z can only receive
    /// them through process arguments.
    pub async fn archive_uncompressed_stats(file_path: &Path) -> Result<(usize, u64)> {
        let source=crate::services::split_archive_detector::SplitArchiveDetector::complete_source(file_path)?;
        let file_path=source.as_path();
        let format=super::archive_browser::detect_format(file_path)?;
        if format == super::archive_format::ArchiveFormat::Wim {
            let result = Self::list_metadata(file_path, "WIM".into()).await?;
            return Ok((result.total_files + result.total_directories, result.total_uncompressed_size));
        }
        if let Some(route)=super::tar_compatibility::integrity_route(file_path,&format) {
            let path=file_path.to_path_buf();
            let plan=tokio::task::spawn_blocking(move||super::tar_compatibility::plan(&path,route,&Default::default(),||Ok(()))).await??;
            return Ok((plan.entries,plan.logical_bytes));
        }
        if super::codec_stream::plain_format(&format).is_some() {
            let result = super::archive_browser::browse_archive(file_path, None).await?;
            return Ok((result.total_files, result.total_uncompressed_size));
        }
        let args = vec![
            "l".to_string(),
            "-slt".to_string(),
            "-ba".to_string(),
            "-p-".to_string(),
            file_path.to_string_lossy().to_string(),
        ];
        let output = Self::run_7z_command(&args).await?;
        if !output.status.success() {
            return Err(anyhow::anyhow!("Unable to read archive metadata safely"));
        }

        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut entries = 0usize;
        let mut total_size = 0u64;
        for line in stdout.lines() {
            if line.starts_with("Path = ") {
                entries = entries.saturating_add(1);
            } else if let Some(size) = line.strip_prefix("Size = ") {
                let value = size.trim().parse::<u64>().map_err(|_| {
                    anyhow::anyhow!("Archive contains an invalid expanded-size field")
                })?;
                total_size = total_size.checked_add(value).ok_or_else(|| {
                    anyhow::anyhow!("Archive expanded size overflowed the supported range")
                })?;
            }
        }
        Ok((entries, total_size))
    }

    /// 检测归档文件的完整性（通过 7z CLI 的 t 命令）
    pub async fn test_integrity(file_path: &Path, password: Option<&str>) -> Result<()> {
        Self::test_integrity_with_zip_encoding(file_path, password, None).await
    }

    pub async fn test_integrity_with_zip_encoding(file_path: &Path, password: Option<&str>, encoding: Option<super::zip_password::ZipPasswordEncoding>) -> Result<()> {
        let source = crate::services::split_archive_detector::SplitArchiveDetector::complete_source(file_path)?;
        let file_path = source.as_path();
        let format = super::archive_browser::detect_format(file_path)?;
        if format == super::archive_format::ArchiveFormat::AesEncrypted {
            let path = file_path.to_path_buf();
            let password = password.map(str::to_owned);
            return tokio::task::spawn_blocking(move || {
                let logical = super::aes_container::logical_path(&path)?;
                let requested = super::compression_format::infer_compression_format(&logical.to_string_lossy(), None);
                let route = if super::tar_aes_engine::TarAesEngine::is_tar_aes(&path)? {
                    super::compression_format::CompressionRoute::TarAes
                } else {
                    super::compression_format::compression_route(&requested).ok_or_else(|| anyhow::anyhow!("[archive-inspection:unsupported] 无法识别 AES 内层格式"))?
                };
                super::compression_verification::verify_native(route, &path, password.as_deref(), || false).map(|_| ())
            }).await?;
        }
        if let Some(route)=super::tar_compatibility::integrity_route(file_path,&format) {
            let path=file_path.to_path_buf();
            return tokio::task::spawn_blocking(move||super::compression_verification::verify_native(route,&path,None,||false).map(|_|())).await?;
        }
        if format==super::archive_format::ArchiveFormat::Lzop {
            let path=file_path.to_path_buf();
            return tokio::task::spawn_blocking(move || {
                if super::tar_compatibility::is_tar_lzo(&path, &format) {
                    if super::lzop::selected::verify_complete(&path,encoding,||false)? {return Ok(());}
                    super::compression_verification::verify_tar_lzo_reader(super::codec_stream::decoder(&path,"lzo")?, &||false)
                } else { super::lzop::verify_with_encoding(&path,encoding,||false) }
            }).await?;
        }
        if let Some((codec, _, _)) = super::codec_stream::plain_format(&format) {
            use super::compression_format::CompressionRoute as R;
            let route = match codec { "gz" => R::Gzip, "bz2" => R::Bzip2, "xz" => R::Xz, "lzma" => R::Lzma, "lz" => R::Lzip, "lz4" => R::Lz4, "br" => R::Brotli, _ => R::Zstd };
            let path = file_path.to_path_buf();
            return tokio::task::spawn_blocking(move || super::compression_verification::verify_native(route, &path, None, || false).map(|_| ())).await?;
        }
        if format == super::archive_format::ArchiveFormat::Rar {
            return super::rar_recovery::verify_readonly(file_path, password, Arc::new(AtomicBool::new(false))).await;
        }
        if format == super::archive_format::ArchiveFormat::SevenZip {
            let path = file_path.to_path_buf(); let password = password.map(str::to_owned);
            return tokio::task::spawn_blocking(move || super::compression_verification::verify_native(
                super::compression_format::CompressionRoute::SevenZip, &path, password.as_deref(), || false).map(|_| ())).await?;
        }
        if super::archive_browser::detect_format(file_path)? == super::archive_format::ArchiveFormat::Zpaq {
            return super::zpaq_engine::verify(file_path, password, Arc::new(AtomicBool::new(false))).await;
        }
        if Self::is_zip_password_input(file_path)? {
            let path = file_path.to_path_buf();
            let password = password.map(str::to_owned);
            return tokio::task::spawn_blocking(move || {
                super::compression_verification::verify_native_with_zip_encoding(
                    super::compression_format::CompressionRoute::Zip, &path, password.as_deref(), encoding, || false).map(|_| ())
            }).await?;
        }
        let mut args = vec!["t".to_string()];
        if password.is_some() {
            args.push("-p".to_string()); // 使用环境变量传递密码
        }
        args.push(file_path.to_string_lossy().to_string());

        let output = Self::run_7z_command_with_password(&args, password).await?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            return Err(anyhow::anyhow!("Archive integrity test failed: {}", stderr.trim()));
        }
        Ok(())
    }

}

#[async_trait::async_trait]
impl ArchiveEngine for UniversalCliEngine {
    fn name(&self) -> &'static str {
        "Universal_7z_CLI"
    }

    async fn can_handle(&self, _header: &[u8], _ext: &str) -> bool {
        // 作为托底引擎，只要系统安装了 7z，就声称可以尝试处理一切未知格式
        Self::get_7z_command().is_some()
    }

    fn supports_password(&self) -> bool {
        true
    }

    async fn try_password(&self, file_path: &Path, password: &str) -> Result<bool> {
        if Self::is_zip_password_input(file_path)? {
            return Self::try_zip_password(file_path, password);
        }

        Err(anyhow::anyhow!(
            "Password validation for this format requires a native archive engine"
        ))
    }

    async fn requires_password(&self, file_path: &Path) -> Result<bool> {
        if crate::services::split_archive_detector::SplitArchiveDetector::detect_split_archive(file_path)?
            .is_some_and(|group| group.format == crate::services::split_archive_detector::SplitFormat::ZipSplit) {
            return Self::zip_requires_password(file_path);
        }
        if crate::services::numeric_volume_reader::ZipInputReader::is_numeric_first(file_path) {
            return Self::zip_requires_password(file_path);
        }
        let cmd = Self::get_7z_command().ok_or_else(|| {
            anyhow::anyhow!("[archive-inspection:engine-unavailable] {}", missing_7z_message())
        })?;

        // Encryption detection only needs the archive directory metadata. Using
        // `7z t` here performed a full read of every split volume before any
        // extraction progress was visible, which made large archives appear to
        // hang and duplicated all I/O immediately before extraction.
        let mut command = crate::utils::process::async_command(cmd);
        command
            .arg("l")
            .arg("-slt")
            .arg("-ba")
            .arg("-bd")
            .arg("-p-")
            .arg("--")
            .arg(file_path)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);
        let child = command.spawn().map_err(|error| {
            anyhow::anyhow!("[archive-inspection:engine-start] 无法启动归档检测引擎：{}", error)
        })?;
        let output = match tokio::time::timeout(
            Self::ENCRYPTION_INSPECTION_TIMEOUT,
            child.wait_with_output(),
        )
        .await
        {
            Ok(result) => result.map_err(|error| {
                anyhow::anyhow!("[archive-inspection:io] 归档检测进程读取失败：{}", error)
            })?,
            Err(_) => {
                return Err(anyhow::anyhow!(
                    "[archive-inspection:timeout] 归档检测超过 {} 秒，请确认文件已下载完成或存储设备可正常读取后重试",
                    Self::ENCRYPTION_INSPECTION_TIMEOUT.as_secs()
                ));
            }
        };

        Self::encryption_state_from_listing(&output)
    }

    async fn extract_with_progress(
        &self, file_path: &Path, output_dir: &Path, password: Option<&str>, overwrite_existing: bool,
        on_progress: Arc<dyn Fn(f32) + Send + Sync>, on_log: Arc<dyn Fn(String, TaskLogSeverity) + Send + Sync>,
        is_cancelled: Arc<AtomicBool>,
    ) -> Result<()> {
        self.extract_selected_with_progress(file_path, output_dir, password, overwrite_existing, on_progress, on_log, is_cancelled, &[], false).await
    }
}

impl UniversalCliEngine {
    pub(crate) async fn extract_wim_with_progress(
        &self, file_path: &Path, output_dir: &Path, overwrite_existing: bool,
        on_progress: Arc<dyn Fn(f32) + Send + Sync>, on_log: Arc<dyn Fn(String, TaskLogSeverity) + Send + Sync>,
        is_cancelled: Arc<AtomicBool>, selected: &[String],
    ) -> Result<()> {
        let source = super::split_archive_detector::SplitArchiveDetector::complete_source(file_path)?;
        self.extract_selected_with_progress(&source, output_dir, None, overwrite_existing, on_progress, on_log, is_cancelled, selected, true).await
    }

    async fn extract_selected_with_progress(
        &self, file_path: &Path, output_dir: &Path, password: Option<&str>, overwrite_existing: bool,
        on_progress: Arc<dyn Fn(f32) + Send + Sync>, on_log: Arc<dyn Fn(String, TaskLogSeverity) + Send + Sync>,
        is_cancelled: Arc<AtomicBool>, selected: &[String], wim: bool,
    ) -> Result<()> {
        if let Some(password) = password {
            if Self::is_zip_password_input(file_path)? {
                return Self::extract_zip_with_password(
                    file_path,
                    output_dir,
                    password,
                    overwrite_existing,
                    &on_progress,
                    &on_log,
                    &is_cancelled,
                );
            }
            return Err(CompressionError::UnsupportedEncryption.into());
        }
        let cmd = Self::get_7z_command().ok_or_else(|| {
            anyhow::anyhow!(missing_7z_message())
        })?;

        let mut command = crate::utils::process::async_command(cmd);
        command.arg("x"); // extract with full paths
        if wim { command.arg(crate::services::wim_preview::type_argument(file_path)).arg("-sccUTF-8"); }
        if !selected.is_empty() {
            command.arg("-spd");
            for entry in selected {
                let entry = super::archive_entry_open::normalize_safe_entry_path(entry.trim_end_matches('/'))?;
                command.arg(format!("-i!{entry}"));
            }
        }
        command.arg("-y"); // yes to all
        command.arg(Self::overwrite_mode_arg(overwrite_existing));
        command.arg("-bb1"); // report each processed file
        command.arg("-bsp1"); // progress stream -> stdout
        command.arg("-bso1"); // normal output -> stdout
        command.arg("-bse2"); // errors -> stderr

        // 7z 密码传递：使用 -p<password> 格式
        // 注意：密码会出现在命令行参数中，但这是 7z CLI 唯一支持的方式
        // 为了减少暴露时间，我们使用非交互模式，进程会快速结束
        command.arg(format!("-o{}", output_dir.to_string_lossy()));
        command.arg("--");
        command.arg(file_path);

        // Never let an unexpected archive prompt wait invisibly for terminal
        // input. Password state is resolved before this process starts.
        command.stdin(Stdio::null());

        // 我们需要捕获 stdout 来解析进度
        command.stdout(Stdio::piped());
        command.stderr(Stdio::piped());

        let mut child = command.spawn()?;

        let stdout = child.stdout.take()
            .ok_or_else(|| anyhow::anyhow!("Failed to capture 7z stdout"))?;
        let stderr = child.stderr.take()
            .ok_or_else(|| anyhow::anyhow!("Failed to capture 7z stderr"))?;

        let mut stdout = stdout;
        let stderr_task = tokio::spawn(async move {
            let mut stderr = stderr;
            let mut bytes = Vec::new();
            stderr.read_to_end(&mut bytes).await?;
            Ok::<Vec<u8>, std::io::Error>(bytes)
        });

        let cancel_flag = is_cancelled.clone();

        let mut last_resource_check = std::time::Instant::now();
        let mut last_disk_check = std::time::Instant::now();
        let mut chunk = [0u8; 16 * 1024];
        let mut pending_record = Vec::new();
        let mut last_file = None;
        let mut suspended = false;
        // 7z 的进度使用回车符刷新同一行，而文件日志使用换行符。
        // 同时解析 \r 与 \n，避免大文件直到进程结束才刷新界面。
        loop {
            if let Some(process_id) = child.id() {
                if let Err(error) = crate::services::task_control::sync_child_pause(
                    &cancel_flag,
                    process_id,
                    &mut suspended,
                ) {
                    let _ = child.kill().await;
                    return Err(anyhow::anyhow!(error));
                }
            }
            if cancel_flag.load(Ordering::SeqCst) {
                let _ = child.kill().await;
                return Err(CompressionError::Cancelled.into());
            }

            tokio::select! {
                read = stdout.read(&mut chunk) => {
                    match read {
                        Ok(0) => {
                            if !pending_record.is_empty() {
                                let text = String::from_utf8_lossy(&pending_record);
                                Self::publish_progress_record(&text, &on_progress, &on_log, &mut last_file);
                            }
                            break;
                        },
                        Ok(count) => {
                            for byte in &chunk[..count] {
                                if *byte == b'\r' || *byte == b'\n' {
                                    if !pending_record.is_empty() {
                                        let text = String::from_utf8_lossy(&pending_record);
                                        Self::publish_progress_record(&text, &on_progress, &on_log, &mut last_file);
                                        pending_record.clear();
                                    }
                                } else {
                                    pending_record.push(*byte);
                                }
                            }
                        },
                        Err(error) => {
                            let _ = child.kill().await;
                            return Err(anyhow::anyhow!("Failed to read 7z progress stream: {}", error));
                        },
                    }
                },
                _ = tokio::time::sleep(std::time::Duration::from_millis(100)) => {
                    if last_disk_check.elapsed() >= std::time::Duration::from_secs(1) {
                        if let Err(error) = crate::services::extraction_transaction::validate_staging_disk_reserve(output_dir) {
                            let _ = child.kill().await;
                            return Err(error);
                        }
                        last_disk_check = std::time::Instant::now();
                    }
                    if last_resource_check.elapsed() >= Self::RESOURCE_SCAN_INTERVAL {
                        if let Err(error) = crate::services::extraction_transaction::validate_staged_resources(file_path, output_dir) {
                            let _ = child.kill().await;
                            return Err(error);
                        }
                        last_resource_check = std::time::Instant::now();
                    }
                }
            }
        }

        let status = child.wait().await?;
        let err_bytes = stderr_task
            .await
            .map_err(|error| anyhow::anyhow!("Failed to join 7z error stream: {}", error))??;
        let err_msg = String::from_utf8_lossy(&err_bytes).to_string();
        if !status.success() {
            if err_msg.lines().any(|line| {
                let line = line.trim();
                line == "System ERROR:" || line.starts_with("ERROR: Cannot open output file")
                    || line.starts_with("ERROR: Can not open output file")
                    || line.starts_with("ERROR: Cannot create directory")
            }) {
                anyhow::bail!("[archive-io:io] 通用引擎文件读写未完成，请按原始路径检查设备、空间和访问条件，处理后创建新任务。原始错误：{}", err_msg);
            }
            if err_msg.contains("Wrong password") {
                return Err(CompressionError::InvalidPassword.into());
            }
            if err_msg.contains("Cannot open encrypted archive") {
                return Err(CompressionError::PasswordRequired.into());
            }

            return Err(CompressionError::ExtractionFailed(format!("通用引擎调用失败: {}", err_msg)).into());
        }

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn corrupted_encrypted_zip_payload_is_not_a_password_miss() {
        use super::*;
        let temp = tempfile::tempdir().unwrap();
        let source = temp.path().join("damaged.zip");
        let mut writer = zip_aes::ZipWriter::new(std::fs::File::create(&source).unwrap());
        let options = zip_aes::write::SimpleFileOptions::default()
            .compression_method(zip_aes::CompressionMethod::Stored)
            .with_aes_encryption(zip_aes::AesMode::Aes256, "correct");
        writer.start_file("payload.txt", options).unwrap();
        writer.write_all(b"actual encrypted payload").unwrap();
        writer.finish().unwrap();
        assert!(UniversalCliEngine::try_zip_password(&source, "correct").unwrap());
        assert!(!UniversalCliEngine::try_zip_password(&source, "wrong").unwrap());
        let auth_tail = {
            let mut reader = zip_aes::ZipArchive::new(std::fs::File::open(&source).unwrap()).unwrap();
            let entry = reader.by_index_raw(0).unwrap();
            (entry.data_start().unwrap() + entry.compressed_size() - 1) as usize
        };
        let mut bytes = std::fs::read(&source).unwrap();
        bytes[auth_tail] ^= 1;
        std::fs::write(&source, bytes).unwrap();
        let split = crate::services::split_compression::SplitCompressionService::split_archive_file(
            &source, &temp.path().join("damaged-split.zip"), 37, || Ok(())
        ).unwrap();
        for path in [&source, &split.part_files[0]] {
            assert!(UniversalCliEngine::zip_requires_password(path).unwrap());
            let error = UniversalCliEngine::try_zip_password(path, "correct").unwrap_err();
            assert!(error.to_string().contains("archive-inspection:"));
            assert!(error.to_string().contains("payload.txt"));
            assert!(error.downcast_ref::<std::io::Error>().is_some());
            assert!(error.to_string().contains("Invalid authentication code"), "{error:#}");
            assert!(error.to_string().contains("[archive-inspection:ambiguous-data]"));
        }
    }

    #[tokio::test]
    async fn numeric_zip_password_probe_and_extraction_read_all_volumes() {
        use super::*;
        use crate::services::zip_password::{encode, ZipPasswordEncoding};
        for mode in [ZipPasswordEncoding::Utf8, ZipPasswordEncoding::WindowsLocal] {
            let password = "密码 + !测试";
            let Ok(encoded) = encode(password, mode) else { continue };
            let temp = tempfile::tempdir().unwrap();
            let source = temp.path().join("source.zip");
            let mut writer = zip_aes::ZipWriter::new(std::fs::File::create(&source).unwrap());
            let options = zip_aes::write::SimpleFileOptions::default()
                .with_aes_encryption_bytes(zip_aes::AesMode::Aes256, &encoded);
            writer.add_directory("资料/空目录/", options).unwrap();
            writer.start_file("资料/内容.txt", options).unwrap();
            writer.write_all("跨卷中文内容".as_bytes()).unwrap();
            writer.finish().unwrap();
            let split = crate::services::split_compression::SplitCompressionService::split_archive_file(
                &source, &temp.path().join("分享.zip"), 37, || Ok(())
            ).unwrap();
            let first = &split.part_files[0];
            assert!(UniversalCliEngine::zip_requires_password(first).unwrap());
            assert!(UniversalCliEngine::new().requires_password(first).await.unwrap());
            assert!(UniversalCliEngine::try_zip_password(first, password).unwrap());
            assert!(!UniversalCliEngine::try_zip_password(first, "wrong").unwrap());
            assert!(UniversalCliEngine::try_zip_password_cancellable(first, password, || {
                Err(CompressionError::Cancelled.into())
            }).unwrap_err().downcast_ref::<CompressionError>().is_some());
            let output = temp.path().join("extracted");
            let progress: Arc<dyn Fn(f32) + Send + Sync> = Arc::new(|_| {});
            let log: Arc<dyn Fn(String, TaskLogSeverity) + Send + Sync> = Arc::new(|_, _| {});
            UniversalCliEngine::new().extract_with_progress(first, &output, Some(password), false,
                progress, log, Arc::new(AtomicBool::new(false))).await.unwrap();
            assert!(output.join("资料/空目录").is_dir());
            assert_eq!(std::fs::read_to_string(output.join("资料/内容.txt")).unwrap(), "跨卷中文内容");
            // Follow the desktop transaction order with real staged files and an existing target.
            use crate::services::extraction_transaction::{self, ExtractionStaging};
            let existing = output.join("资料/内容.txt");
            std::fs::write(&existing, "existing user content").unwrap();
            let mut staging = ExtractionStaging::create_for(&output).unwrap();
            let staging_path = staging.path().to_path_buf();
            UniversalCliEngine::new().extract_with_progress(first, staging.path(), Some(password), false,
                Arc::new(|_| {}), Arc::new(|_, _| {}), Arc::new(AtomicBool::new(false))).await.unwrap();
            let options = crate::models::compression::DecompressOptions {
                conflict_policy: "ask".into(), ..Default::default()
            };
            let mut conflicts = Vec::new();
            let error = extraction_transaction::commit_staged_extraction(
                &first.to_string_lossy(), staging.path(), &output, &options, |c| conflicts.push(c)
            ).unwrap_err();
            assert!(!conflicts.is_empty(), "{error}");
            assert_eq!(std::fs::read_to_string(&existing).unwrap(), "existing user content");
            assert_eq!(std::fs::read_to_string(staging.path().join("资料/内容.txt")).unwrap(), "跨卷中文内容");
            let rename_options = crate::models::compression::DecompressOptions {
                conflict_policy: "rename".into(), ..options
            };
            extraction_transaction::commit_staged_extraction(
                &first.to_string_lossy(), staging.path(), &output, &rename_options, |_| {}
            ).unwrap();
            assert_eq!(std::fs::read_to_string(&existing).unwrap(), "existing user content");
            assert_eq!(std::fs::read_to_string(output.join("资料/内容 (1).txt")).unwrap(), "跨卷中文内容");
            assert!(staging.cleanup_after_commit().is_none());
            assert!(!staging_path.exists());
            let cancelled_staging_path;
            {
                let cancelled_staging = ExtractionStaging::create_for(&output).unwrap();
                cancelled_staging_path = cancelled_staging.path().to_path_buf();
                let error = UniversalCliEngine::new().extract_with_progress(first, cancelled_staging.path(), Some(password), false,
                    Arc::new(|_| {}), Arc::new(|_, _| {}), Arc::new(AtomicBool::new(true))).await.unwrap_err();
                assert!(matches!(error.downcast_ref::<CompressionError>(), Some(CompressionError::Cancelled)));
            }
            assert!(!cancelled_staging_path.exists());
            assert_eq!(std::fs::read_to_string(&existing).unwrap(), "existing user content");
            std::fs::remove_file(&split.part_files[1]).unwrap();
            assert!(UniversalCliEngine::zip_requires_password(first).unwrap_err().to_string().contains("incomplete"));
            assert!(UniversalCliEngine::try_zip_password(first, password).is_err());
            let failed_staging_path;
            {
                let failed_staging = ExtractionStaging::create_for(&output).unwrap();
                failed_staging_path = failed_staging.path().to_path_buf();
                assert!(UniversalCliEngine::new().extract_with_progress(first, failed_staging.path(), Some(password), false,
                    Arc::new(|_| {}), Arc::new(|_, _| {}), Arc::new(AtomicBool::new(false))).await.is_err());
            }
            assert!(!failed_staging_path.exists());
            assert_eq!(std::fs::read_to_string(&existing).unwrap(), "existing user content");
        }
    }
    use super::*;

    #[test]
    fn zip_inspection_reports_truncated_structure_without_password_retry() {
        let directory = tempfile::tempdir().unwrap();
        let intact = directory.path().join("完整.zip");
        let damaged = directory.path().join("下载中断.zip");
        let mut writer = zip_aes::ZipWriter::new(std::io::Cursor::new(Vec::new()));
        writer.start_file("资料.txt", zip_aes::write::SimpleFileOptions::default()
            .compression_method(zip_aes::CompressionMethod::Stored)).unwrap();
        writer.write_all(&vec![b'a'; 1024]).unwrap();
        let bytes = writer.finish().unwrap().into_inner();
        std::fs::write(&intact, &bytes).unwrap();
        std::fs::write(&damaged, &bytes[..bytes.len() / 2]).unwrap();
        assert!(!UniversalCliEngine::zip_requires_password(&intact).unwrap());
        let error = UniversalCliEngine::zip_requires_password(&damaged).unwrap_err().to_string();
        assert!(error.contains("[archive-inspection:damaged]"), "{error}");
        assert!(error.contains("损坏或不完整"), "{error}");
        assert!(error.contains("Could not find EOCD"), "{error}");
    }

    #[test]
    fn zip_inspection_does_not_label_io_or_unsupported_features_as_damage() {
        use zip_aes::result::ZipError;
        for (error, code, detail) in [
            (ZipError::Io(std::io::Error::new(std::io::ErrorKind::PermissionDenied, "access denied")), "permission", "access denied"),
            (ZipError::Io(std::io::Error::new(std::io::ErrorKind::NotFound, "file disappeared")), "io", "file disappeared"),
            (ZipError::UnsupportedArchive("unsupported feature"), "unknown", "unsupported feature"),
            (ZipError::Io(std::io::Error::new(std::io::ErrorKind::UnexpectedEof, "short read")), "damaged", "short read"),
        ] {
            let diagnostic = UniversalCliEngine::zip_inspection_error(error).to_string();
            assert!(diagnostic.contains(&format!("[archive-inspection:{code}]")), "{diagnostic}");
            assert!(diagnostic.contains(detail), "{diagnostic}");
        }
    }

    #[test]
    fn test_7z_progress_parsing() {
        // 正常百分比
        assert_eq!(UniversalCliEngine::parse_progress("  0%"), Some(0.0));
        assert_eq!(UniversalCliEngine::parse_progress(" 12% - path/to/file"), Some(0.12));
        assert_eq!(UniversalCliEngine::parse_progress("100%"), Some(1.0));
        
        // 边界情况
        assert_eq!(UniversalCliEngine::parse_progress("no percent"), None);
        assert_eq!(UniversalCliEngine::parse_progress("%"), None);
        assert_eq!(UniversalCliEngine::parse_progress("abc 50% def"), Some(0.5));
        assert_eq!(UniversalCliEngine::parse_progress(" 12.34% - path/to/file"), Some(0.1234));
        
        // 多个百分号（虽然不常见，但应取第一个）
        assert_eq!(UniversalCliEngine::parse_progress(" 10% ... 20%"), Some(0.1));
    }

    #[test]
    fn parses_current_file_from_carriage_return_progress_records() {
        assert_eq!(
            UniversalCliEngine::current_file_from_progress(" 12% - folder/file.txt"),
            Some("folder/file.txt".to_string())
        );
        assert_eq!(
            UniversalCliEngine::current_file_from_progress("Extracting  folder/second.txt"),
            Some("folder/second.txt".to_string())
        );
    }

    #[test]
    fn plain_listing_text_cannot_become_a_password_false_positive() {
        let plain_listing = "Path = enter password notes.txt\nEncrypted = -\nPath = normal.txt\nEncrypted = -";
        assert!(!UniversalCliEngine::encryption_state_from_listing_text(
            true,
            plain_listing,
            "",
        )
        .expect("plain listing"));
        assert!(UniversalCliEngine::encryption_state_from_listing_text(
            true,
            "Path = secret.txt\nEncrypted = +",
            "",
        )
        .expect("encrypted metadata"));
        assert!(UniversalCliEngine::encryption_state_from_listing_text(
            false,
            "",
            "ERROR: Wrong password",
        )
        .expect("password error"));
    }

    #[test]
    fn damaged_partial_rar_listing_cannot_start_password_discovery() {
        let error = UniversalCliEngine::encryption_state_from_listing_text(
            false,
            "Path = partial.bin\nEncrypted = +",
            "Unexpected end of archive",
        )
        .expect_err("partial encrypted metadata must remain a corruption error");

        assert!(error.to_string().contains("Unexpected end of archive"));
    }

    #[test]
    fn inspection_diagnostics_override_password_suggestions() {
        for (diagnostic, code) in [
            ("Unexpected end of archive\nWrong password?", "damaged"),
            ("Headers Error\nCannot open encrypted archive", "damaged"),
            ("Missing volume\nWrong password", "missing-volume"),
            ("Access is denied\nWrong password", "permission"),
            ("Data error in encrypted file. Wrong password?", "ambiguous-data"),
            ("CRC Failed in encrypted file. Wrong password?", "ambiguous-data"),
            ("Unrecognized engine failure", "unknown"),
        ] {
            let error = UniversalCliEngine::encryption_state_from_listing_text(
                false, "Path = partial.bin\nEncrypted = +", diagnostic,
            ).expect_err("failed inspection must not trigger password discovery");
            assert!(error.to_string().contains(&format!("[archive-inspection:{}]", code)));
        }
        assert!(UniversalCliEngine::encryption_state_from_listing_text(
            true, "Path = Headers Error.txt\nEncrypted = +", "",
        ).expect("entry names must not be treated as diagnostics"));
    }

    #[tokio::test]
    #[ignore = "requires pinned external RAR fixtures and bundled 7z"]
    async fn real_rar_inspection_distinguishes_encryption_and_truncation() {
        let fixtures = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../test-results/external-archive-fixtures");
        let engine = UniversalCliEngine::new();
        assert!(!engine.requires_password(&fixtures.join("libarchive-rar5-stored.rar"))
            .await.expect("plain RAR inspection"));
        let encrypted = fixtures.join("libarchive-rar-encrypted.rar");
        assert!(engine.requires_password(&encrypted).await.expect("encrypted RAR inspection"));
        let bytes = std::fs::read(encrypted).expect("pinned encrypted RAR");
        let directory = tempfile::tempdir().expect("isolated truncated copy");
        let truncated = directory.path().join("truncated.rar");
        std::fs::write(&truncated, &bytes[..bytes.len() / 2]).expect("write truncated copy");
        let error = engine.requires_password(&truncated).await.expect_err("truncated RAR");
        assert!(error.to_string().contains("[archive-inspection:"));
    }

    #[tokio::test]
    #[ignore = "requires LONG_REAL_DAMAGED_RAR and reads the archive directory only"]
    async fn real_damaged_rar_does_not_start_password_discovery() {
        let archive = std::env::var("LONG_REAL_DAMAGED_RAR")
            .expect("set LONG_REAL_DAMAGED_RAR to a damaged RAR");
        let error = UniversalCliEngine::new()
            .requires_password(Path::new(&archive))
            .await
            .expect_err("damaged RAR listing must not be accepted as encrypted metadata");

        assert!(error
            .to_string()
            .contains("[archive-inspection:"));
    }

    #[tokio::test]
    #[ignore = "requires LONG_REAL_SPLIT_ARCHIVE and performs a cancellable real extraction"]
    async fn real_split_archive_streams_progress_and_current_files() {
        let archive = std::env::var("LONG_REAL_SPLIT_ARCHIVE")
            .expect("set LONG_REAL_SPLIT_ARCHIVE to the first split volume");
        let archive = std::path::PathBuf::from(archive);
        assert!(archive.is_file(), "real split fixture must exist");
        let engine = UniversalCliEngine::new();
        assert!(
            !engine
                .requires_password(&archive)
                .await
                .expect("inspect real split encryption metadata"),
            "the real plain split archive must not enter password discovery"
        );
        let output = tempfile::tempdir().expect("temporary extraction output");
        let progress = Arc::new(std::sync::Mutex::new(Vec::new()));
        let logs = Arc::new(std::sync::Mutex::new(Vec::new()));
        let cancellation = Arc::new(AtomicBool::new(false));

        let progress_capture = progress.clone();
        let log_capture = logs.clone();
        let cancel_after_observation = cancellation.clone();
        tokio::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_secs(25)).await;
            cancel_after_observation.store(true, Ordering::SeqCst);
        });

        let result = engine
            .extract_with_progress(
                &archive,
                output.path(),
                None,
                true,
                Arc::new(move |value| progress_capture.lock().unwrap().push(value)),
                Arc::new(move |message, _| log_capture.lock().unwrap().push(message)),
                cancellation,
            )
            .await;

        assert!(result.is_err(), "observation run should stop through cancellation");
        assert!(
            progress.lock().unwrap().iter().any(|value| *value > 0.0),
            "real extraction must publish progress before cancellation"
        );
        assert!(
            logs.lock()
                .unwrap()
                .iter()
                .any(|message| message.starts_with("正在解压：")),
            "real extraction must publish the current file"
        );
    }
}
