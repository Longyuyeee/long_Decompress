//! Explicit nested extraction. Only the publishing transaction can nominate inputs.
use super::extraction_transaction::ensure_no_link_ancestors;
use super::split_archive_detector::SplitArchiveDetector;
use anyhow::{ensure, Result};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

pub const MAX_CHILDREN: usize = 32;
pub const MAX_DEPTH: u8 = 3;
pub const MAX_BYTES: u64 = 2 * 1024 * 1024 * 1024;

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum RecycleOutcome {
    Moved,
    Cancelled,
    Changed,
    Failed,
}

#[derive(Debug)]
pub struct Child {
    pub path: PathBuf,
    revision: String,
}

impl Child {
    fn inspect(path: &Path) -> Result<Self> {
        ensure_no_link_ancestors(path)?;
        ensure!(path.is_file(), "内层文件不存在");
        ensure!(SplitArchiveDetector::detect_split_archive(path)?.is_none(), "内层分卷请单独处理");
        Ok(Self { path: path.to_owned(), revision: super::image_reader::revision(path)? })
    }

    pub fn unchanged(&self) -> bool {
        Self::inspect(&self.path).is_ok_and(|current| current.revision == self.revision)
    }

    // The blocking pool can be busy. Check the file and cancellation flag in
    // the worker immediately before handing the path to the recycle service.
    pub(crate) fn recycle(
        &self,
        cancelled: &AtomicBool,
        send: impl FnOnce(&[PathBuf]) -> Result<usize>,
    ) -> RecycleOutcome {
        if !self.unchanged() {
            return RecycleOutcome::Changed;
        }
        if cancelled.load(Ordering::SeqCst) {
            return RecycleOutcome::Cancelled;
        }
        match send(std::slice::from_ref(&self.path)) {
            Ok(1) => RecycleOutcome::Moved,
            _ => RecycleOutcome::Failed,
        }
    }
}

#[derive(Default, Debug)]
pub struct Published {
    pub bytes: u64,
    pub children: Vec<Child>,
    pub skipped: usize,
}

#[derive(Debug)]
pub struct Continuation {
    pub depth: u8,
    pub recycle: bool,
    pub mark: bool,
}

#[derive(Debug)]
pub struct Receipt {
    pub continuation: Option<Continuation>,
    limit: Option<u64>,
    collect: bool,
    published: Mutex<Published>,
}

impl Receipt {
    // Kept alongside the outer staging area if the user needs to resolve conflicts.
    // The plan is never serialized and child submissions cannot restart a chain.
    pub fn root(depth: u8, recycle: bool, mark: bool) -> Self {
        Self {
            continuation: Some(Continuation { depth, recycle, mark }),
            ..Self::new(None, true)
        }
    }

    pub fn new(limit: Option<u64>, collect: bool) -> Self {
        Self { continuation: None, limit, collect, published: Mutex::default() }
    }

    pub fn check_limit(&self, bytes: Option<u64>) -> Result<()> {
        if let Some(limit) = self.limit {
            ensure!(bytes.is_some_and(|bytes| bytes <= limit), "内层展开量未知或已超出本次额度");
        }
        Ok(())
    }

    pub fn record(&self, created: &[PathBuf], bytes: u64) {
        let mut result = Published { bytes, ..Default::default() };
        if self.collect {
            for file in created {
                let ext = file.extension().and_then(|s| s.to_str()).unwrap_or("").to_ascii_lowercase();
                if !matches!(ext.as_str(), "zip" | "zipx" | "7z" | "rar" | "tar" | "tgz" | "tbz2" | "txz") {
                    continue;
                }
                if result.children.len() < MAX_CHILDREN {
                    if let Ok(child) = Child::inspect(file) {
                        result.children.push(child);
                        continue;
                    }
                }
                result.skipped += 1;
            }
        }
        *self.published.lock().unwrap_or_else(|e| e.into_inner()) = result;
    }

    pub fn take(&self) -> Published {
        std::mem::take(&mut *self.published.lock().unwrap_or_else(|e| e.into_inner()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::compression::DecompressOptions;
    use crate::services::extraction_transaction::commit_staged_extraction;
    use std::sync::Arc;

    #[test]
    fn delayed_recycle_retains_changed_cancelled_and_rejected_children() {
        let root = tempfile::tempdir().unwrap();
        let file = root.path().join("child.zip");
        std::fs::write(&file, [1; 128]).unwrap();
        let child = Child::inspect(&file).unwrap();
        let flag = AtomicBool::new(true);
        assert_eq!(child.recycle(&flag, |_| panic!("cancelled")), RecycleOutcome::Cancelled);
        flag.store(false, Ordering::SeqCst);
        assert_eq!(child.recycle(&flag, |_| anyhow::bail!("denied")), RecycleOutcome::Failed);
        assert_eq!(std::fs::read(&file).unwrap(), [1; 128]);
        std::fs::write(&file, [2; 256]).unwrap();
        assert_eq!(child.recycle(&flag, |_| panic!("changed")), RecycleOutcome::Changed);
        assert_eq!(std::fs::read(&file).unwrap(), [2; 256]);

        let new_child = Child::inspect(&file).unwrap();
        let isolated_bin = root.path().join("recycled.zip");
        let result = new_child.recycle(&flag, |paths| {
            assert_eq!(paths, std::slice::from_ref(&file));
            std::fs::rename(&paths[0], &isolated_bin)?;
            Ok(1)
        });
        assert_eq!(result, RecycleOutcome::Moved);
        assert!(!file.exists());
        assert_eq!(std::fs::read(isolated_bin).unwrap(), [2; 256]);
    }

    #[test]
    fn only_new_outputs_are_scanned_and_renamed_outputs_keep_their_published_path() {
        for policy in ["rename", "skip", "overwrite"] {
            let root = tempfile::tempdir().unwrap();
            let staging = root.path().join("stage");
            let output = root.path().join("out");
            std::fs::create_dir_all(&staging).unwrap();
            std::fs::create_dir_all(&output).unwrap();
            std::fs::write(output.join("old.zip"), [0; 100]).unwrap();
            std::fs::write(output.join("other.zip"), [1; 100]).unwrap();
            std::fs::write(staging.join("old.zip"), [2; 32]).unwrap();
            std::fs::write(staging.join("image.jpg"), [3; 64]).unwrap();
            let receipt = Arc::new(Receipt::new(None, true));
            let opts = DecompressOptions {
                conflict_policy: policy.into(), nested_receipt: Some(receipt.clone()), ..Default::default()
            };
            commit_staged_extraction("root.7z", &staging, &output, &opts, |_| {}).unwrap();
            let layer = receipt.take();
            assert_eq!(layer.children.len(), usize::from(policy == "rename"));
            for child in layer.children {
                assert_ne!(child.path, output.join("old.zip"));
                assert!(child.unchanged());
                std::fs::write(&child.path, [4; 12]).unwrap();
                assert!(!child.unchanged());
            }
        }
    }

    #[test]
    fn pending_confirmation_retains_plan_and_only_returns_the_final_renamed_path() {
        use crate::services::extraction_transaction::commit_staged_extraction_with_resolutions;
        let dir = tempfile::tempdir().unwrap();
        let staging = dir.path().join("pending");
        let output = dir.path().join("existing");
        std::fs::create_dir(&staging).unwrap();
        std::fs::create_dir(&output).unwrap();
        std::fs::write(staging.join("part.zip"), b"new bytes").unwrap();
        std::fs::write(output.join("part.zip"), b"original").unwrap();
        let opts = DecompressOptions {
            conflict_policy: "ask".into(), nested_receipt: Some(Arc::new(Receipt::root(2, true, true))),
            ..Default::default()
        };
        let pending = opts.clone();
        assert!(commit_staged_extraction("root.zip", &staging, &output, &opts, |_| {}).is_err());
        assert!(opts.nested_receipt.unwrap().take().children.is_empty());
        commit_staged_extraction_with_resolutions(
            "root.zip", &staging, &output, &pending, &Default::default(), Some("rename"), |_| {},
        ).unwrap();
        let receipt = pending.nested_receipt.unwrap();
        let plan = receipt.continuation.as_ref().unwrap();
        assert_eq!((plan.depth, plan.recycle, plan.mark), (2, true, true));
        let published = receipt.take();
        assert_eq!(published.children.len(), 1);
        assert_eq!(std::fs::read(&published.children[0].path).unwrap(), b"new bytes");
        assert_eq!(std::fs::read(output.join("part.zip")).unwrap(), b"original");
        assert!(receipt.take().children.is_empty());
    }

    #[test]
    fn real_zip_chain_only_publishes_new_members_in_receipt_order() {
        use std::io::{Cursor, Write};
        fn pack(name: &str, content: &[u8]) -> Vec<u8> {
            let mut writer = zip_aes::ZipWriter::new(Cursor::new(Vec::new()));
            writer.start_file(name, zip_aes::write::SimpleFileOptions::default()).unwrap();
            writer.write_all(content).unwrap();
            writer.finish().unwrap().into_inner()
        }
        let root = tempfile::tempdir().unwrap();
        let out = root.path().join("out");
        std::fs::create_dir(&out).unwrap();
        let nested = pack("result.txt", b"verified");
        let middle = pack("last.zip", &nested);
        let source = root.path().join("outer.zip");
        std::fs::write(&source, pack("middle.zip", &middle)).unwrap();
        std::fs::write(out.join("other.zip"), pack("unrelated.txt", b"old")).unwrap();
        let mut path = source;
        let mut directory = out.clone();
        let mut budget = MAX_BYTES;
        for level in 0..=2 {
            let staging = tempfile::tempdir_in(root.path()).unwrap();
            let mut archive = zip_aes::ZipArchive::new(std::fs::File::open(&path).unwrap()).unwrap();
            archive.extract(staging.path()).unwrap();
            let receipt = Arc::new(Receipt::new(Some(budget), level < 2));
            let opts = DecompressOptions {
                conflict_policy: "rename".into(), nested_receipt: Some(receipt.clone()), ..Default::default()
            };
            commit_staged_extraction(path.to_str().unwrap(), staging.path(), &directory, &opts, |_| {}).unwrap();
            let mut published = receipt.take();
            assert_eq!(published.skipped, 0);
            assert_eq!(published.children.len(), usize::from(level < 2));
            budget -= published.bytes;
            if let Some(child) = published.children.pop() {
                assert!(child.unchanged());
                path = child.path;
                directory = path.with_extension("");
            }
        }
        assert_eq!(std::fs::read(directory.join("result.txt")).unwrap(), b"verified");
        assert!(!out.join("other").exists());
        assert_eq!(MAX_BYTES - budget, (middle.len() + nested.len() + 8) as u64);
    }

    #[test]
    fn refuses_unknown_or_oversized_children_before_publishing_any_file() {
        let dir = tempfile::tempdir().unwrap();
        let staging = dir.path().join("stage");
        let output = dir.path().join("out");
        std::fs::create_dir_all(&staging).unwrap();
        std::fs::write(staging.join("a.txt"), [0; 6]).unwrap();
        std::fs::write(staging.join("b.txt"), [0; 6]).unwrap();
        let receipt = Arc::new(Receipt::new(Some(10), true));
        assert!(receipt.check_limit(None).is_err());
        assert!(receipt.check_limit(Some(10)).is_ok());
        let opts = DecompressOptions { nested_receipt: Some(receipt), ..Default::default() };
        assert!(commit_staged_extraction("root.zip", &staging, &output, &opts, |_| {}).is_err());
        assert!(!output.join("a.txt").exists());
        assert!(staging.join("b.txt").exists());
    }
}
