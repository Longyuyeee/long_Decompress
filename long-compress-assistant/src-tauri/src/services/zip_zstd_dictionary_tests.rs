use crate::models::compression::DecompressOptions;
use std::path::{Path, PathBuf};
use std::sync::{atomic::AtomicBool, Arc};

fn sample(name: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../tests/fixtures/archives/zip-zstd-dictionary-1106")
        .join(name)
}

fn extract(source: &Path, dest: &Path, options: &DecompressOptions) -> anyhow::Result<()> {
    super::native_extraction::zip::extract_with_optional_window(
        &super::compression_service::CompressionService::for_testing(),
        None,
        "zstd1106",
        source.to_str().unwrap(),
        dest.to_str().unwrap(),
        None,
        options,
    )
}

#[test]
fn zstd1106_missing_dictionary_is_neither_password_nor_corruption() {
    let source = sample("orders.zip");
    let dest = tempfile::tempdir().unwrap();
    let err = extract(&source, dest.path(), &DecompressOptions::default()).unwrap_err();
    let message = format!("{err:#}");
    assert!(
        message.contains("[archive-inspection:zstd-dictionary]"),
        "{message}"
    );
    assert!(!message.contains("密码"), "{message}");
    let report = tokio::runtime::Runtime::new()
        .unwrap()
        .block_on(super::archive_diagnostics::diagnose_archive(
            &source,
            None,
            Arc::new(AtomicBool::new(false)),
        ))
        .unwrap();
    assert_eq!(report.status, "unsupported_feature", "{:?}", report.issues);
    assert_eq!(report.recoverability, "diagnostic_only");
    assert!(!report.can_repair);
    assert!(report.issues.iter().any(|i| i.detail.contains("外部字典")));
}

fn supplied(path: &Path) -> DecompressOptions {
    DecompressOptions {
        zstd_dictionary_path: Some(path.to_string_lossy().into_owned()),
        parallel_zip: true,
        preserve_paths: true,
        ..Default::default()
    }
}

#[test]
fn zstd1106_correct_dictionary_is_local_to_one_task_even_with_parallel_enabled() {
    let root = tempfile::tempdir().unwrap();
    let source = sample("orders.zip");
    let dest = root.path().join("订单解压");
    let bytes = std::fs::read(&source).unwrap();
    let dictionary = root.path().join("订单 字典.dict");
    std::fs::copy(sample("orders.dict"), &dictionary).unwrap();
    let options = supplied(&dictionary);
    assert!(serde_json::to_value(&options)
        .unwrap()
        .get("zstd_dictionary_path")
        .is_none());
    extract(&source, &dest, &options).unwrap();
    let order = std::fs::read(sample("order.bin")).unwrap().repeat(2);
    assert_eq!(std::fs::read(dest.join("订单/明细.txt")).unwrap(), order);
    assert_eq!(std::fs::read(dest.join("说明.txt")).unwrap(), b"start");
    assert_eq!(std::fs::read(dest.join("end.txt")).unwrap(), b"end");
    let err = extract(
        &source,
        &root.path().join("第二次"),
        &DecompressOptions::default(),
    )
    .unwrap_err();
    assert!(err.to_string().contains("zstd-dictionary"));
    assert_eq!(
        std::fs::read(&dictionary).unwrap(),
        std::fs::read(sample("orders.dict")).unwrap()
    );
    assert_eq!(std::fs::read(source).unwrap(), bytes);
}

#[test]
fn zstd1106_wrong_unavailable_invalid_or_oversize_never_count_as_skippable_corruption() {
    let root = tempfile::tempdir().unwrap();
    let file = root.path().join("invalid.dict");
    let bad = std::fs::File::create(&file).unwrap();
    bad.set_len(8 * 1024 * 1024 + 1).unwrap();
    for path in [
        sample("other.dict"),
        sample("absent"),
        sample("order.bin"),
        file,
    ] {
        let dest = tempfile::tempdir().unwrap();
        let mut options = supplied(&path);
        options.skip_corrupted = true;
        let err = extract(&sample("orders.zip"), dest.path(), &options).unwrap_err();
        assert!(err.to_string().contains("zstd-dictionary"), "{err:#}");
    }
}

#[test]
fn zstd1106_multidict_selects_per_frame_checks_crc_and_rejects_repeated_ids() {
    let root = tempfile::tempdir().unwrap();
    let order = std::fs::read(sample("order.bin")).unwrap();
    let mut options = supplied(&sample("other.dict"));
    options
        .zstd_additional_dictionaries
        .push(sample("orders.dict").to_string_lossy().into_owned());
    assert!(!serde_json::to_string(&options).unwrap().contains(".dict"));
    for (name, expected) in [
        ("entries.zip", vec!["A.txt", "B.txt"]),
        ("frames.zip", vec!["AB.txt"]),
    ] {
        let output = root.path().join(name);
        extract(&sample(name), &output, &options).unwrap();
        for file in expected {
            assert_eq!(
                std::fs::read(output.join(file)).unwrap(),
                order.repeat(if file == "AB.txt" { 2 } else { 1 })
            );
        }
    }
    let mut bytes = std::fs::read(sample("frames.zip")).unwrap();
    let first = root.path().join("订单.zip.001");
    let tail = root.path().join("订单.zip.002");
    let pos = bytes
        .windows(4)
        .rposition(|w| w == [40, 181, 47, 253])
        .unwrap()
        + 6;
    std::fs::write(&first, &bytes[..pos]).unwrap();
    std::fs::write(&tail, &bytes[pos..]).unwrap();
    let resolved =
        super::compression_service::CompressionService::resolve_extraction_source(&tail).unwrap();
    let split = root.path().join("split");
    extract(Path::new(&resolved), &split, &options).unwrap();
    assert_eq!(
        std::fs::read(split.join("AB.txt")).unwrap(),
        order.repeat(2)
    );
    for (magic, offset) in [([80, 75, 3, 4], 14), ([80, 75, 1, 2], 16)] {
        let at = bytes.windows(4).position(|w| w == magic).unwrap();
        bytes[at + offset] ^= 1;
    }
    let corrupt = root.path().join("crc.zip");
    std::fs::write(&corrupt, bytes).unwrap();
    options.skip_corrupted = true;
    let error = extract(&corrupt, &root.path().join("bad"), &options).unwrap_err();
    assert!(error.to_string().contains("CRC"), "{error:#}");
    options
        .zstd_additional_dictionaries
        .push(sample("orders.dict").to_string_lossy().into_owned());
    let error = extract(
        &sample("frames.zip"),
        &root.path().join("duplicate"),
        &options,
    )
    .unwrap_err();
    assert!(error.to_string().contains("重复"), "{error:#}");
}

#[test]
fn zstd1106_selected_entries_numeric_parts_and_crc_are_still_enforced() {
    let root = tempfile::tempdir().unwrap();
    let mut bytes = std::fs::read(sample("orders.zip")).unwrap();
    let dest = root.path().join("partial");
    let mut options = supplied(&sample("orders.dict"));
    options.selected_entries = vec!["订单/明细.txt".into()];
    let head = root.path().join("下载.zip.001");
    std::fs::write(&head, &bytes[..630]).unwrap();
    let tail = root.path().join("下载.zip.002");
    std::fs::write(&tail, &bytes[630..]).unwrap();
    let resolved =
        super::compression_service::CompressionService::resolve_extraction_source(&tail).unwrap();
    assert_eq!(Path::new(&resolved), head);
    extract(Path::new(&resolved), &dest, &options).unwrap();
    assert_eq!(
        std::fs::read(dest.join("订单/明细.txt")).unwrap(),
        std::fs::read(sample("order.bin")).unwrap().repeat(2)
    );
    assert!(!dest.join("end.txt").exists() && !dest.join("说明.txt").exists());
    for (magic, offset) in [([80, 75, 3, 4], 14), ([80, 75, 1, 2], 16)] {
        let pos = bytes
            .windows(4)
            .enumerate()
            .filter(|(_, w)| *w == magic)
            .find(|(i, _)| bytes[i + offset - 6] == 93)
            .unwrap()
            .0;
        bytes[pos + offset] ^= 1;
    }
    let corrupt = root.path().join("crc.zip");
    std::fs::write(&corrupt, &bytes).unwrap();
    let err = extract(&corrupt, &root.path().join("crc"), &options).unwrap_err();
    assert!(
        err.to_string().to_lowercase().contains("checksum")
            || err.to_string().to_lowercase().contains("crc"),
        "{err:#}"
    );
}
