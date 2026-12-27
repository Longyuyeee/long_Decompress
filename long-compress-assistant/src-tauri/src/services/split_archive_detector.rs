use anyhow::{anyhow, Result};
use once_cell::sync::Lazy;
use regex::Regex;
use std::fs;
use std::path::{Path, PathBuf};

// The workflow watcher and archive library classify every file in a directory.
// Share only fixed patterns. Matchers containing user filenames stay local.
static ZIPX_DISK: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)\.zx\d{2,5}$").unwrap());
static ZIP_DISK: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)\.z\d{2,5}$").unwrap());
static FORUM_ZIP: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^(?:.*\.)?haozip(\d{2,5})\.zip$").unwrap());
static FORUM_SEVEN_ZIP: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^(?:.*\.)?haozip\d{2,5}\.7z$").unwrap());
static RAR_DISK: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)(?:\.rar|\.r\d{2,3}|\.part\d+\.rar)$").unwrap());
static SEVEN_ZIP_DISK: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)\.7z\.\d{3,}$").unwrap());
static NUMERIC_DISK: Lazy<Regex> = Lazy::new(|| Regex::new(r"\.\d{3,}$").unwrap());
static PART_DISK: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)\.part\d+$").unwrap());

#[derive(Debug, Clone)]
pub struct SplitArchiveDetector;

#[derive(Debug, Clone, PartialEq)]
pub enum SplitFormat {
    ZpaqNativeSplit,
    WimSplit,
    AlzSplit,
    EggSplit,
    ZipSplit,
    RarSplit,
    SevenZipSplit,
    GenericNumeric,
    GenericPart,
}

#[derive(Debug, Clone)]
pub struct SplitArchiveInfo {
    pub format: SplitFormat,
    pub base_name: String,
    pub parts: Vec<PathBuf>,
    pub first_part: PathBuf,
    pub total_parts: usize,
    pub total_size: u64,
    pub is_complete: bool,
    pub missing_parts: Vec<PathBuf>,
}

impl SplitArchiveInfo {
    pub(crate) fn unconfirmed_seven_zip_tail(&self) -> bool {
        !self.is_complete && self.missing_parts.is_empty()
            && matches!(self.format, SplitFormat::SevenZipSplit | SplitFormat::GenericNumeric)
    }

    /// All members belong in one source directory. Display the exact missing
    /// names without Rust's debug-list syntax or escaped absolute paths.
    pub(crate) fn missing_part_names(&self) -> String {
        if self.unconfirmed_seven_zip_tail() {
            return "7Z 归档声明长度大于现有卷组，可能缺少尾卷或文件被截断，请补齐分卷或重新下载".into();
        }
        self.missing_parts.iter().map(|part| part.file_name().unwrap_or(part.as_os_str())
            .to_string_lossy()).collect::<Vec<_>>().join("、")
    }
}

impl SplitArchiveDetector {
    /// Every native consumer uses the same complete group, including SFX.
    pub(crate) fn complete_source(path: &Path) -> Result<PathBuf> {
        if let Some(group) = Self::detect_split_archive(path)? {
            anyhow::ensure!(group.is_complete, "[archive-inspection:incomplete] 缺少分卷：{}{}", group.missing_part_names(),
                if group.format == SplitFormat::RarSplit && group.missing_parts.contains(&group.first_part) { "。RAR 首卷也可能是同名 .exe 自解压卷，请补回原文件，不要改名其他分卷" } else { "" });
            Ok(group.first_part)
        } else { Ok(path.to_path_buf()) }
    }
    fn file_name(path: &Path) -> Result<&str> {
        path.file_name()
            .and_then(|name| name.to_str())
            .ok_or_else(|| anyhow!("无效或无法转换为 Unicode 的文件名: {}", path.display()))
    }

    pub fn is_split_archive(path: &Path) -> bool {
        let Some(name) = path.file_name().and_then(|name| name.to_str()) else {
            return false;
        };
        (path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("swm"))
            || Self::is_zip_split(name)
            || Self::is_rar_split(name)
            || Self::is_7z_split(name)
            || Self::is_haozip_seven_zip(path)
            || Self::is_generic_numeric_split(name)
            || Self::is_generic_part_split(name)) && path.is_file()
    }

    pub fn detect_split_archive(path: &Path) -> Result<Option<SplitArchiveInfo>> {
        Self::locate_group(path, true)
    }

    /// Locate the requested disk before validating payloads, so an absent
    /// first disk can be reported even if the selected later disk is damaged.
    /// Callers must still inspect the resolved source before reading it.
    pub(super) fn locate_extraction_group(path: &Path) -> Result<Option<SplitArchiveInfo>> {
        Self::locate_group(path, false)
    }

    fn locate_group(path: &Path, inspect_rar_members: bool) -> Result<Option<SplitArchiveInfo>> {
        if let Some(group) = super::zpaq_multipart::inspect(path)? { return Ok(Some(group)); }
        if path.is_file() { if let Some(group) = super::sfx_volumes::inspect(path)? { return Ok(Some(group)); } }
        if let Some(group) = super::swm_volumes::inspect(path)? { return Ok(Some(group)); }
        if let Some(group) = super::egg_volumes::inspect(path)? {
            return Ok((group.parts.len() > 1 || !group.missing.is_empty()).then(|| SplitArchiveInfo {
                format: SplitFormat::EggSplit, base_name: group.stem, parts: group.parts,
                first_part: group.first, total_parts: group.total, total_size: group.bytes,
                is_complete: group.missing.is_empty(), missing_parts: group.missing,
            }));
        }
        if let Some(group) = super::alz_volumes::inspect(path)? {
            return Ok((group.parts.len() > 1 || !group.missing.is_empty()).then(|| SplitArchiveInfo {
                format: SplitFormat::AlzSplit, base_name: group.stem, parts: group.parts,
                first_part: group.first, total_parts: group.total, total_size: group.bytes,
                is_complete: group.missing.is_empty(), missing_parts: group.missing,
            }));
        }
        if !Self::is_split_archive(path) {
            return Ok(None);
        }
        let name = Self::file_name(path)?;
        let parent = path.parent().ok_or_else(|| anyhow!("无法获取父目录"))?;
        if Self::is_haozip_seven_zip(path) {
            Self::detect_haozip_seven_zip(path, parent)
        } else if Self::is_haozip_split(name) {
            Self::detect_haozip_split(path, parent)
        } else if Self::is_zip_split(name) {
            Self::detect_zip_split(path, parent)
        } else if Self::is_rar_split(name) {
            Self::detect_rar_split(path, parent, inspect_rar_members)
        } else if Self::is_7z_split(name) {
            Self::detect_7z_split(path, parent)
        } else if Self::is_generic_numeric_split(name) {
            Self::detect_generic_numeric_split(path, parent)
        } else {
            Self::detect_generic_part_split(path, parent)
        }
    }

    fn collect_indexed(parent: &Path, matcher: &Regex) -> Result<Vec<(usize, PathBuf)>> {
        let mut found = Vec::new();
        for entry in fs::read_dir(parent)? {
            let entry = entry?;
            if !entry.file_type()?.is_file() {
                continue;
            }
            let name = entry.file_name();
            let Some(name) = name.to_str() else { continue };
            let Some(captures) = matcher.captures(name) else {
                continue;
            };
            let index = captures[1].parse::<usize>().map_err(|_| anyhow!(
                "[archive-inspection:incomplete] 分卷编号超出范围，请核对文件名：{name}"))?;
            found.push((index, entry.path()));
        }
        found.sort_by_key(|(index, _)| *index);
        Ok(found)
    }

    fn number_width(indexed: &[(usize, PathBuf)], matcher: &Regex, fallback: usize) -> usize {
        indexed.iter().filter_map(|(_, path)| {
            let name = path.file_name()?.to_str()?;
            Some(matcher.captures(name)?.get(1)?.as_str().len())
        }).min().unwrap_or(fallback)
    }

    fn actual_case_insensitive(parent: &Path, expected_name: &str) -> Result<Option<PathBuf>> {
        for entry in fs::read_dir(parent)? {
            let entry = entry?;
            if entry
                .file_name()
                .to_string_lossy()
                .eq_ignore_ascii_case(expected_name) && entry.file_type()?.is_file()
            {
                return Ok(Some(entry.path()));
            }
        }
        Ok(None)
    }

    fn finalize(
        format: SplitFormat,
        base_name: String,
        parts: Vec<PathBuf>,
        first_part: PathBuf,
        total_parts: usize,
        missing_parts: Vec<PathBuf>,
    ) -> SplitArchiveInfo {
        let total_size = parts
            .iter()
            .filter_map(|part| fs::metadata(part).ok())
            .map(|metadata| metadata.len())
            .sum();
        SplitArchiveInfo {
            format,
            base_name,
            parts,
            first_part,
            total_parts,
            total_size,
            is_complete: missing_parts.is_empty(),
            missing_parts,
        }
    }

    /// Keep standard ZIP and ZIPX families separate, even with the same stem.
    pub(crate) fn zip_disk_family(name: &str) -> Option<(&'static str, &'static str)> {
        let lower = name.to_ascii_lowercase();
        if lower.ends_with(".zipx") || ZIPX_DISK.is_match(name) {
            Some(("zipx", "zx"))
        } else if lower.ends_with(".zip") || ZIP_DISK.is_match(name) {
            Some(("zip", "z"))
        } else { None }
    }

    fn is_zip_split(name: &str) -> bool { Self::zip_disk_family(name).is_some() }

    // HaoZip's forum ZIPs are native ZIP disks, not independent ZIP files or
    // numeric byte slices. Their terminal EOCD declares the actual disk count.
    fn is_haozip_split(name: &str) -> bool {
        FORUM_ZIP.is_match(name)
    }

    pub(crate) fn forum_zip_disk(path: &Path) -> Option<usize> {
        let captures = FORUM_ZIP.captures(path.file_name()?.to_str()?)?;
        captures[1].parse::<usize>().ok()?.checked_sub(1)
    }

    pub(crate) fn is_haozip_seven_zip(path: &Path) -> bool {
        path.file_name().and_then(|name| name.to_str()).is_some_and(|name|
            FORUM_SEVEN_ZIP.is_match(name))
    }

    fn detect_haozip_seven_zip(path: &Path, parent: &Path) -> Result<Option<SplitArchiveInfo>> {
        // Verified against both genuine HaoZip GUI password fixtures: unlike
        // forum ZIP disks, these are successive slices of one 7Z byte stream.
        let captures = Regex::new(r"(?i)^(.*?)(haozip)(\d{2,5})(\.7z)$").unwrap()
            .captures(Self::file_name(path)?).unwrap();
        let prefix = captures[1].to_string();
        let marker = captures[2].to_string();
        let extension = captures[4].to_string();
        let matcher = Regex::new(&format!(r"(?i)^{}haozip(\d{{2,5}})\.7z$", regex::escape(&prefix)))?;
        let indexed = Self::collect_indexed(parent, &matcher)?;
        anyhow::ensure!(indexed.iter().all(|(index, _)| *index > 0)
            && indexed.windows(2).all(|pair| pair[0].0 != pair[1].0),
            "[archive-inspection:incomplete] 好压 7Z 论坛分卷编号为 0 或重复，请检查同目录文件");
        let width = Self::number_width(&indexed, &matcher, captures[3].len());
        let base = prefix.trim_end_matches('.');
        Self::indexed_info(SplitFormat::SevenZipSplit,
            if base.is_empty() { "archive".into() } else { base.into() }, parent,
            indexed, 1, |_, index| format!("{prefix}{marker}{index:0width$}{extension}"))
    }

    fn detect_haozip_split(path: &Path, parent: &Path) -> Result<Option<SplitArchiveInfo>> {
        use std::io::{Read, Seek, SeekFrom};
        let name = Self::file_name(path)?;
        let captures = Regex::new(r"(?i)^(.*?)(haozip)(\d{2,5})\.zip$").unwrap()
            .captures(name).ok_or_else(|| anyhow!("无效的好压论坛分卷名称"))?;
        let prefix = captures[1].to_string();
        let marker = captures[2].to_string();
        let base = prefix.trim_end_matches('.').to_string();
        let matcher = Regex::new(&format!(r"(?i)^{}haozip(\d{{2,5}})\.zip$", regex::escape(&prefix)))?;
        let indexed = Self::collect_indexed(parent, &matcher)?;
        let width = Self::number_width(&indexed, &matcher, 2);
        anyhow::ensure!(indexed.iter().all(|(index, _)| *index > 0)
            && indexed.windows(2).all(|pair| pair[0].0 != pair[1].0),
            "[archive-inspection:incomplete] 好压论坛分卷编号为 0 或重复，请检查同目录文件");
        let (highest, last) = indexed.last().ok_or_else(|| anyhow!("没有找到好压论坛分卷"))?;
        let mut file = fs::File::open(last)?;
        let size = file.metadata()?.len();
        let tail_size = size.min(65_557) as usize;
        file.seek(SeekFrom::End(-(tail_size as i64)))?;
        let mut tail = vec![0; tail_size];
        file.read_exact(&mut tail)?;
        let end = (0..tail.len().saturating_sub(21)).rev().find(|&index|
            &tail[index..index + 4] == b"PK\x05\x06"
                && index + 22 + u16::from_le_bytes(tail[index + 20..index + 22].try_into().unwrap()) as usize == tail.len());
        let missing_name = |index| parent.join(format!("{prefix}{marker}{index:0width$}.zip"));
        let mut total = *highest;
        if let Some(end) = end {
            let last_disk = u16::from_le_bytes(tail[end + 4..end + 6].try_into().unwrap()) as usize;
            total = if end >= 20 && &tail[end - 20..end - 16] == b"PK\x06\x07" {
                u32::from_le_bytes(tail[end - 4..end].try_into().unwrap()) as usize
            } else { last_disk + 1 };
            anyhow::ensure!(total >= *highest && total <= 65_536,
                "[archive-inspection:damaged] 好压论坛分卷终卷编号与 ZIP 目录不符，请检查是否混入其他卷组");
        }
        let missing = (1..=total).filter(|index| !indexed.iter().any(|(found, _)| found == index))
            .map(missing_name).collect::<Vec<_>>();
        // A continuous list of names is not proof that the terminal disk exists.
        // Report known gaps first; never invent a terminal filename/count.
        anyhow::ensure!(end.is_some() || !missing.is_empty(),
            "[archive-inspection:incomplete] 好压论坛分卷未找到可读的终卷目录，可能缺少后续卷或终卷已损坏；总卷数无法确认，请补齐原始分卷后重试");
        let first = indexed.iter().find(|(index, _)| *index == 1)
            .map(|(_, path)| path.clone()).unwrap_or_else(|| missing_name(1));
        Ok(Some(Self::finalize(SplitFormat::ZipSplit,
            if base.is_empty() { "archive".into() } else { base },
            indexed.into_iter().map(|(_, path)| path).collect(), first, total, missing)))
    }

    fn detect_zip_split(path: &Path, parent: &Path) -> Result<Option<SplitArchiveInfo>> {
        let name = Self::file_name(path)?;
        let (extension, marker) = Self::zip_disk_family(name).unwrap();
        let base = Regex::new(r"(?i)\.(?:zipx?|zx?\d{2,5})$")
            .unwrap()
            .replace(name, "")
            .to_string();
        let matcher = Regex::new(&format!(r"(?i)^{}\.{}(\d{{2,5}})$", regex::escape(&base), marker))?;
        let indexed = Self::collect_indexed(parent, &matcher)?;
        anyhow::ensure!(indexed.iter().all(|(index, _)| *index > 0)
            && indexed.windows(2).all(|pair| pair[0].0 != pair[1].0),
            "[archive-inspection:incomplete] ZIP 分卷编号为 0 或重复，请检查同目录文件");
        let width = Self::number_width(&indexed, &matcher, 2);
        let mut max = indexed.last().map(|item| item.0).unwrap_or(0);
        let expected_main = parent.join(format!("{base}.{extension}"));
        let actual_main = Self::actual_case_insensitive(parent, &format!("{base}.{extension}"))?;
        // The final directory declares the disk count. A missing highest .zNN
        // member would otherwise look complete when only existing names count.
        if let Some(main) = &actual_main {
            use std::io::{Read, Seek, SeekFrom};
            let mut file = fs::File::open(main)?;
            let size = file.metadata()?.len();
            let tail_size = size.min(65_557) as usize;
            file.seek(SeekFrom::End(-(tail_size as i64)))?;
            let mut tail = vec![0; tail_size]; file.read_exact(&mut tail)?;
            if let Some(index) = super::standard_zip_reader::find_eocd(&tail) {
                let disk = u16::from_le_bytes(tail[index + 4..index + 6].try_into().unwrap()) as usize;
                let declared = if index >= 20 && &tail[index - 20..index - 16] == b"PK\x06\x07" {
                    (u32::from_le_bytes(tail[index - 4..index].try_into().unwrap()) as usize).saturating_sub(1)
                } else { disk };
                anyhow::ensure!(declared <= 65_535, "ZIP 卷数超过可读取范围");
                if max > declared {
                    let extra = indexed.iter().filter(|(n, _)| *n > declared)
                        .filter_map(|(_, path)| path.file_name()?.to_str()).take(5)
                        .collect::<Vec<_>>().join("、");
                    anyhow::bail!("[archive-inspection:incomplete] ZIP 终卷与同名分卷冲突，请核对并分开放置不同批次的文件：{extra}");
                }
                max = declared;
            }
        }
        if max == 0 && indexed.is_empty() { return Ok(None); }
        let mut parts: Vec<PathBuf> = indexed.iter().map(|(_, part)| part.clone()).collect();
        if let Some(main) = &actual_main {
            parts.push(main.clone());
        }
        let mut missing = Vec::new();
        for index in 1..=max {
            if indexed.binary_search_by_key(&index, |item| item.0).is_err() {
                missing.push(parent.join(format!("{base}.{marker}{index:0width$}")));
            }
        }
        if actual_main.is_none() {
            missing.push(expected_main.clone());
        }
        Ok(Some(Self::finalize(
            SplitFormat::ZipSplit,
            base,
            parts,
            actual_main.unwrap_or(expected_main),
            max + 1,
            missing,
        )))
    }

    fn is_rar_split(name: &str) -> bool {
        RAR_DISK.is_match(name)
    }

    fn detect_rar_split(path: &Path, parent: &Path, inspect_members: bool) -> Result<Option<SplitArchiveInfo>> {
        let name = Self::file_name(path)?;
        if let Some(captures) = Regex::new(r"(?i)^(.+)\.part(\d+)\.rar$")
            .unwrap()
            .captures(name)
        {
            let base = captures[1].to_string();

            let matcher = Regex::new(&format!(r"(?i)^{}\.part(\d+)\.rar$", regex::escape(&base)))?;
            let indexed = Self::collect_indexed(parent, &matcher)?;
            let width = Self::number_width(&indexed, &matcher, 2);
            let mut group = Self::indexed_info(
                SplitFormat::RarSplit,
                base,
                parent,
                indexed.clone(),
                1,
                |base, index| format!("{base}.part{index:0width$}.rar"),
            )?;
            if !inspect_members { return Ok(group); }
            if let Some(group) = &mut group {
                Self::check_rar_members(group, &indexed, |next| parent.join(
                    format!("{}.part{next:0width$}.rar", &captures[1])))?;
            }
            return Ok(group);
        }
        let base = Regex::new(r"(?i)\.(?:rar|r\d{2,3})$")
            .unwrap()
            .replace(name, "")
            .to_string();
        let matcher = Regex::new(&format!(r"(?i)^{}\.r(\d{{2,3}})$", regex::escape(&base)))?;
        let indexed = Self::collect_indexed(parent, &matcher)?;
        let width = Self::number_width(&indexed, &matcher, 2);
        if indexed.is_empty() {
            if super::sfx_volumes::native_next(path, 0, &mut 256)? == Some(true) {
                let next = parent.join(format!("{base}.r00"));
                return Ok(Some(Self::finalize(SplitFormat::RarSplit, base, vec![path.to_owned()],
                    path.to_owned(), 2, vec![next])));
            }
            return Ok(None);
        }
        anyhow::ensure!(indexed.windows(2).all(|pair| pair[0].0 != pair[1].0),
            "[archive-inspection:incomplete] RAR 分卷编号重复，请核对同目录的 .r00 和 .r000 等文件");
        let max = indexed.last().map(|item| item.0).unwrap_or(0);
        let expected_main = parent.join(format!("{base}.rar"));
        let actual_main = Self::actual_case_insensitive(parent, &format!("{base}.rar"))?;
        let mut parts = Vec::new();
        if let Some(main) = &actual_main {
            parts.push(main.clone());
        }
        parts.extend(indexed.iter().map(|(_, part)| part.clone()));
        let mut missing = Vec::new();
        if actual_main.is_none() {
            missing.push(expected_main.clone());
        }
        for index in 0..=max {
            if indexed.binary_search_by_key(&index, |item| item.0).is_err() {
                missing.push(parent.join(format!("{base}.r{index:0width$}")));
            }
        }
        let mut ordered = Vec::new();
        if let Some(main) = &actual_main { ordered.push((1, main.clone())); }
        ordered.extend(indexed.into_iter().map(|(n,path)| (n+2,path)));
        let mut group = Self::finalize(
            SplitFormat::RarSplit,
            base.clone(),
            parts,
            actual_main.unwrap_or(expected_main),
            max + 2,
            missing,
        );
        if !inspect_members { return Ok(Some(group)); }
        Self::check_rar_members(&mut group, &ordered, |next| parent.join(
            format!("{base}.r{:0width$}",next-2)))?;
        Ok(Some(group))
    }

    fn check_rar_members(group: &mut SplitArchiveInfo, indexed: &[(usize, PathBuf)],
        name: impl Fn(usize) -> PathBuf) -> Result<()> {
        // Check the last disk first. Even if the shared scan budget is exhausted,
        // the visible main header on each disk still verifies its ordinal.
        let mut budget = 256;
        for (i,(index,path)) in indexed.iter().enumerate().rev() {
            match super::sfx_volumes::native_next(path, *index, &mut budget)? {
                Some(true) if i + 1 == indexed.len() => {
                    group.total_parts += 1;
                    group.is_complete = false;
                    group.missing_parts.push(name(group.total_parts));
                }
                Some(false) if i + 1 < indexed.len() => {
                    anyhow::bail!("[archive-inspection:incomplete] RAR 终卷之后还有同名文件，请分开放置不同批次的分卷：{}",
                        Self::file_name(&indexed[i+1].1)?);
                }
                _ => {}
            }
        }
        Ok(())
    }

    fn is_7z_split(name: &str) -> bool {
        SEVEN_ZIP_DISK.is_match(name)
    }
    fn detect_7z_split(path: &Path, parent: &Path) -> Result<Option<SplitArchiveInfo>> {
        let name = Self::file_name(path)?;
        let base = SEVEN_ZIP_DISK
            .replace(name, "")
            .to_string();
        let matcher = Regex::new(&format!(r"(?i)^{}\.7z\.(\d{{3,}})$", regex::escape(&base)))?;
        let indexed = Self::collect_indexed(parent, &matcher)?;
        let width = Self::number_width(&indexed, &matcher, name.rsplit('.').next().unwrap().len());
        Self::indexed_info(
            SplitFormat::SevenZipSplit,
            base,
            parent,
            indexed,
            1,
            |base, index| format!("{base}.7z.{index:0width$}"),
        )
    }

    fn is_generic_numeric_split(name: &str) -> bool {
        NUMERIC_DISK.is_match(name)
    }
    fn detect_generic_numeric_split(
        path: &Path,
        parent: &Path,
    ) -> Result<Option<SplitArchiveInfo>> {
        let name = Self::file_name(path)?;
        let base = NUMERIC_DISK
            .replace(name, "")
            .to_string();
        let matcher = Regex::new(&format!(r"(?i)^{}\.(\d{{3,}})$", regex::escape(&base)))?;
        let indexed = Self::collect_indexed(parent, &matcher)?;
        let width = Self::number_width(&indexed, &matcher, name.rsplit('.').next().unwrap().len());
        Self::indexed_info(
            SplitFormat::GenericNumeric,
            base,
            parent,
            indexed,
            1,
            |base, index| format!("{base}.{index:0width$}"),
        )
    }

    fn is_generic_part_split(name: &str) -> bool {
        PART_DISK.is_match(name)
    }
    fn detect_generic_part_split(path: &Path, parent: &Path) -> Result<Option<SplitArchiveInfo>> {
        let name = Self::file_name(path)?;
        let base = PART_DISK
            .replace(name, "")
            .to_string();
        let matcher = Regex::new(&format!(r"(?i)^{}\.part(\d+)$", regex::escape(&base)))?;
        Self::indexed_info(
            SplitFormat::GenericPart,
            base,
            parent,
            Self::collect_indexed(parent, &matcher)?,
            1,
            |base, index| format!("{base}.part{index}"),
        )
    }

    fn indexed_info<F>(
        format: SplitFormat,
        base: String,
        parent: &Path,
        indexed: Vec<(usize, PathBuf)>,
        start: usize,
        file_name: F,
    ) -> Result<Option<SplitArchiveInfo>>
    where
        F: Fn(&str, usize) -> String,
    {
        let Some(max) = indexed.last().map(|item| item.0) else {
            return Ok(None);
        };
        anyhow::ensure!(indexed[0].0 >= start,
            "[archive-inspection:incomplete] 分卷编号不能为 0，请核对文件名：{}", indexed[0].1.display());
        if let Some(pair) = indexed.windows(2).find(|pair| pair[0].0 == pair[1].0) {
            anyhow::bail!("[archive-inspection:incomplete] 分卷编号重复，请分开放置：{}、{}",
                Self::file_name(&pair[0].1)?, Self::file_name(&pair[1].1)?);
        }
        // Bound missing-name allocation, not the number of actual volumes.
        anyhow::ensure!(max - start + 1 - indexed.len() <= 65_535,
            "[archive-inspection:incomplete] 分卷编号跨度过大，无法列出全部缺卷，请核对文件名：{}", indexed.last().unwrap().1.display());
        let mut missing = Vec::new();
        for index in start..=max {
            if indexed.binary_search_by_key(&index, |item| item.0).is_err() {
                missing.push(parent.join(file_name(&base, index)));
            }
        }
        let expected_first = parent.join(file_name(&base, start));
        let first = indexed
            .iter()
            .find(|(index, _)| *index == start)
            .map(|(_, path)| path.clone())
            .unwrap_or(expected_first);
        let parts = indexed
            .into_iter()
            .map(|(_, path)| path)
            .collect::<Vec<_>>();
        let mut group = Self::finalize(
            format,
            base,
            parts,
            first,
            max - start + 1,
            missing,
        );
        if group.is_complete && matches!(group.format, SplitFormat::SevenZipSplit | SplitFormat::GenericNumeric) {
            Self::check_seven_zip_extent(&mut group)?;
        }
        Ok(Some(group))
    }

    fn check_seven_zip_extent(group: &mut SplitArchiveInfo) -> Result<()> {
        use std::io::Read;
        // A start header can itself be split. Read at most 32 bytes directly,
        // without reopening the detector or building a second volume map.
        let mut header = [0; 32];
        let mut used = 0;
        for part in &group.parts {
            let mut file = fs::File::open(part)?;
            while used < header.len() {
                let n = file.read(&mut header[used..])?;
                if n == 0 { break; }
                used += n;
            }
            if used == header.len() { break; }
        }
        // Signature probing must still work across tiny slices. Only a full
        // header can establish the declared extent; import handles short reads.
        if used < header.len() { return Ok(()); }
        let Some(end) = super::native_extraction::seven_zip::declared_archive_extent(&header)? else {
            return Ok(());
        };
        group.is_complete = end <= group.total_size;
        if group.parts.len() > 1 {
            let last = group.parts.last().unwrap();
            // Padding inside the last disk remains valid. A whole extra disk
            // must never become part of a later recycle operation.
            anyhow::ensure!(end > group.total_size.saturating_sub(last.metadata()?.len()),
                "[archive-inspection:incomplete] 7Z 声明长度与同名分卷冲突，请分开放置不同批次的文件：{}",
                Self::file_name(last)?);
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;
    fn touch(path: &Path) {
        fs::write(path, b"part").unwrap();
    }

    #[tokio::test]
    async fn volume_import_seven_zip_waits_then_refuses_leftovers() {
        let originals = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../tests/fixtures/archives/haozip-forum-7z-1417");
        for stem in ["论坛7Z内容密码", "论坛7Z文件名密码"] {
            for ext in ["资料.7z", "备份"] {
                let dir = tempdir().unwrap();
                let path = |index| dir.path().join(format!("{ext}.{index:03}"));
                let add = |index| fs::copy(originals.join(format!("{stem}.haozip{index:02}.7z")), path(index)).unwrap();
                add(1);
                add(2);
                let detect = || crate::commands::archive_helpers::detect_split_archive(path(2).to_string_lossy().into_owned());
                let pending = detect().await.unwrap();
                assert!(pending.unconfirmed_tail && !pending.is_complete && pending.missing_parts.is_empty(), "{pending:?}");
                add(3);
                assert!(detect().await.unwrap().is_complete);
                touch(&path(4));
                let error = SplitArchiveDetector::complete_source(&path(2)).unwrap_err().to_string();
                assert!(error.contains(".004") && error.contains("冲突"), "{error}");
                fs::remove_file(path(2)).unwrap();
                let gap = SplitArchiveDetector::detect_split_archive(&path(1)).unwrap().unwrap();
                assert_eq!(gap.missing_parts, [path(2)]);
            }
        }
    }

    #[test]
    fn volume_import_rar4_visible_ends_name_the_next_member_only() {
        let originals = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../tests/fixtures/archives/rar4-recovery-1419");
        for style in ["modern","old"] {
            for mode in ["none","content","headers"] {
                let dir = tempdir().unwrap();
                let names = if style == "modern" { ["part1.rar","part2.rar","part3.rar","part4.rar"] }
                    else { ["rar","r00","r01","r02"] };
                let paths = names.map(|suffix| dir.path().join(format!("原始归档.{suffix}")));
                for (n, path) in paths.iter().enumerate() {
                    fs::copy(originals.join(format!("{style}-{mode}")).join(path.file_name().unwrap()), path).unwrap();
                    let group = SplitArchiveDetector::detect_split_archive(path).unwrap();
                    if mode == "headers" {
                        assert!(group.is_none_or(|g| g.missing_parts.is_empty()));
                    } else {
                        let group = group.unwrap();
                        assert_eq!(group.first_part, paths[0]);
                        assert_eq!(group.missing_parts, paths.get(n+1).cloned().into_iter().collect::<Vec<_>>());
                        assert_eq!(group.is_complete, n == 3);
                    }
                }
                if mode != "headers" {
                    let extra = dir.path().join(if style=="old" { "原始归档.r03" } else { "原始归档.part5.rar" });
                    fs::copy(&paths[3], &extra).unwrap();
                    let error = SplitArchiveDetector::complete_source(&paths[1]).unwrap_err().to_string();
                    assert!(error.contains(extra.file_name().unwrap().to_str().unwrap()), "{error}");
                }
            }
        }
    }

    #[test]
    fn volume_import_rar_rejects_ambiguous_names_and_wrong_disk() {
        let dir = tempdir().unwrap();
        for name in ["旧.rar","旧.r00","旧.r000","新.part1.rar","新.part01.rar"] {
            touch(&dir.path().join(name));
        }
        for name in ["旧.rar","新.part1.rar"] {
            let error = SplitArchiveDetector::complete_source(&dir.path().join(name)).unwrap_err().to_string();
            assert!(error.contains("重复"),"{error}");
        }
        let wrong = dir.path().join("错误.part2.rar");
        let original = Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures/archives/sfx-155/rar5-modern-plain/用户资料.part3.rar");
        fs::copy(original, &wrong).unwrap();
        let error = SplitArchiveDetector::detect_split_archive(&wrong).unwrap_err().to_string();
        assert!(error.contains("序号") && error.contains("错误.part2.rar"),"{error}");
        let original = Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures/archives/rar4-recovery-1419/modern-content/原始归档.part3.rar");
        fs::copy(original, &wrong).unwrap();
        let error = SplitArchiveDetector::detect_split_archive(&wrong).unwrap_err().to_string();
        assert!(error.contains("序号") && error.contains("错误.part2.rar"),"{error}");
    }

    #[test]
    fn volume_import_rejects_duplicate_zero_and_overflow_ordinals() {
        let dir = tempdir().unwrap();
        for name in ["包.7z.001","包.7z.0001","错.7z.000","数.999999999999999999999999",
                     "资料.001","资料.0001","卷.part01","卷.part1","跨度.7z.999999999"] {
            touch(&dir.path().join(name));
        }
        for name in ["包.7z.001","错.7z.000","数.999999999999999999999999","资料.001","卷.part1","跨度.7z.999999999"] {
            let error = SplitArchiveDetector::detect_split_archive(&dir.path().join(name)).unwrap_err().to_string();
            assert!(error.contains("编号") && error.contains("[archive-inspection:incomplete]"), "{error}");
        }
    }

    #[test]
    fn shared_patterns_still_require_a_file_and_keep_disk_families_separate() {
        let dir = tempdir().unwrap();
        for name in ["卷.ZX03", "卷.Z01", "卷.R02", "卷.7Z.001", "卷.HaoZip02.7Z",
                     "卷.pArt3", "卷.002", "卷.part01.RAR", "卷.swm"] {
            let path = dir.path().join(name);
            assert!(!SplitArchiveDetector::is_split_archive(&path));
            touch(&path);
            assert!(SplitArchiveDetector::is_split_archive(&path), "{name}");
        }
        let folder = dir.path().join("目录.zip");
        fs::create_dir(&folder).unwrap();
        assert!(!SplitArchiveDetector::is_split_archive(&folder));
        assert_eq!(SplitArchiveDetector::zip_disk_family("卷.ZX03"), Some(("zipx", "zx")));
        assert_eq!(SplitArchiveDetector::zip_disk_family("卷.Z01"), Some(("zip", "z")));
        assert_eq!(SplitArchiveDetector::forum_zip_disk(Path::new("卷.HaoZip02.ZIP")), Some(1));
        assert_eq!(SplitArchiveDetector::zip_disk_family("卷.ZX03.txt"), None);
    }

    #[test]
    fn extra_standard_disks_identify_conflicting_names_from_either_side() {
        let dir = tempdir().unwrap();
        for (ext, marker, disk) in [("zip", "z", 0u16), ("zipx", "zx", 2)] {
            let end = dir.path().join(format!("交付.{ext}"));
            let mut tail = [0u8; 22];
            tail[..4].copy_from_slice(b"PK\x05\x06");
            tail[4..6].copy_from_slice(&disk.to_le_bytes());
            fs::write(&end, tail).unwrap();
            for i in 1..=disk { touch(&dir.path().join(format!("交付.{marker}{i:02}"))); }
            let name = format!("交付.{marker}{:02}", disk + 1);
            let extra = dir.path().join(&name);
            touch(&extra);
            for selected in [&end, &extra] {
                let error = SplitArchiveDetector::detect_split_archive(selected).unwrap_err().to_string();
                assert!(error.contains(&name) && error.contains("冲突"), "{error}");
            }
            fs::remove_file(&extra).unwrap();
            let group = SplitArchiveDetector::detect_split_archive(&end).unwrap();
            assert!(group.is_none_or(|group| group.is_complete && group.total_parts == 3));
        }
    }

    #[test]
    fn plain_zip_and_rar_are_not_reported_as_split() {
        let dir = tempdir().unwrap();
        let zip = dir.path().join("plain.zip");
        let rar = dir.path().join("plain.rar");
        touch(&zip);
        touch(&rar);
        assert!(SplitArchiveDetector::detect_split_archive(&zip)
            .unwrap()
            .is_none());
        assert!(SplitArchiveDetector::detect_split_archive(&rar)
            .unwrap()
            .is_none());
    }

    #[test]
    fn detects_numeric_group_from_a_middle_volume() {
        let dir = tempdir().unwrap();
        for index in 1..=5 {
            touch(&dir.path().join(format!("project.zip.{index:03}")));
        }
        let info = SplitArchiveDetector::detect_split_archive(&dir.path().join("project.zip.004"))
            .unwrap()
            .unwrap();
        assert!(info.is_complete);
        assert_eq!(info.total_parts, 5);
        assert_eq!(info.parts.len(), 5);
        assert!(info.first_part.ends_with("project.zip.001"));
    }

    #[test]
    fn reports_gaps_instead_of_silently_truncating_the_group() {
        let dir = tempdir().unwrap();
        touch(&dir.path().join("project.001"));
        touch(&dir.path().join("project.003"));
        let info = SplitArchiveDetector::detect_split_archive(&dir.path().join("project.003"))
            .unwrap()
            .unwrap();
        assert!(!info.is_complete);
        assert_eq!(info.total_parts, 3);
        assert_eq!(info.missing_parts.len(), 1);
        assert!(info.missing_parts[0].ends_with("project.002"));
        assert_eq!(info.missing_part_names(), "project.002");
    }

    #[test]
    fn handles_zip_rar_and_seven_zip_naming_conventions() {
        let dir = tempdir().unwrap();
        for name in [
            "photos.z01",
            "photos.z02",
            "photos.zip",
            "backup.part1.rar",
            "backup.part2.rar",
            "legacy.rar",
            "legacy.r00",
            "legacy.r01",
            "bundle.7z.001",
            "bundle.7z.002",
        ] {
            touch(&dir.path().join(name));
        }

        let zip = SplitArchiveDetector::detect_split_archive(&dir.path().join("photos.z02"))
            .unwrap()
            .unwrap();
        assert!(zip.is_complete);
        assert!(zip.first_part.ends_with("photos.zip"));

        let rar = SplitArchiveDetector::detect_split_archive(&dir.path().join("backup.part2.rar"))
            .unwrap()
            .unwrap();
        assert!(rar.is_complete);
        assert!(rar.first_part.ends_with("backup.part1.rar"));

        let legacy = SplitArchiveDetector::detect_split_archive(&dir.path().join("legacy.r01"))
            .unwrap()
            .unwrap();
        assert!(legacy.is_complete);
        assert!(legacy.first_part.ends_with("legacy.rar"));

        let seven_zip =
            SplitArchiveDetector::detect_split_archive(&dir.path().join("bundle.7z.002"))
                .unwrap()
                .unwrap();
        assert!(seven_zip.is_complete);
        assert!(seven_zip.first_part.ends_with("bundle.7z.001"));
    }

    #[test]
    fn invalid_file_names_return_an_error_instead_of_panicking() {
        assert!(SplitArchiveDetector::file_name(Path::new("/")).is_err());
    }

    fn forum_end(path: &Path, last_disk: u16) {
        let mut bytes = b"PK\x05\x06".to_vec();
        bytes.extend_from_slice(&last_disk.to_le_bytes());
        bytes.extend_from_slice(&last_disk.to_le_bytes());
        bytes.extend_from_slice(&[0; 14]);
        fs::write(path, bytes).unwrap();
    }

    #[test]
    fn forum_zip_any_member_uses_first_volume_and_exact_missing_names() {
        let dir = tempdir().unwrap();
        let first = dir.path().join("下载资料.HaoZip01.ZIP");
        let middle = dir.path().join("下载资料.haozip02.zip");
        let last = dir.path().join("下载资料.haozip03.zip");
        touch(&first); touch(&middle); forum_end(&last, 2);
        for selected in [&first, &middle, &last] {
            let info = SplitArchiveDetector::detect_split_archive(selected).unwrap().unwrap();
            assert_eq!(info.format, SplitFormat::ZipSplit);
            assert_eq!(info.first_part, first);
            assert_eq!(info.base_name, "下载资料");
            assert_eq!(info.parts, vec![first.clone(), middle.clone(), last.clone()]);
            assert!(info.is_complete); assert_eq!(info.total_parts, 3);
        }
        fs::remove_file(&middle).unwrap();
        let info = SplitArchiveDetector::detect_split_archive(&last).unwrap().unwrap();
        assert!(!info.is_complete);
        assert_eq!(info.missing_parts, vec![middle]);
        fs::remove_file(&first).unwrap();
        let info = SplitArchiveDetector::detect_split_archive(&last).unwrap().unwrap();
        assert_eq!(info.missing_parts.len(), 2);
        assert!(info.missing_parts[0].ends_with("下载资料.haozip01.zip"));
    }

    #[test]
    fn forum_zip_continuous_names_do_not_prove_the_final_volume_exists() {
        let dir = tempdir().unwrap();
        let first = dir.path().join("haozip01.zip"); touch(&first);
        let error = SplitArchiveDetector::detect_split_archive(&first).unwrap_err().to_string();
        assert!(error.contains("终卷目录"), "{error}");
        assert!(error.contains("总卷数无法确认"), "{error}");
        let last = dir.path().join("haozip02.zip"); forum_end(&last, 1);
        assert!(SplitArchiveDetector::detect_split_archive(&first).unwrap().unwrap().is_complete);
        // A similarly named ordinary ZIP must not be joined to this group.
        let plain = dir.path().join("下载资料.zip"); forum_end(&plain, 0);
        assert!(SplitArchiveDetector::detect_split_archive(&plain).unwrap().is_none());
        forum_end(&last, 0);
        assert!(SplitArchiveDetector::detect_split_archive(&last).unwrap_err().to_string().contains("编号"));
    }

    #[test]
    fn forum_zip_rejects_duplicate_numeric_members() {
        let dir = tempdir().unwrap();
        let first = dir.path().join("资料.haozip01.zip"); touch(&first);
        touch(&dir.path().join("资料.haozip001.zip"));
        assert!(SplitArchiveDetector::detect_split_archive(&first).unwrap_err().to_string().contains("重复"));
    }

    #[test]
    fn forum_zip_output_preview_removes_the_volume_marker() {
        use crate::services::compression_service::CompressionService;
        for source in ["资料.haozip01.zip", "资料.HAOZIP02.ZIP"] {
            assert_eq!(CompressionService::extraction_output_path(Path::new(source), Some("output"), true), Path::new("output").join("资料"));
        }
    }
}
