//! Real method-95 streams across editing, comparison and reference materialization.
use super::{
    comparison_package as package, source_comparison as comparison,
    source_comparison_content as content, zip_edit as edit, zip_password::ZipPasswordEncoding,
};
use std::{
    fs::{self, File},
    io::{Read, Write},
    path::Path,
    sync::{atomic::AtomicBool, Arc},
};
use zip_aes::unstable::write::FileOptionsExt;
use zip_aes::{write::SimpleFileOptions, CompressionMethod, ZipArchive, ZipWriter};
const TEXT: &[u8] = b"actual xz content, not a changed method marker";
fn flag() -> Arc<AtomicBool> {
    Arc::new(AtomicBool::new(false))
}
fn observer() -> edit::Observer {
    Arc::new(|_| {})
}
fn fixture(path: &Path, encryption: edit::Encryption, password: &[u8]) {
    let mut z = ZipWriter::new(File::create(path).unwrap());
    z.set_comment("archive comment").unwrap();
    let options = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Xz)
        .compression_level(Some(1))
        .last_modified_time(zip_aes::DateTime::from_date_and_time(2020, 2, 3, 4, 5, 6).unwrap())
        .unix_permissions(0o100644)
        .into_full_options()
        .with_file_comment("entry comment");
    let options = match encryption {
        edit::Encryption::None => options,
        edit::Encryption::Aes256 => {
            options.with_aes_encryption_bytes(zip_aes::AesMode::Aes256, password)
        }
        edit::Encryption::Zipcrypto => options.with_deprecated_encryption(password).unwrap(),
        _ => unreachable!(),
    };
    z.start_file("nested/合同.txt", options.clone()).unwrap();
    z.write_all(TEXT).unwrap();
    z.start_file("unselected.txt", options.clone()).unwrap();
    z.write_all(b"not requested").unwrap();
    z.start_file(
        "empty.txt",
        options
            .compression_method(CompressionMethod::Stored)
            .compression_level(None),
    )
    .unwrap();
    z.add_directory(
        "empty/",
        SimpleFileOptions::default().compression_method(CompressionMethod::Stored),
    )
    .unwrap();
    z.finish().unwrap();
}
fn rename() -> Vec<edit::OriginalEdit> {
    vec![edit::OriginalEdit {
        source_path: "nested/合同.txt".into(),
        target_path: Some("delivery/合同.txt".into()),
    }]
}
fn bytes(
    path: &Path,
    name: &str,
    password: &str,
    encoding: Option<ZipPasswordEncoding>,
) -> Vec<u8> {
    let mut z = ZipArchive::new(File::open(path).unwrap()).unwrap();
    let index = z.index_for_name(name).unwrap();
    let mut out = Vec::new();
    super::zip_password::open_entry_with_encoding(&mut z, index, password, encoding)
        .unwrap()
        .read_to_end(&mut out)
        .unwrap();
    out
}
fn request(
    left: &Path,
    right: &Path,
    password: &str,
    encoding: Option<ZipPasswordEncoding>,
) -> content::Request {
    content::Request {
        left: comparison::read(left, flag(), |_| {}).unwrap().source,
        right: comparison::read(right, flag(), |_| {}).unwrap().source,
        paths: vec!["nested/合同.txt".into()],
        left_credentials: content::Credentials::default(),
        right_credentials: content::Credentials {
            password: password.into(),
            encoding,
        },
    }
}
fn folder(path: &Path) {
    fs::create_dir_all(path.join("nested")).unwrap();
    fs::write(path.join("nested/合同.txt"), TEXT).unwrap();
}
#[test]
fn xz1563_plain_edit_preserves_compressed_bytes_method_comments_and_time() {
    let t = tempfile::tempdir().unwrap();
    let source = t.path().join("source.zipx");
    fixture(&source, edit::Encryption::None, b"");
    let before = fs::read(&source).unwrap();
    let addition = t.path().join("new.txt");
    fs::write(&addition, b"added bytes").unwrap();
    let changes = edit::prepare(&[addition.to_string_lossy().into_owned()], "")
        .unwrap()
        .into_iter()
        .map(|input| edit::Change {
            input,
            action: "add".into(),
            replaces_path: None,
        })
        .collect::<Vec<_>>();
    let out = t.path().join("edited.zipx");
    edit::save_with_edits(
        &source,
        &edit::inspect(&source).unwrap().revision,
        &changes,
        &rename(),
        &out,
        "deflate",
        6,
        flag(),
        observer(),
    )
    .unwrap();
    assert_eq!(bytes(&out, "delivery/合同.txt", "", None), TEXT);
    assert_eq!(fs::read(&source).unwrap(), before);
    let mut old = ZipArchive::new(File::open(source).unwrap()).unwrap();
    let mut new = ZipArchive::new(File::open(out).unwrap()).unwrap();
    assert_eq!(new.comment(), old.comment());
    let old = old.by_name("nested/合同.txt").unwrap();
    let new_entry = new.by_name("delivery/合同.txt").unwrap();
    assert_eq!(new_entry.compression(), CompressionMethod::Xz);
    assert_eq!(new_entry.comment(), old.comment());
    assert_eq!(new_entry.last_modified(), old.last_modified());
    assert_eq!(new_entry.unix_mode(), old.unix_mode());
    drop(new_entry);
    drop(old);
    let mut a = Vec::new();
    old_raw(
        &mut ZipArchive::new(File::open(t.path().join("source.zipx")).unwrap()).unwrap(),
        "nested/合同.txt",
        &mut a,
    );
    let mut b = Vec::new();
    old_raw(&mut new, "delivery/合同.txt", &mut b);
    assert_eq!(a, b);
    assert_eq!(
        new.by_name("new.txt").unwrap().compression(),
        CompressionMethod::Deflated
    );
}
fn old_raw(z: &mut ZipArchive<File>, name: &str, bytes: &mut Vec<u8>) {
    let i = z.index_for_name(name).unwrap();
    z.by_index_raw(i).unwrap().read_to_end(bytes).unwrap();
}
#[test]
fn xz1563_encrypted_edit_keeps_method_and_rekeys_with_explicit_encoding() {
    for scheme in [edit::Encryption::Aes256, edit::Encryption::Zipcrypto] {
        let t = tempfile::tempdir().unwrap();
        let source = t.path().join("protected.zip");
        let secret = super::zip_password::encode("原包密码", ZipPasswordEncoding::Cp936).unwrap();
        fixture(&source, scheme, &secret);
        let before = fs::read(&source).unwrap();
        let catalog = edit::inspect(&source).unwrap();
        for (label, mode, password) in [
            ("keep", edit::OutputMode::Keep, "原包密码"),
            ("plain", edit::OutputMode::None, ""),
            ("rekey", edit::OutputMode::Aes256, "new-password"),
        ] {
            let out = t.path().join(format!("{label}.zip"));
            let credentials = edit::Credentials {
                source_password: "原包密码".into(),
                source_encoding: Some(ZipPasswordEncoding::Cp936),
                output_mode: mode,
                output_password: "new-password".into(),
                ..Default::default()
            };
            edit::save_encrypted(
                &source,
                &catalog.revision,
                &[],
                &rename(),
                &out,
                "store",
                0,
                &credentials,
                flag(),
                observer(),
            )
            .unwrap();
            assert_eq!(
                bytes(
                    &out,
                    "delivery/合同.txt",
                    password,
                    Some(ZipPasswordEncoding::Utf8)
                ),
                TEXT
            );
            assert!(bytes(&out, "empty.txt", password, Some(ZipPasswordEncoding::Utf8)).is_empty());
            let mut z = ZipArchive::new(File::open(&out).unwrap()).unwrap();
            assert_eq!(
                z.by_index_raw(z.index_for_name("delivery/合同.txt").unwrap())
                    .unwrap()
                    .compression(),
                CompressionMethod::Xz
            );
            assert_eq!(
                edit::inspect(&out).unwrap().encrypted,
                mode != edit::OutputMode::None
            );
        }
        assert_eq!(fs::read(source).unwrap(), before);
    }
}
#[test]
fn xz1563_password_failure_preserves_original_edits_and_existing_output() {
    let t = tempfile::tempdir().unwrap();
    let source = t.path().join("protected.zip");
    fixture(&source, edit::Encryption::Aes256, b"secret");
    let before = fs::read(&source).unwrap();
    let catalog = edit::inspect(&source).unwrap();
    let out = t.path().join("output.zip");
    for password in ["", "wrong"] {
        assert!(edit::save_encrypted(
            &source,
            &catalog.revision,
            &[],
            &rename(),
            &out,
            "deflate",
            6,
            &edit::Credentials {
                source_password: password.into(),
                ..Default::default()
            },
            flag(),
            observer()
        )
        .is_err());
        assert!(!out.exists());
    }
    fs::write(&out, b"existing").unwrap();
    assert!(edit::save_encrypted(
        &source,
        &catalog.revision,
        &[],
        &rename(),
        &out,
        "deflate",
        6,
        &edit::Credentials {
            source_password: "secret".into(),
            ..Default::default()
        },
        flag(),
        observer()
    )
    .is_err());
    assert_eq!(fs::read(out).unwrap(), b"existing");
    assert_eq!(fs::read(source).unwrap(), before);
}
#[test]
fn xz1563_folder_and_zip_content_comparison_reads_real_plain_and_password_bytes() {
    for scheme in [
        edit::Encryption::None,
        edit::Encryption::Aes256,
        edit::Encryption::Zipcrypto,
    ] {
        let t = tempfile::tempdir().unwrap();
        let left = t.path().join("folder");
        folder(&left);
        let right = t.path().join("source.zipx");
        let secret = super::zip_password::encode("原包密码", ZipPasswordEncoding::Cp936).unwrap();
        fixture(&right, scheme, &secret);
        let req = request(&left, &right, "原包密码", Some(ZipPasswordEncoding::Cp936));
        let result = content::run(&req, flag(), |_| {}, |_| {}).unwrap();
        assert!(matches!(
            result.entries[0].kind.as_str(),
            "same" | "metadata"
        ));
        if scheme != edit::Encryption::None {
            let mut bad = req;
            bad.right_credentials.password = "wrong".into();
            assert_eq!(
                content::run(&bad, flag(), |_| {}, |_| {}).unwrap().entries[0].kind,
                "unreadable"
            );
        }
    }
}
#[test]
fn xz1563_numeric_password_material_uses_exact_range_and_detects_missing_or_changed_members() {
    let t = tempfile::tempdir().unwrap();
    let source = t.path().join("source.zipx");
    fixture(&source, edit::Encryption::Aes256, b"secret");
    let raw = fs::read(&source).unwrap();
    fs::remove_file(&source).unwrap();
    let mut parts = Vec::new();
    for (i, chunk) in raw.chunks(80).enumerate() {
        let p = t.path().join(format!("source.zipx.{:03}", i + 1));
        fs::write(&p, chunk).unwrap();
        parts.push(p);
    }
    let source = comparison::read(&parts[1], flag(), |_| {}).unwrap().source;
    let prepared = package::prepare(
        &[package::Part {
            source: source.clone(),
            paths: Some(vec!["nested/合同.txt".into()]),
            encoding: None,
        }],
        &t.path().join("seeds"),
        flag(),
    )
    .unwrap();
    let changes = prepared
        .inputs
        .iter()
        .cloned()
        .map(|input| edit::Change {
            input,
            action: "add".into(),
            replaces_path: None,
        })
        .collect::<Vec<_>>();
    let seed = Path::new(&prepared.source_path);
    let revision = edit::inspect(seed).unwrap().revision;
    let out = t.path().join("new.zip");
    package::save(
        seed,
        &revision,
        &changes,
        &[],
        &out,
        "deflate",
        6,
        &edit::Credentials::default(),
        &[package::Credential {
            path: source.path.clone(),
            password: "secret".into(),
            encoding: None,
        }],
        flag(),
        observer(),
    )
    .unwrap();
    assert_eq!(bytes(&out, "nested/合同.txt", "", None), TEXT);
    let mut z = ZipArchive::new(File::open(out).unwrap()).unwrap();
    assert!(z.by_name("unselected.txt").is_err());
    assert!(edit::inspect(&parts[1]).is_err());
    let old = fs::read(&parts[1]).unwrap();
    fs::write(&parts[1], b"changed member").unwrap();
    assert!(!package::check_inputs(&prepared.inputs)
        .values()
        .next()
        .unwrap()
        .is_ok());
    fs::write(&parts[1], old).unwrap();
    fs::remove_file(&parts[1]).unwrap();
    assert!(comparison::read(&parts[0], flag(), |_| {}).is_err());
}
fn damage(path: &Path, kind: &str) {
    let mut raw = fs::read(path).unwrap();
    let central = raw.windows(4).position(|p| p == b"PK\x01\x02").unwrap();
    match kind {
        "size" => {
            let n = u32::from_le_bytes(raw[central + 24..central + 28].try_into().unwrap());
            raw[central + 24..central + 28].copy_from_slice(&(n + 1).to_le_bytes());
        }
        "crc" => {
            raw[central + 16] ^= 1;
        }
        "truncated-stream" => {
            raw[central + 20..central + 24].copy_from_slice(&8u32.to_le_bytes());
        }
        _ => unreachable!(),
    };
    fs::write(path, raw).unwrap();
}
#[test]
fn xz1563_bad_crc_size_and_truncated_stream_never_publish_or_become_content_evidence() {
    for kind in ["crc", "size", "truncated-stream"] {
        let t = tempfile::tempdir().unwrap();
        let left = t.path().join("folder");
        folder(&left);
        let source = t.path().join("bad.zip");
        fixture(&source, edit::Encryption::None, b"");
        damage(&source, kind);
        let before = fs::read(&source).unwrap();
        let out = t.path().join("new.zip");
        assert!(
            edit::save_with_edits(
                &source,
                &edit::inspect(&source).unwrap().revision,
                &[],
                &rename(),
                &out,
                "deflate",
                6,
                flag(),
                observer()
            )
            .is_err(),
            "{kind}"
        );
        assert!(!out.exists());
        let mut req = request(&left, &source, "", None);
        // Match recorded sizes to actually read both sides even for the forged central size.
        if kind == "size" {
            fs::write(left.join("nested/合同.txt"), [TEXT, b"x"].concat()).unwrap();
            req = request(&left, &source, "", None);
        }
        assert_eq!(
            content::run(&req, flag(), |_| {}, |_| {}).unwrap().entries[0].kind,
            "unreadable",
            "{kind}"
        );
        assert_eq!(fs::read(source).unwrap(), before);
    }
}

fn stream(data: &[u8]) -> Vec<u8> {
    // Independent Python/liblzma encoder; do not add product codec features for fixtures.
    let mut child = crate::utils::process::command("python")
        .args([
            "-c",
            "import lzma,sys;sys.stdout.buffer.write(lzma.compress(sys.stdin.buffer.read()))",
        ])
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .spawn()
        .unwrap();
    child.stdin.take().unwrap().write_all(data).unwrap();
    let result = child.wait_with_output().unwrap();
    assert!(result.status.success());
    result.stdout
}

fn framed(path: &Path, data: &[u8], payload: &[u8]) {
    let mut writer = ZipWriter::new(File::create(path).unwrap());
    writer
        .start_file(
            "nested/合同.txt",
            SimpleFileOptions::default().compression_method(CompressionMethod::Stored),
        )
        .unwrap();
    writer.write_all(data).unwrap();
    writer.finish().unwrap();
    let mut raw = fs::read(path).unwrap();
    let start = 30
        + u16::from_le_bytes(raw[26..28].try_into().unwrap()) as usize
        + u16::from_le_bytes(raw[28..30].try_into().unwrap()) as usize;
    raw.splice(start..start + data.len(), payload.iter().copied());
    let central = start + payload.len();
    let end = raw.len() - 22;
    raw[end + 16..end + 20].copy_from_slice(&(central as u32).to_le_bytes());
    for (at, method, size, version) in [(0, 8, 18, 4), (central, 10, 20, 6)] {
        raw[at + method..at + method + 2].copy_from_slice(&95u16.to_le_bytes());
        raw[at + size..at + size + 4].copy_from_slice(&(payload.len() as u32).to_le_bytes());
        raw[at + version..at + version + 2].copy_from_slice(&63u16.to_le_bytes());
    }
    fs::write(path, raw).unwrap();
}
#[test]
fn xz1563_actual_stream_and_empty_xz_survive_raw_copy_or_password_save() {
    for (data, padding) in [(TEXT, 0), (&[][..], 0)] {
        let t = tempfile::tempdir().unwrap();
        let source = t.path().join("source.zipx");
        let mut payload = stream(data);
        payload.extend(vec![0; padding]);
        framed(&source, data, &payload);
        assert_eq!(bytes(&source, "nested/合同.txt", "", None), data);
        let out = t.path().join("edited.zipx");
        edit::save_with_edits(
            &source,
            &edit::inspect(&source).unwrap().revision,
            &[],
            &rename(),
            &out,
            "deflate",
            6,
            flag(),
            observer(),
        )
        .unwrap();
        let mut z = ZipArchive::new(File::open(&out).unwrap()).unwrap();
        let mut kept = Vec::new();
        old_raw(&mut z, "delivery/合同.txt", &mut kept);
        if data.is_empty() {
            assert!(kept.is_empty());
            assert_eq!(
                z.by_name("delivery/合同.txt").unwrap().compression(),
                CompressionMethod::Stored
            );
        } else {
            assert_eq!(kept, payload);
        }
        let decoded = crate::utils::process::command(
            Path::new(env!("CARGO_MANIFEST_DIR")).join("resources/archive-engine/7z.exe"),
        )
        .args(["x", "-so"])
        .arg(&out)
        .arg("delivery/合同.txt")
        .output()
        .unwrap();
        assert!(
            decoded.status.success(),
            "{}",
            String::from_utf8_lossy(&decoded.stderr)
        );
        assert_eq!(decoded.stdout, data);
        if data.is_empty() {
            let encrypted = t.path().join("encrypted-empty.zipx");
            edit::save_encrypted(
                &source,
                &edit::inspect(&source).unwrap().revision,
                &[],
                &rename(),
                &encrypted,
                "deflate",
                6,
                &edit::Credentials {
                    output_mode: edit::OutputMode::Aes256,
                    output_password: "secret".into(),
                    ..Default::default()
                },
                flag(),
                observer(),
            )
            .unwrap();
            let mut zip = ZipArchive::new(File::open(&encrypted).unwrap()).unwrap();
            let e = zip.by_index_raw(0).unwrap();
            assert!(e.encrypted());
            assert_eq!(e.compression(), CompressionMethod::Stored);
            assert!(bytes(&encrypted, "delivery/合同.txt", "secret", None).is_empty());
        }
    }
}
#[test]
fn xz1563_truncated_footer_header_crc_extra_stream_bad_padding_and_forged_size_rejected() {
    for kind in [
        "footer",
        "header-crc",
        "truncated",
        "trailing",
        "padding",
        "aligned-padding-with-junk",
        "next-stream",
        "matching-prefix",
    ] {
        let t = tempfile::tempdir().unwrap();
        let source = t.path().join("bad.zipx");
        let mut payload = stream(TEXT);
        match kind {
            "footer" => {
                let i = payload.len() - 1;
                payload[i] ^= 1;
            }
            "header-crc" => payload[8] ^= 1,
            "truncated" => {
                payload.pop();
            }
            "trailing" => payload.extend(b"extra"),
            "padding" => payload.push(0),
            "aligned-padding-with-junk" => payload.extend([0, 0, 0, 0, 1, 0, 0, 0]),
            "next-stream" => payload.extend(stream(TEXT)),
            _ => {}
        }
        framed(&source, TEXT, &payload);
        if kind == "matching-prefix" {
            let mut raw = fs::read(&source).unwrap();
            let central = raw.windows(4).position(|s| s == b"PK\x01\x02").unwrap();
            for (at, size, crc) in [(0, 22, 14), (central, 24, 16)] {
                raw[at + size..at + size + 4].copy_from_slice(&1u32.to_le_bytes());
                raw[at + crc..at + crc + 4]
                    .copy_from_slice(&crc32fast::hash(&TEXT[..1]).to_le_bytes());
            }
            fs::write(&source, raw).unwrap();
        }
        let before = fs::read(&source).unwrap();
        let mut z = ZipArchive::new(File::open(&source).unwrap()).unwrap();
        assert!(
            z.by_name("nested/合同.txt")
                .unwrap()
                .read_to_end(&mut Vec::new())
                .is_err(),
            "{kind}"
        );
        let out = t.path().join("not-published.zipx");
        assert!(
            edit::save_with_edits(
                &source,
                &edit::inspect(&source).unwrap().revision,
                &[],
                &rename(),
                &out,
                "deflate",
                6,
                flag(),
                observer()
            )
            .is_err(),
            "{kind}"
        );
        assert!(!out.exists());
        assert_eq!(fs::read(source).unwrap(), before);
    }
}
#[test]
fn xz1563_stream_empty_read_and_zip_output_alias_are_consistent() {
    let t = tempfile::tempdir().unwrap();
    let source = t.path().join("source.zip");
    framed(&source, TEXT, &stream(TEXT));
    let mut cursor = std::io::Cursor::new(fs::read(&source).unwrap());
    let mut e = zip_aes::read::read_zipfile_from_stream(&mut cursor)
        .unwrap()
        .unwrap();
    assert_eq!(e.read(&mut []).unwrap(), 0);
    let mut decoded = Vec::new();
    e.read_to_end(&mut decoded).unwrap();
    assert_eq!(decoded, TEXT);
    let out = t.path().join("alias.zip");
    edit::save_with_edits(
        &source,
        &edit::inspect(&source).unwrap().revision,
        &[],
        &rename(),
        &out,
        "store",
        0,
        flag(),
        observer(),
    )
    .unwrap();
    assert_eq!(bytes(&out, "delivery/合同.txt", "", None), TEXT);
}

#[tokio::test]
async fn xz1104_full_read_preview_validate_and_copy_all_streams() {
    use super::{archive_browser::browse_archive, archive_diagnostics::diagnose_archive,
        archive_preview::preview_archive_text};
    let temp = tempfile::tempdir().unwrap();
    let first = stream(&TEXT[..17]);
    let second = stream(&TEXT[17..]);
    let empty = stream(&[]);
    for (index, payload) in [
        [stream(TEXT), vec![0; 4]].concat(),
        [first.clone(), second.clone()].concat(),
        [empty.clone(), first.clone(), vec![0; 8], empty.clone(), second.clone(), vec![0; 4]].concat(),
        [first, vec![0; 8192], second, empty].concat(),
    ].into_iter().enumerate() {
        let path = temp.path().join(format!("资料-{index}.zipx"));
        framed(&path, TEXT, &payload);
        let original = fs::read(&path).unwrap();
        assert_eq!(browse_archive(&path, None).await.unwrap().total_files, 1);
        assert_eq!(bytes(&path, "nested/合同.txt", "", None), TEXT);
        let report = diagnose_archive(&path, None, flag()).await.unwrap();
        assert!(report.integrity_tested && report.status == "healthy", "{report:?}");
        let preview = preview_archive_text(&path, "nested/合同.txt", None).await.unwrap();
        assert_eq!(preview.content.as_bytes(), TEXT);
        let out = temp.path().join(format!("改名-{index}.zipx"));
        edit::save_with_edits(&path, &edit::inspect(&path).unwrap().revision, &[], &rename(),
            &out, "deflate", 6, flag(), observer()).unwrap();
        assert_eq!(bytes(&out, "delivery/合同.txt", "", None), TEXT);
        let mut archived = ZipArchive::new(File::open(out).unwrap()).unwrap();
        let mut kept = Vec::new();
        archived.by_index_raw(0).unwrap().read_to_end(&mut kept).unwrap();
        assert_eq!(kept, payload);
        assert_eq!(fs::read(path).unwrap(), original);
    }
}

#[test]
fn xz1104_no_short_success_for_damaged_later_stream_or_trailing_data() {
    let dir = tempfile::tempdir().unwrap();
    let source = dir.path().join("资料.zipx");
    let first = stream(&TEXT[..17]);
    let second = stream(&TEXT[17..]);
    for variant in ["block", "index", "footer", "truncated", "misaligned", "nonzero", "junk", "short", "crc"] {
        let mut tail = second.clone();
        let len = tail.len();
        match variant {
            "block" => tail[26] ^= 1,
            "index" => tail[len - 16] ^= 1,
            "footer" => tail[len - 1] ^= 1,
            "truncated" => tail.truncate(len - 3),
            "misaligned" => { tail.splice(..0, [0; 3]); },
            "nonzero" => tail.extend([0, 0, 1, 0]),
            "junk" => tail.extend(b"PK\x03\x04"),
            "short" => tail.clear(),
            "crc" => (),
            _ => unreachable!(),
        }
        let data = if variant == "crc" { vec![1; TEXT.len()] } else { TEXT.to_vec() };
        framed(&source, &data, &[first.clone(), tail].concat());
        let mut z = ZipArchive::new(File::open(&source).unwrap()).unwrap();
        let mut entry = z.by_index(0).unwrap();
        assert!(entry.read_to_end(&mut Vec::new()).is_err(), "{variant}");
    }
}
