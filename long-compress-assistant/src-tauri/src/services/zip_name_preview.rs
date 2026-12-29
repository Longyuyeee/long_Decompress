//! Read-only comparison of legacy ZIP names. Never use preview strings as
//! entry selectors, filesystem destinations or password encoding choices.
use super::archive_entry_open::normalize_safe_entry_path;
use super::numeric_volume_reader::ZipInputReader;
use anyhow::{ensure, Result};
use encoding_rs::{BIG5, EUC_KR, GBK, SHIFT_JIS, UTF_8};
use serde::{Deserialize, Serialize};
use std::borrow::Cow;
use std::io::{Read, Seek};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use zip_aes::ZipArchive;

const MAX_SAMPLES: usize = 12;
const MAX_SAMPLE_BYTES: usize = 32 * 1024;

#[derive(Clone, Copy, Deserialize, Serialize, Debug)]
#[serde(rename_all = "lowercase")]
pub enum NameEncoding {
    Utf8,
    Cp936,
    Cp950,
    Cp932,
    Cp949,
}

impl NameEncoding {
    fn decode(self, bytes: &[u8]) -> Option<Cow<'_, str>> {
        let encoding = match self {
            Self::Utf8 => UTF_8,
            Self::Cp936 => GBK,
            Self::Cp950 => BIG5,
            Self::Cp932 => SHIFT_JIS,
            Self::Cp949 => EUC_KR,
        };
        // A trail byte can itself be 0x5c (e.g. Shift-JIS 表). Splitting on
        // backslashes before decoding would turn one character into a folder.
        encoding.decode_without_bom_handling_and_without_replacement(bytes)
    }
}

/// An explicit per-operation choice, valid only for the previewed directory.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Choice {
    pub encoding: NameEncoding,
    pub revision: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Sample {
    pub index: usize,
    pub current: String,
    pub candidate: String,
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Preview {
    pub choice: Option<Choice>,
    pub conflicts: usize,
    pub total: usize,
    pub changed: usize,
    pub undecodable: usize,
    pub invalid_path: usize,
    pub samples: Vec<Sample>,
}

pub fn preview(path: &Path, encoding: NameEncoding, cancelled: &AtomicBool) -> Result<Preview> {
    ensure!(!cancelled.load(Ordering::Relaxed), "已取消");
    let archive = ZipArchive::new(ZipInputReader::open(path)?)?;
    compare(&archive, encoding, cancelled)
}

fn compare<R: Read + Seek>(
    archive: &ZipArchive<R>,
    encoding: NameEncoding,
    cancelled: &AtomicBool,
) -> Result<Preview> {
    let (summary, _) = resolve(archive, encoding, None, || {
        ensure!(!cancelled.load(Ordering::Relaxed), "已取消");
        Ok(())
    })?;
    Ok(summary)
}

pub(crate) fn apply<R: Read + Seek>(
    archive: &mut ZipArchive<R>,
    choice: Option<&Choice>,
    check: impl FnMut() -> Result<()>,
) -> Result<()> {
    let Some(choice) = choice else { return Ok(()) };
    let (_, names) = resolve(archive, choice.encoding, Some(&choice.revision), check)?;
    archive.set_display_names(names)?;
    Ok(())
}

fn valid_path(value: &str) -> bool {
    let stripped = value.strip_suffix('/').unwrap_or(value);
    stripped.split('/').count() <= 256
        && !stripped.split('/').any(|part| {
            part.is_empty()
                || part.ends_with([' ', '.'])
                || part.encode_utf16().count() > 255
                || part.contains(['<', '>', '"', '|', '?', '*'])
                || part.chars().any(char::is_control)
        })
        && normalize_safe_entry_path(stripped).is_ok()
}

// All names, including already-correct Unicode ones, take part in the
// conflict check. No caller can supply arbitrary replacement names.
fn resolve<R: Read + Seek>(
    archive: &ZipArchive<R>,
    encoding: NameEncoding,
    expected: Option<&str>,
    mut check: impl FnMut() -> Result<()>,
) -> Result<(Preview, Vec<Box<str>>)> {
    use std::collections::HashMap;
    // The opt-in operation has a separate memory budget. Unmodified ZIPs go
    // through the original path without allocating a plan.
    ensure!(
        archive.len() <= 500_000,
        "压缩包内项目过多，无法预览文件名。"
    );
    let mut summary = Preview {
        total: archive.len(),
        conflicts: usize::from(archive.has_collapsed_names()),
        ..Default::default()
    };
    let mut remaining = MAX_SAMPLE_BYTES;
    let mut names = Vec::new();
    let mut paths = HashMap::<String, bool>::new();
    let mut hash = blake3::Hasher::new();
    hash.update(&[encoding as u8]);
    let mut path_bytes = 0usize;
    for (index, entry) in archive.directory_metadata().enumerate() {
        check()?;
        let raw = &*entry.file_name_raw;
        let current = &*entry.file_name;
        hash.update(&(raw.len() as u64).to_le_bytes());
        hash.update(raw);
        hash.update(&[entry.is_utf8 as u8]);
        hash.update(&entry.flags.to_le_bytes());
        hash.update(&entry.header_start.to_le_bytes());
        hash.update(&entry.crc32.to_le_bytes());
        hash.update(&entry.compressed_size.to_le_bytes());
        hash.update(&entry.uncompressed_size.to_le_bytes());
        let decoded = if entry.is_utf8 || raw.is_ascii() {
            Cow::Borrowed(current)
        } else if let Some(value) = encoding.decode(raw) {
            value
        } else {
            summary.undecodable += 1;
            continue;
        };
        let normalized = decoded.replace('\\', "/");
        if !valid_path(&normalized) {
            summary.invalid_path += 1;
            continue;
        }
        let directory = normalized.ends_with('/');
        let key = normalized.trim_end_matches('/').to_lowercase();
        path_bytes += key.len() + normalized.len();
        ensure!(path_bytes <= 64 * 1024 * 1024, "文件名总长度超出预览限制。");
        if paths.insert(key, directory).is_some() {
            summary.conflicts += 1;
        }
        if decoded != current {
            summary.changed += 1;
            let bytes = current.len() + normalized.len();
            if summary.samples.len() < MAX_SAMPLES && bytes <= remaining {
                remaining -= bytes;
                summary.samples.push(Sample {
                    index,
                    current: current.to_owned(),
                    candidate: normalized.clone(),
                });
            }
        }
        if expected.is_some() {
            names.push(normalized.into_boxed_str());
        }
    }
    // A regular file cannot also serve as an ancestor directory. Inspect the
    // whole set so the answer does not depend on entry order.
    for name in paths.keys() {
        check()?;
        let mut path = name.as_str();
        while let Some((parent, _)) = path.rsplit_once('/') {
            if paths.get(parent) == Some(&false) {
                summary.conflicts += 1;
                break;
            }
            path = parent;
        }
    }
    let revision = hash.finalize().to_hex().to_string();
    let usable = summary.changed > 0
        && summary.conflicts == 0
        && summary.undecodable == 0
        && summary.invalid_path == 0;
    if let Some(expected) = expected {
        ensure!(expected == revision, "压缩包目录已变化，请重新预览文件名。");
        ensure!(
            usable && names.len() == archive.len(),
            "文件名无法完整修正或存在重名，请重新选择编码。"
        );
    }
    if usable {
        summary.choice = Some(Choice { encoding, revision });
    }
    Ok((summary, names))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    // Construct tiny stored members so we can choose the exact name bytes and
    // flags, including names which a modern writer would always mark UTF-8.
    fn fixture(entries: &[(&[u8], u16, &[u8])]) -> Vec<u8> {
        let mut out = Vec::new();
        let mut central = Vec::new();
        for &(name, flags, extra) in entries {
            let mut local = [0u8; 30];
            local[..4].copy_from_slice(b"PK\x03\x04");
            local[4] = 20;
            local[6..8].copy_from_slice(&flags.to_le_bytes());
            local[26..28].copy_from_slice(&(name.len() as u16).to_le_bytes());
            local[28..30].copy_from_slice(&(extra.len() as u16).to_le_bytes());
            let mut entry = [0u8; 46];
            entry[..4].copy_from_slice(b"PK\x01\x02");
            entry[4] = 20;
            entry[6..32].copy_from_slice(&local[4..]);
            entry[42..].copy_from_slice(&(out.len() as u32).to_le_bytes());
            central.extend_from_slice(&entry);
            central.extend_from_slice(name);
            central.extend_from_slice(extra);
            out.extend_from_slice(&local);
            out.extend_from_slice(name);
            out.extend_from_slice(extra);
        }
        let mut end = [0u8; 22];
        end[..4].copy_from_slice(b"PK\x05\x06");
        let count = (entries.len() as u16).to_le_bytes();
        end[8..10].copy_from_slice(&count);
        end[10..12].copy_from_slice(&count);
        end[12..16].copy_from_slice(&(central.len() as u32).to_le_bytes());
        end[16..20].copy_from_slice(&(out.len() as u32).to_le_bytes());
        out.extend_from_slice(&central);
        out.extend_from_slice(&end);
        out
    }

    #[test]
    fn corrects_legacy_names_without_overriding_utf8_or_unicode_path_hints() {
        let original = b"caf\x82.txt";
        let utf8 = "资料/你好.txt";
        let extra_name = "café.txt";
        let mut extra = vec![0x75, 0x70, (extra_name.len() + 5) as u8, 0, 1];
        extra.extend_from_slice(&crc32fast::hash(original).to_le_bytes());
        extra.extend_from_slice(extra_name.as_bytes());
        let fixture = fixture(&[
            (b"notes.txt", 0, &[]),
            (utf8.as_bytes(), 0x800, &[]),
            (original, 0, &extra),
            (b"\xd7\xca\xc1\xcf/\xb1\xa8\xb8\xe6.txt", 0, &[]),
        ]);
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("旧名称.zip");
        std::fs::write(&path, &fixture).unwrap();
        let result = preview(&path, NameEncoding::Cp936, &false.into()).unwrap();
        assert_eq!(
            (
                result.total,
                result.changed,
                result.undecodable,
                result.invalid_path
            ),
            (4, 1, 0, 0)
        );
        assert_eq!(result.samples[0].index, 3);
        assert_eq!(result.samples[0].candidate, "资料/报告.txt");
        assert_eq!(std::fs::read(&path).unwrap(), fixture);
    }

    #[test]
    fn decode_before_separating_components_and_ignore_encrypted_payloads() {
        for (encoding, name, raw) in [
            (NameEncoding::Cp932, "表.txt", b"\x95\x5c.txt".as_slice()),
            (NameEncoding::Cp950, "中文.txt", b"\xa4\xa4\xa4\xe5.txt"),
            (NameEncoding::Cp949, "한글.txt", b"\xc7\xd1\xb1\xdb.txt"),
            (NameEncoding::Utf8, "旧包.txt", "旧包.txt".as_bytes()),
        ] {
            let bytes = fixture(&[(raw, 1, &[])]);
            let zip = ZipArchive::new(Cursor::new(bytes)).unwrap();
            let result = compare(&zip, encoding, &false.into()).unwrap();
            assert_eq!(result.samples[0].candidate, name);
        }
    }

    #[cfg(windows)]
    #[test]
    fn reads_legacy_names_from_real_seven_zip_files_without_opening_members() {
        use std::os::windows::process::CommandExt;
        use std::process::Command;
        let engine = Path::new(env!("CARGO_MANIFEST_DIR")).join("resources/archive-engine/7z.exe");
        let tmp = tempfile::tempdir().unwrap();
        for (page, encoding, name) in [
            ("936", NameEncoding::Cp936, "旧中文报告.txt"),
            ("950", NameEncoding::Cp950, "中文.txt"),
            ("932", NameEncoding::Cp932, "表紙.txt"),
            ("949", NameEncoding::Cp949, "한글.txt"),
        ] {
            std::fs::write(tmp.path().join(name), b"sample").unwrap();
            let path = tmp.path().join(format!("{page}.zip"));
            let result = Command::new(&engine)
                .creation_flags(0x08000000)
                .current_dir(tmp.path())
                .args(["a", "-tzip", "-mcl=on", "-mem=AES256", "-ppreview-fixture"])
                .arg(format!("-mcp={page}"))
                .arg(&path)
                .arg(name)
                .output()
                .unwrap();
            assert!(result.status.success(), "{result:?}");
            let bytes = std::fs::read(&path).unwrap();
            let result = preview(&path, encoding, &false.into()).unwrap();
            // 7-Zip emits both the legacy name and a valid Info-ZIP Unicode
            // Path extra. The original already displays correctly.
            assert_eq!(result.changed, 0, "{page} {result:?}");
            let original = ZipArchive::new(Cursor::new(&bytes)).unwrap();
            assert_eq!(original.file_names().next(), Some(name));
            // Model an older producer in a separate in-memory fixture: change
            // only the ID of the central directory's Unicode hint to an
            // unknown extra ID. All name and encrypted data bytes stay intact.
            let mut legacy = bytes.clone();
            let start = original.central_directory_start() as usize;
            let field = |offset| {
                u16::from_le_bytes([bytes[start + offset], bytes[start + offset + 1]]) as usize
            };
            let mut pos = start + 46 + field(28);
            let end = pos + field(30);
            while pos + 4 <= end && &legacy[pos..pos + 2] != b"\x75\x70" {
                pos += 4 + u16::from_le_bytes([legacy[pos + 2], legacy[pos + 3]]) as usize;
            }
            assert!(pos + 4 <= end);
            legacy[pos..pos + 2].copy_from_slice(&0xbeefu16.to_le_bytes());
            let source = tmp.path().join(format!("legacy-{page}.zip"));
            std::fs::write(&source, &legacy).unwrap();
            let archive = ZipArchive::new(Cursor::new(&legacy)).unwrap();
            let result = compare(&archive, encoding, &false.into()).unwrap();
            assert_eq!(result.changed, 1, "{page} {result:?}");
            assert_eq!(result.samples[0].candidate, name);
            let choice = result.choice.unwrap();
            let listing =
                crate::services::archive_browser::browse_zip(&source, &false.into(), Some(&choice))
                    .unwrap();
            assert_eq!(listing.entries[0].path, name);
            let options = crate::models::compression::DecompressOptions {
                selected_entries: vec![name.to_owned()],
                zip_name_choice: Some(choice),
                preserve_paths: true,
                ..Default::default()
            };
            let out = tmp.path().join(format!("out-{page}"));
            let service = crate::services::compression_service::CompressionService::for_testing();
            crate::services::native_extraction::zip::extract_with_optional_window(
                &service,
                None,
                "corrected",
                source.to_str().unwrap(),
                out.to_str().unwrap(),
                Some("preview-fixture"),
                &options,
            )
            .unwrap();
            assert_eq!(std::fs::read(out.join(name)).unwrap(), b"sample");
            assert_eq!(std::fs::read(source).unwrap(), legacy);
            assert_eq!(std::fs::read(&path).unwrap(), bytes);
        }
    }

    #[test]
    fn ambiguous_corrected_paths_cannot_be_applied() {
        let legacy = b"\xd7\xca\xc1\xcf.txt";
        for other in ["资料.TXT", "资料.txt/child", "资料.txt/"] {
            let archive = ZipArchive::new(Cursor::new(fixture(&[
                (legacy, 0, &[]),
                (other.as_bytes(), 0x800, &[]),
            ])))
            .unwrap();
            let report = compare(&archive, NameEncoding::Cp936, &false.into()).unwrap();
            assert!(report.conflicts > 0 && report.choice.is_none());
        }
        let duplicate =
            ZipArchive::new(Cursor::new(fixture(&[(legacy, 0, &[]), (legacy, 0, &[])]))).unwrap();
        let report = compare(&duplicate, NameEncoding::Cp936, &false.into()).unwrap();
        assert!(report.conflicts > 0 && report.choice.is_none());
    }

    #[test]
    fn applying_a_choice_requires_the_same_directory_and_encoding() {
        let bytes = fixture(&[(b"\xd7\xca\xc1\xcf.txt", 0, &[]), (b"readme.md", 0, &[])]);
        let mut a = ZipArchive::new(Cursor::new(bytes.clone())).unwrap();
        let choice = compare(&a, NameEncoding::Cp936, &false.into())
            .unwrap()
            .choice
            .unwrap();
        let mut wrong = choice.clone();
        wrong.encoding = NameEncoding::Cp932;
        assert!(apply(&mut a, Some(&wrong), || Ok(())).is_err());
        let other = fixture(&[(b"\xd7\xca\xc1\xcf.txt", 0, &[]), (b"readme.md", 1, &[])]);
        let mut changed = ZipArchive::new(Cursor::new(other)).unwrap();
        assert!(apply(&mut changed, Some(&choice), || Ok(())).is_err());
        let mut old = ZipArchive::new(Cursor::new(bytes)).unwrap();
        assert!(apply(&mut a, Some(&choice), || anyhow::bail!("cancelled")).is_err());
        assert_eq!(a.file_names().next(), old.file_names().next());
        apply(&mut a, Some(&choice), || Ok(())).unwrap();
        assert_eq!(a.index_for_name("资料.txt"), Some(0));
        assert_eq!(
            a.by_name("资料.txt").unwrap().name_raw(),
            b"\xd7\xca\xc1\xcf.txt"
        );
        assert_eq!(a.by_index_raw(1).unwrap().name(), "readme.md");
        assert_ne!(old.by_index_raw(0).unwrap().name(), "资料.txt");
    }

    #[test]
    fn do_not_replace_bad_bytes_or_suggest_ambiguous_paths() {
        let bytes = fixture(&[
            (b"\x81", 0, &[]),
            (b"../\xd7\xca", 0, &[]),
            (b"\xd7\xca/COM1.txt", 0, &[]),
            (b"\xd7\xca//a", 0, &[]),
            (b"\xd7\xca/file. ", 0, &[]),
        ]);
        let zip = ZipArchive::new(Cursor::new(bytes)).unwrap();
        let result = compare(&zip, NameEncoding::Cp936, &false.into()).unwrap();
        assert_eq!(
            (result.changed, result.undecodable, result.invalid_path),
            (0, 1, 4)
        );
        assert!(result.samples.is_empty());
    }

    #[test]
    fn sample_budget_does_not_truncate_counts_and_compare_can_stop() {
        let names: Vec<_> = (0..24).map(|n| format!("文件{n}")).collect();
        let entries: Vec<_> = names
            .iter()
            .map(|n| (n.as_bytes(), 0, &[] as &[u8]))
            .collect();
        let zip = ZipArchive::new(Cursor::new(fixture(&entries))).unwrap();
        let result = compare(&zip, NameEncoding::Utf8, &false.into()).unwrap();
        assert_eq!(result.changed, 24);
        assert_eq!(result.samples.len(), MAX_SAMPLES);
        assert!(compare(&zip, NameEncoding::Utf8, &true.into()).is_err());
    }
}
