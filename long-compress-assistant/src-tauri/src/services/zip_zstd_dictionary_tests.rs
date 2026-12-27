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
