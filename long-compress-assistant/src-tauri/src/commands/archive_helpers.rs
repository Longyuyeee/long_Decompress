use crate::services::password_dictionary_service::PasswordDictionaryService;
use crate::services::split_archive_detector::SplitArchiveDetector;
use serde::Serialize;
use std::path::Path;
use std::io::Read;

fn input_archive_format(path: &Path) -> Option<String> {
    if crate::services::sfx_archive::is_executable_path(path) {
        return crate::services::archive_browser::detect_format(path).ok().map(|format|
            crate::services::compression_service::CompressionService::extraction_history_format(path, &format));
    }
    let reader = crate::services::numeric_volume_reader::ZipInputReader::open_seven_zip(path).ok()?;
    let mut header = Vec::with_capacity(512);
    reader.take(512).read_to_end(&mut header).ok()?;
    let mut format = crate::services::archive_format::ArchiveFormat::from_magic(&header);
    if format == crate::services::archive_format::ArchiveFormat::Unknown {
        let logical = if crate::services::numeric_volume_reader::ZipInputReader::is_numeric_first(path) {
            Path::new(path.file_stem()?.to_str()?)
        } else { path };
        format = crate::services::archive_format::ArchiveFormat::from_extension(logical.extension()?.to_str()?);
    }
    if format == crate::services::archive_format::ArchiveFormat::Unknown { return None }
    Some(crate::services::compression_service::CompressionService::extraction_history_format(path, &format))
}

/// Pure path preview: shares execution's naming logic and never creates a directory.
#[tauri::command]
pub fn preview_extraction_output(file_path: String, output_path: String, create_subdirectory: bool) -> Result<String, String> {
    if file_path.trim().is_empty() || output_path.trim().is_empty() {
        return Err("请选择来源文件和输出目录".into());
    }
    Ok(crate::services::compression_service::CompressionService::extraction_output_path(
        Path::new(&file_path), Some(&output_path), create_subdirectory,
    ).to_string_lossy().into_owned())
}

fn destination_state(path: &Path) -> &'static str {
    match std::fs::metadata(path) {
        Ok(metadata) if !metadata.is_dir() => "file",
        Ok(_) => match std::fs::read_dir(path) {
            Ok(mut entries) => match entries.next() {
                None => "empty",
                Some(Ok(_)) => "occupied",
                Some(Err(_)) => "unavailable",
            },
            Err(_) => "unavailable",
        },
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => "missing",
        Err(_) => "unavailable",
    }
}

#[tauri::command]
pub async fn inspect_extraction_destination(path: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || destination_state(Path::new(&path)).to_string())
        .await.map_err(|error| error.to_string())
}

#[cfg(test)]
mod destination_tests {
    use super::*;
    #[test]
    fn distinguishes_new_empty_occupied_and_file_without_creating_output() {
        let temp = tempfile::tempdir().unwrap();
        let missing = temp.path().join("new");
        assert_eq!(destination_state(&missing), "missing");
        assert!(!missing.exists());
        assert_eq!(destination_state(temp.path()), "empty");
        let file = temp.path().join("existing.txt");
        std::fs::write(&file, "original").unwrap();
        assert_eq!(destination_state(temp.path()), "occupied");
        assert_eq!(destination_state(&file), "file");
        assert_eq!(std::fs::read_to_string(file).unwrap(), "original");
    }
}

#[derive(Debug, Serialize)]
pub struct SplitArchiveResponse {
    pub is_split: bool,
    pub format: Option<String>,
    pub archive_format: Option<String>,
    pub base_name: Option<String>,
    pub parts: Vec<String>,
    pub first_part: Option<String>,
    pub total_parts: usize,
    pub total_size: u64,
    pub is_complete: bool,
    pub unconfirmed_tail: bool,
    pub missing_parts: Vec<String>,
}

// Numeric names do not declare a final disk. Read across boundaries without
// parsing every central entry during import. A shifted directory might belong
// to a stored child, so leave that case to the regular ZIP reader.
fn zip_tail(parts: &[std::path::PathBuf], standard: bool) -> anyhow::Result<bool> {
    use crate::services::numeric_volume_reader::NumericVolumeReader;
    use std::io::{Seek, SeekFrom};
    let mut stream = NumericVolumeReader::from_paths(parts.to_vec())?;
    let len = stream.seek(SeekFrom::End(0))?;
    let start = len.saturating_sub(65_557);
    stream.seek(SeekFrom::Start(start))?;
    let mut tail = vec![0; (len - start) as usize];
    stream.read_exact(&mut tail)?;
    if standard {
        // Standard ZIP offsets are disk-relative. Never validate these as numeric slices.
        return Ok(crate::services::standard_zip_reader::find_eocd(&tail).is_some());
    }
    let mut ambiguous = false;
    for at in (0..tail.len().saturating_sub(21)).rev() {
        let record = &tail[at..];
        if !record.starts_with(b"PK\x05\x06") { continue; }
        let comment = usize::from(u16::from_le_bytes([record[20], record[21]]));
        if record.len() < 22 + comment { continue; }
        let size = u32::from_le_bytes(record[12..16].try_into()?);
        let offset = u32::from_le_bytes(record[16..20].try_into()?);
        if u64::from(offset) + u64::from(size) == start + at as u64 && record[4..8] == [0; 4] {
            return Ok(true);
        }
        ambiguous = true;
    }
    if !ambiguous { return Ok(false); }
    match zip_aes::ZipArchive::new(stream) {
        Ok(_) => Ok(true),
        Err(zip_aes::result::ZipError::Io(error)) => Err(error.into()),
        Err(_) => Ok(false),
    }
}

#[tauri::command]
pub async fn detect_split_archive(path: String) -> Result<SplitArchiveResponse, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if crate::services::sfx_archive::is_executable_path(Path::new(&path)) {
            crate::services::archive_browser::detect_format(Path::new(&path)).map_err(|error| error.to_string())?;
        }
        let info = SplitArchiveDetector::detect_split_archive(Path::new(&path))
            .map_err(|error| error.to_string())?;
        let first = info.as_ref().map_or(Path::new(&path), |group| group.first_part.as_path());
        use crate::services::split_archive_detector::SplitFormat;
        let mut unconfirmed_tail = info.as_ref().is_some_and(|group| group.unconfirmed_seven_zip_tail());
        let archive_format = if unconfirmed_tail { Some("7z".to_owned()) } else { input_archive_format(first) };
        if let Some(group) = info.as_ref().filter(|group| group.is_complete) {
            // A successful standard reader has already checked the terminal record.
            // Only re-read the bounded logical tail on failure. Recovery can still
            // inspect local records on the original disks without an end record.
            let standard = group.format == SplitFormat::ZipSplit && archive_format.is_none()
                && SplitArchiveDetector::forum_zip_disk(first).is_none();
            let numeric = group.format == SplitFormat::GenericNumeric
                && matches!(archive_format.as_deref(), Some("zip" | "zipx"));
            if group.total_size < 32 && (group.format == SplitFormat::SevenZipSplit ||
                (group.format == SplitFormat::GenericNumeric && archive_format.as_deref() == Some("7z"))) {
                unconfirmed_tail = true;
            } else if standard || numeric {
                unconfirmed_tail = (standard && first.metadata().map_err(|e| e.to_string())?.len() == 0)
                    || !zip_tail(&group.parts, standard).map_err(|e| e.to_string())?;
            }
        }
        Ok(match info {
            Some(info) => SplitArchiveResponse {
                is_split: true,
                archive_format,
                format: Some(format!("{:?}", info.format)),
                base_name: Some(info.base_name),
                parts: info
                    .parts
                    .iter()
                    .map(|part| part.to_string_lossy().into_owned())
                    .collect(),
                first_part: Some(info.first_part.to_string_lossy().into_owned()),
                total_parts: info.total_parts,
                total_size: info.total_size,
                is_complete: info.is_complete && !unconfirmed_tail,
                unconfirmed_tail,
                missing_parts: info
                    .missing_parts
                    .iter()
                    .map(|part| part.to_string_lossy().into_owned())
                    .collect(),
            },
            None => SplitArchiveResponse {
                is_split: false,
                archive_format,
                format: None,
                base_name: None,
                parts: Vec::new(),
                first_part: None,
                total_parts: 0,
                total_size: 0,
                is_complete: true,
                unconfirmed_tail: false,
                missing_parts: Vec::new(),
            },
        })
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn get_dictionary_passwords(
    file_name: String,
    strategy: String,
) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let service = PasswordDictionaryService::new();
        match strategy.as_str() {
            "common" => Ok(service
                .get_dictionary("common")
                .cloned()
                .unwrap_or_default()),
            "recommended" => Ok(service.get_recommended_strategy(Some(&file_name))),
            _ => Err(format!("Unsupported dictionary strategy: {strategy}")),
        }
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn suggest_zpaq_multipart(path:String)->Result<Option<crate::services::zpaq_multipart::Group>,String>{
 tauri::async_runtime::spawn_blocking(move||crate::services::zpaq_multipart::suggest(Path::new(&path))).await.map_err(|e|e.to_string())?.map_err(|e|format!("{e:#}"))
}
#[tauri::command]
pub async fn confirm_zpaq_multipart(group:crate::services::zpaq_multipart::Group)->Result<String,String>{
 tauri::async_runtime::spawn_blocking(move||crate::services::zpaq_multipart::confirm(&crate::utils::app_paths::app_data_dir(),group).map(|p|p.to_string_lossy().into_owned())).await.map_err(|e|e.to_string())?.map_err(|e|format!("{e:#}"))
}
#[tauri::command]
pub async fn zpaq_multipart_details(path:String)->Result<Option<crate::services::zpaq_multipart::Group>,String>{
 tauri::async_runtime::spawn_blocking(move||crate::services::zpaq_multipart::details(Path::new(&path))).await.map_err(|e|e.to_string())?.map_err(|e|format!("{e:#}"))
}
