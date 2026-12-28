//! A valid child ZIP cannot establish that the user's outer ZIP is complete.
use super::{archive_browser, compression_verification, universal_engine::UniversalCliEngine};
use std::{
    fs,
    io::{Cursor, Write},
    path::Path,
};
use zip_aes::{write::SimpleFileOptions, CompressionMethod, ZipWriter};

fn stored(items: &[(&str, &[u8])], encrypted: bool) -> Vec<u8> {
    let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
    for &(name, bytes) in items {
        let mut options =
            SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
        if encrypted {
            options = options.with_aes_encryption(zip_aes::AesMode::Aes256, "fixture");
        }
        writer.start_file(name, options).unwrap();
        writer.write_all(bytes).unwrap();
    }
    writer.finish().unwrap().into_inner()
}

fn outer(encrypted: bool) -> Vec<u8> {
    let child = stored(&[("说明.txt", b"child")], encrypted);
    stored(&[("清单.txt", b"manifest"), ("资料.zip", &child)], false)
}

async fn assert_outer(path: &Path) {
    assert!(!UniversalCliEngine::zip_requires_password(path).unwrap());
    compression_verification::verify_numeric_zip(path, None, || false).unwrap();
    let list = archive_browser::browse_archive(path, None).await.unwrap();
    assert_eq!(
        list.entries
            .iter()
            .map(|e| e.path.as_str())
            .collect::<Vec<_>>(),
        ["清单.txt", "资料.zip"]
    );
}

#[tokio::test]
async fn import_waits_for_a_real_tail_without_guessing_the_last_number() {
    use crate::commands::archive_helpers::detect_split_archive;
    let dir = tempfile::tempdir().unwrap();
    for ext in ["zip", "zipx"] {
        let path = |index| dir.path().join(format!("交付.{ext}.{index:03}"));
        let source = path(1).to_string_lossy().into_owned();
        let data = outer(true);
        fs::write(path(1), &data[..data.len() - 10]).unwrap();
        let missing = detect_split_archive(source.clone()).await.unwrap();
        assert!(missing.unconfirmed_tail && !missing.is_complete && missing.missing_parts.is_empty());
        fs::write(path(3), &data[data.len() - 10..]).unwrap();
        let gap = detect_split_archive(source.clone()).await.unwrap();
        assert!(!gap.unconfirmed_tail && !gap.is_complete);
        assert_eq!(gap.missing_parts, [path(2).to_string_lossy()]);
        fs::rename(path(3), path(2)).unwrap();
        assert!(detect_split_archive(source.clone()).await.unwrap().is_complete);
        fs::remove_file(path(2)).unwrap();
        fs::write(path(1), &data).unwrap();
        assert!(detect_split_archive(source).await.unwrap().is_complete);
    }
}

#[tokio::test]
async fn truncated_outer_never_promotes_a_stored_zip() {
    let dir = tempfile::tempdir().unwrap();
    for encrypted in [false, true] {
        let data = outer(encrypted);
        let file = dir.path().join("收到.zip");
        for cut in [1, 10, 22, 40] {
            fs::write(&file, &data[..data.len() - cut]).unwrap();
            let result = UniversalCliEngine::zip_requires_password(&file);
            assert!(
                result.is_err(),
                "outer -{cut} bytes, child encrypted={encrypted}, got {result:?}"
            );
            assert!(result
                .unwrap_err()
                .to_string()
                .contains("[archive-inspection:damaged]"));
            assert!(archive_browser::browse_archive(&file, None).await.is_err());
            assert!(compression_verification::verify_numeric_zip(&file, None, || false).is_err());
        }
        fs::write(&file, data).unwrap();
        assert_outer(&file).await;
    }
}

#[tokio::test]
async fn missing_last_numeric_volume_then_restored_with_split_end_record() {
    let dir = tempfile::tempdir().unwrap();
    let bytes = outer(false);
    let first = dir.path().join("交付.zip.001");
    let second = dir.path().join("交付.zip.002");
    let split = bytes.len() - 10;
    fs::write(&first, &bytes[..split / 2]).unwrap();
    fs::write(&second, &bytes[split / 2..split]).unwrap();
    assert!(archive_browser::browse_archive(&first, None).await.is_err());
    assert!(compression_verification::verify_numeric_zip(&first, None, || false).is_err());
    fs::write(dir.path().join("交付.zip.003"), &bytes[split..]).unwrap();
    assert_outer(&first).await;
}

#[tokio::test]
async fn complete_zip_keeps_comment_trailing_data_and_single_numeric_piece() {
    let dir = tempfile::tempdir().unwrap();
    let mut bytes = outer(true);
    let single = dir.path().join("完整.zip.001");
    fs::write(&single, &bytes).unwrap();
    assert_outer(&single).await;
    let at = bytes.len() - 2;
    bytes[at..].copy_from_slice(&4u16.to_le_bytes());
    bytes.extend_from_slice(b"note");
    let file = dir.path().join("完整.zip");
    fs::write(&file, &bytes).unwrap();
    assert_outer(&file).await;
    bytes.extend_from_slice(b"trailing bytes");
    fs::write(&file, &bytes).unwrap();
    assert_outer(&file).await;
}

#[tokio::test]
async fn child_footer_in_a_comment_does_not_hide_the_outer_directory() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("说明.zip");
    let mut data = outer(false);
    let child = stored(&[("nested.txt", b"comment")], false);
    let size = data.len() - 2;
    data[size..].copy_from_slice(&(child.len() as u16).to_le_bytes());
    data.extend(child);
    fs::write(&file, data).unwrap();
    assert_outer(&file).await;
}

#[test]
fn explicit_rescue_uses_outer_local_records() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("恢复.zip");
    let mut bytes = outer(true);
    bytes.truncate(bytes.len() - 10);
    fs::write(&file, bytes).unwrap();
    let reader = super::zip_recovery_reader::RecoveryReader::open(
        &file,
        &std::sync::atomic::AtomicBool::new(false),
    )
    .unwrap();
    assert!(reader.directory_rebuilt);
    assert!(!reader.encrypted);
    assert_eq!(reader.names, ["清单.txt", "资料.zip"]);
}

#[test]
fn empty_outer_and_empty_child_are_distinct() {
    let empty = stored(&[], false);
    assert!(zip_aes::ZipArchive::new(Cursor::new(&empty))
        .unwrap()
        .is_empty());
    let mut container = stored(&[("empty.zip", &empty)], false);
    container.truncate(container.len() - 22);
    assert!(zip_aes::ZipArchive::new(Cursor::new(container)).is_err());
}
