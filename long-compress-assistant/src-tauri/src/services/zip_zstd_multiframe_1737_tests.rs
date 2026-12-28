//! Full members, not individual frames, through the existing rescue workflow.
use super::{
    archive_diagnostics::{diagnose_archive, repair_zip_to_new},
    zip_zstd_rescue_1736_tests::{clean, recovered},
};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{atomic::AtomicBool, Arc},
};

fn fixtures() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../tests/fixtures/archives/zip-zstd-multiframe-1737")
}
fn base() -> PathBuf {
    let p = Path::new(env!("CARGO_MANIFEST_DIR")).join("../test-results/zip-zstd-multiframe-1737");
    fs::create_dir_all(&p).unwrap();
    p
}
fn cases() -> Vec<Value> {
    let v: Value =
        serde_json::from_slice(&fs::read(fixtures().join("manifest.json")).unwrap()).unwrap();
    v["cases"].as_array().unwrap().clone()
}
fn work() -> PathBuf {
    let p = base().join(uuid::Uuid::new_v4().to_string());
    fs::create_dir(&p).unwrap();
    p
}
fn save(name: &str, v: Value) {
    fs::write(base().join(name), serde_json::to_vec_pretty(&v).unwrap()).unwrap();
}
fn lost(spec: &Value) -> Vec<u8> {
    let raw = fs::read(fixtures().join(spec["name"].as_str().unwrap())).unwrap();
    assert_eq!(format!("{:x}", Sha256::digest(&raw)), spec["sha256"]);
    let bytes = raw[..spec["central"].as_u64().unwrap() as usize].to_vec();
    assert_eq!(format!("{:x}", Sha256::digest(&bytes)), spec["lostSha256"]);
    bytes
}

const SKIPS: &[u8] = include_bytes!("../../../tests/fixtures/archives/zip-zstd-skips-1105/frames.bin");

fn with_skips(spec: &Value, mode: &str) -> (Vec<u8>, usize, usize) {
    let mut bytes = lost(spec);
    let blob = &spec["entries"][3];
    let start = blob["data"].as_u64().unwrap() as usize;
    let middle = blob["frames"][2]["data"].as_u64().unwrap() as usize;
    let desc = blob["descriptor"].as_u64().unwrap() as usize;
    let size = (desc - start + SKIPS.len()) as u64;
    let at = desc + if spec["signed"] == true { 8 } else { 4 };
    let width = if spec["zip64"] == true { 8 } else { 4 };
    bytes[at..at + width].copy_from_slice(&size.to_le_bytes()[..width]);
    let (head, tail) = match mode {
        "first" => (SKIPS.len(), 0),
        "between" => (0, 0),
        "last" => (0, SKIPS.len()),
        "mixed" => (8, 30),
        _ => unreachable!(),
    };
    let split = SKIPS.len() - tail;
    bytes.splice(desc..desc, SKIPS[split..].iter().copied());
    bytes.splice(middle..middle, SKIPS[head..split].iter().copied());
    bytes.splice(start..start, SKIPS[..head].iter().copied());
    (bytes, middle + head, desc + SKIPS.len())
}

#[tokio::test]
async fn zstd1105_confirm_whole_members_from_disk_and_last_numeric_part() {
    let controls: Vec<Value> = serde_json::from_str(include_str!(
        "../../../docs/evidence/zip-zstd-1105/controls.json"
    )).unwrap();
    let mut results = Vec::new();
    for spec in cases().iter().take(4) {
        for mode in ["first", "between", "last", "mixed"] {
            let (bytes, middle, desc) = with_skips(spec, mode);
            let name = format!("{mode}-{}", spec["name"].as_str().unwrap());
            let control = controls.iter().find(|c| c["name"] == name).unwrap();
            assert_eq!(control["lostSha256"], format!("{:x}", Sha256::digest(&bytes)));
            for split in [false, true] {
                if split && mode != "mixed" { continue; }
                let parent = work();
                let spans = if split {
                    vec![0, middle+2, middle+6, middle+15, desc-9, desc+2, bytes.len()]
                } else {
                    vec![0, bytes.len()]
                };
                let parts: Vec<_> = spans.windows(2).enumerate().map(|(i, span)| {
                    let p = if split { parent.join(format!("交付.zip.{:03}", i+1)) }
                        else { parent.join("交付.zip") };
                    fs::write(&p, &bytes[span[0]..span[1]]).unwrap();
                    p
                }).collect();
                let selected = parts.last().unwrap();
                if split {
                    let hold = parent.join("hold");
                    fs::rename(&parts[2], &hold).unwrap();
                    let out = parent.join("missing.zip");
                    assert!(repair_zip_to_new(selected, &out, &AtomicBool::new(false)).is_err());
                    assert!(!out.exists());
                    fs::rename(hold, &parts[2]).unwrap();
                    clean(&parent);
                }
                let report = diagnose_archive(selected, None, Arc::new(AtomicBool::new(false))).await.unwrap();
                assert_eq!(report.status, "directory_lost");
                assert_eq!(report.split_archive, split);
                assert!(report.can_repair && !report.integrity_tested && !report.total_uncompressed_size_known);
                let mut result = recovered(selected, &parent, spec["entries"].as_array().unwrap(), &parts);
                result["variant"] = json!(if split { format!("numeric-{name}") } else { name.clone() });
                result["diagnosis"] = json!(report);
                results.push(result);
            }
        }
    }
    assert_eq!(results.len(), 20);
    save("valid-1105.json", json!(results));
}

#[test]
fn zstd1105_stop_at_invalid_skips_even_with_embedded_signatures() {
    let mut results = Vec::new();
    for spec in cases().iter().take(4) {
        let entries = spec["entries"].as_array().unwrap();
        let (raw, middle, desc) = with_skips(spec, "mixed");
        for kind in ["short-header", "short-body", "wrong-length", "excess", "last-length",
                     "bad-later-frame", "bad-descriptor", "garbage"] {
            let mut bytes = raw.clone();
            match kind {
                "short-header" => bytes.truncate(middle + 6),
                "short-body" => bytes.truncate(middle + 20),
                "wrong-length" => bytes[middle+4] -= 1,
                "excess" => bytes[middle+4..middle+8].fill(255),
                "last-length" => bytes[desc-26] += 1,
                "bad-later-frame" => bytes[middle + SKIPS.len() - 38] ^= 1,
                "bad-descriptor" => bytes[desc+8] ^= 1,
                "garbage" => bytes[middle] = 0x60,
                _ => unreachable!(),
            }
            let parent = work();
            let source = parent.join("损坏.zip");
            fs::write(&source, bytes).unwrap();
            let mut result = recovered(&source, &parent, &entries[..3], &[source.clone()]);
            assert!(result["result"]["entryResults"].as_array().unwrap().iter()
                .any(|r| r["name"] == entries[3]["name"] && r["status"] == "unknown"));
            result["variant"] = json!(format!("{kind}-{}", spec["name"].as_str().unwrap()));
            results.push(result);
        }
    }
    assert_eq!(results.len(), 32);
    save("stops-1105.json", json!(results));
}

#[tokio::test]
async fn zstdmulti1737_full_members_zip64_unsigned_empty_frames_and_crc_magic() {
    let mut results = Vec::new();
    for spec in cases() {
        let full = fixtures().join(spec["name"].as_str().unwrap());
        let healthy = diagnose_archive(&full, None, Arc::new(AtomicBool::new(false)))
            .await
            .unwrap();
        assert_eq!(healthy.status, "healthy", "{healthy:?}");
        let parent = work();
        let source = parent.join("lost.zip");
        fs::write(&source, lost(&spec)).unwrap();
        let report = diagnose_archive(&source, None, Arc::new(AtomicBool::new(false)))
            .await
            .unwrap();
        assert_eq!(report.status, "directory_lost", "{report:?}");
        assert!(
            report.can_repair && !report.integrity_tested && !report.total_uncompressed_size_known
        );
        let entries = spec["entries"].as_array().unwrap();
        let mut result = recovered(&source, &parent, entries, &[source.clone()]);
        result["variant"] = spec["name"].clone();
        result["diagnosis"] = json!(report);
        results.push(result);
    }
    save("native.json", json!(results));
}

#[tokio::test]
async fn zstdmulti1737_actual_numeric_slices_split_frame_and_descriptor_headers() {
    let spec = cases()
        .into_iter()
        .find(|s| s["name"] == "multi64-signed.zip")
        .unwrap();
    let bytes = lost(&spec);
    let blob = &spec["entries"][3];
    let cut = blob["frames"][1]["data"].as_u64().unwrap() as usize + 2;
    let mut bounds = vec![
        0,
        bytes.len(),
        blob["descriptor"].as_u64().unwrap() as usize + 2,
    ];
    bounds.extend((cut..bytes.len()).step_by(65536));
    bounds.sort_unstable();
    bounds.dedup();
    let parent = work();
    let parts = bounds
        .windows(2)
        .enumerate()
        .map(|(i, span)| {
            let p = parent.join(format!("多帧资料.zip.{:03}", i + 1));
            fs::write(&p, &bytes[span[0]..span[1]]).unwrap();
            p
        })
        .collect::<Vec<_>>();
    assert!(parts.len() >= 4);
    let selected = parts.last().unwrap();
    let report = diagnose_archive(selected, None, Arc::new(AtomicBool::new(false)))
        .await
        .unwrap();
    assert_eq!(report.status, "directory_lost");
    assert!(report.can_repair && report.split_archive && !report.total_uncompressed_size_known);
    let mut result = recovered(
        selected,
        &parent,
        spec["entries"].as_array().unwrap(),
        &parts,
    );
    result["variant"] = json!("numeric-frame-and-descriptor-cuts");
    result["diagnosis"] = json!(report);
    let withheld = parent.join("withheld.bin");
    fs::rename(&parts[1], &withheld).unwrap();
    let absent = parent.join("must-not-exist.zip");
    assert!(repair_zip_to_new(&parts[0], &absent, &AtomicBool::new(false)).is_err());
    assert!(!absent.exists());
    fs::rename(withheld, &parts[1]).unwrap();
    clean(&parent);
    result["missingMiddleRejected"] = json!(true);
    save("numeric.json", json!([result]));
}

#[test]
fn zstdmulti1737_bad_later_frame_never_publishes_half_a_member_or_scans_a_gap() {
    let mut results = Vec::new();
    for wide in [false, true] {
        let spec = cases()
            .into_iter()
            .find(|s| s["name"] == format!("multi{}-signed.zip", if wide { 64 } else { 32 }))
            .unwrap();
        let raw = lost(&spec);
        let entries = spec["entries"].as_array().unwrap();
        let blob = &entries[3];
        let local = blob["local"].as_u64().unwrap() as usize;
        let last = blob["frames"][2]["data"].as_u64().unwrap() as usize;
        let desc = blob["descriptor"].as_u64().unwrap() as usize;
        for kind in [
            "last-header",
            "last-truncated",
            "last-content",
            "bad-crc",
            "compressed-size",
            "expanded-size",
            "descriptor-truncated",
            "gap-before-last",
            "missing-last",
            "dictionary-last",
            "skippable-between",
            "local-size",
            "only-last-descriptor",
        ] {
            let mut bytes = raw.clone();
            match kind {
                "last-header" => bytes[last + 4] |= 8,
                "last-truncated" => bytes.truncate(last + 7),
                "last-content" => bytes[last + 12] ^= 0x80,
                "bad-crc" => bytes[desc + 4] ^= 1,
                "compressed-size" => bytes[desc + 8] ^= 1,
                "expanded-size" => bytes[desc + if wide { 16 } else { 12 }] ^= 1,
                "descriptor-truncated" => bytes.truncate(desc + 5),
                "gap-before-last" => {
                    bytes.splice(last..last, b"junkPK\x03\x04".iter().copied());
                }
                "missing-last" => {
                    bytes.drain(last..desc);
                }
                "dictionary-last" => {
                    assert_eq!(bytes[last + 4] & 0x23, 0);
                    bytes[last + 4] |= 1;
                    bytes.insert(last + 6, 1);
                }
                "skippable-between" => {
                    let skip = [0x50, 0x2a, 0x4d, 0x18, 4, 0, 0, 0, b'P', b'K', 3, 4];
                    bytes.splice(last..last, skip);
                }
                "local-size" => {
                    if wide {
                        bytes[blob["data"].as_u64().unwrap() as usize - 16
                            ..blob["data"].as_u64().unwrap() as usize - 8]
                            .copy_from_slice(&1u64.to_le_bytes());
                    } else {
                        bytes[local + 22..local + 26].copy_from_slice(&1u32.to_le_bytes());
                    }
                }
                "only-last-descriptor" => {
                    let tail = &entries[5]; // Same real content as the last frame, encoded with BZip2 here.
                    bytes[desc + 4..desc + 8]
                        .copy_from_slice(&(tail["crc"].as_u64().unwrap() as u32).to_le_bytes());
                    if wide {
                        bytes[desc + 8..desc + 16]
                            .copy_from_slice(&((desc - last) as u64).to_le_bytes());
                        bytes[desc + 16..desc + 24]
                            .copy_from_slice(&tail["size"].as_u64().unwrap().to_le_bytes());
                    } else {
                        bytes[desc + 8..desc + 12]
                            .copy_from_slice(&((desc - last) as u32).to_le_bytes());
                        bytes[desc + 12..desc + 16].copy_from_slice(
                            &(tail["size"].as_u64().unwrap() as u32).to_le_bytes(),
                        );
                    }
                }
                _ => unreachable!(),
            }
            let parent = work();
            let source = parent.join("bad-later-frame.zip");
            fs::write(&source, bytes).unwrap();
            let mut result = recovered(&source, &parent, &entries[..3], &[source.clone()]);
            assert!(result["result"]["entryResults"]
                .as_array()
                .unwrap()
                .iter()
                .any(|r| r["name"] == blob["name"] && r["status"] == "unknown"));
            result["variant"] = json!(format!("{kind}-{}", if wide { 64 } else { 32 }));
            results.push(result);
        }
    }
    save("stops.json", json!(results));
}

#[tokio::test]
async fn zstdmulti1737_incomplete_first_member_is_not_repairable_then_fixed_source_retries() {
    let spec = cases()
        .into_iter()
        .find(|s| s["name"] == "multi32-signed.zip")
        .unwrap();
    let raw = lost(&spec);
    let note = &spec["entries"][1];
    let mut failures = Vec::new();
    for kind in ["bad-second-frame", "bad-whole-member-crc"] {
        let mut bytes = raw.clone();
        if kind == "bad-second-frame" {
            bytes[note["frames"][1]["data"].as_u64().unwrap() as usize] ^= 1;
        } else {
            bytes[note["descriptor"].as_u64().unwrap() as usize + 4] ^= 1;
        }
        let parent = work();
        let source = parent.join("first-member.zip");
        let output = parent.join("recovered.zip");
        fs::write(&source, &bytes).unwrap();
        let report = diagnose_archive(&source, None, Arc::new(AtomicBool::new(false)))
            .await
            .unwrap();
        assert_eq!(report.status, "directory_lost");
        assert_eq!(report.total_files, 0);
        assert!(!report.can_repair && !report.total_uncompressed_size_known);
        assert!(repair_zip_to_new(&source, &output, &AtomicBool::new(false)).is_err());
        assert!(!output.exists());
        assert_eq!(fs::read(&source).unwrap(), bytes);
        clean(&parent);
        failures.push(json!({"variant":kind,"noNewOutput":true,"originalUnchanged":true,"stagingCleaned":true}));
        if kind == "bad-second-frame" {
            fs::write(&source, &raw).unwrap();
            let mut result = recovered(
                &source,
                &parent,
                spec["entries"].as_array().unwrap(),
                &[source.clone()],
            );
            result["variant"] = json!("retry-after-whole-member-restored");
            save("retry.json", result);
        }
    }
    save("failures.json", json!(failures));
}
