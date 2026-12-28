//! Explicit multiple dictionaries, scoped to this extraction. The ordinary
//! ZIP path keeps using the existing archive reader, including its CRC check.
use super::ExtractionRuntime;
use anyhow::{ensure, Result};
use std::io::{self, Read};
use zstd::stream::raw::{Decoder, Operation};

const MAX_FRAMES: usize = 4096;
const MAX_INPUT: usize = 16 * 1024 * 1024;
pub(super) struct Dictionaries(Vec<(u32, Vec<u8>)>);

impl Dictionaries {
    pub fn load(primary: &str, others: &[String]) -> Result<Self> {
        ensure!(
            others.len() < 8,
            "[archive-inspection:zstd-dictionary] 每次最多选择 8 份字典。"
        );
        let mut entries = Vec::new();
        let mut total = 0;
        for path in std::iter::once(primary).chain(others.iter().map(String::as_str)) {
            let bytes = super::zip::read_dictionary(path, MAX_INPUT - total)?;
            total += bytes.len();
            let id = zstd::zstd_safe::get_dict_id_from_dict(&bytes)
                .unwrap()
                .get();
            ensure!(
                !entries.iter().any(|(existing, _)| *existing == id),
                "[archive-inspection:zstd-dictionary] 字典 ID {id} 重复，请只选一份。"
            );
            entries.push((id, bytes));
        }
        Ok(Self(entries))
    }

    pub fn single(&self) -> Option<&[u8]> {
        (self.0.len() == 1).then(|| self.0[0].1.as_slice())
    }
}

// Feed the decoder only the bytes it consumes. In particular, a skippable
// frame may end part-way through a read, immediately before another ID.
struct Frames<'a, R, T> {
    input: R,
    remaining: u64,
    expected: u64,
    crc: crc32fast::Hasher,
    expected_crc: u32,
    buffer: Vec<u8>,
    start: usize,
    end: usize,
    decoder: Option<Decoder<'static>>,
    dictionaries: &'a Dictionaries,
    runtime: &'a T,
    frames: &'a mut usize,
}

pub(super) fn reader<'a, R: Read + 'a, T: ExtractionRuntime>(
    input: R,
    compressed: u64,
    expected: u64,
    expected_crc: u32,
    dictionaries: &'a Dictionaries,
    runtime: &'a T,
    frames: &'a mut usize,
) -> impl Read + 'a {
    Frames {
        input,
        remaining: compressed,
        expected,
        expected_crc,
        crc: crc32fast::Hasher::new(),
        buffer: vec![0; 65536],
        start: 0,
        end: 0,
        decoder: None,
        dictionaries,
        runtime,
        frames,
    }
}

fn invalid(message: &str) -> io::Error {
    io::Error::new(
        io::ErrorKind::InvalidData,
        format!("[archive-inspection:damaged] ZIP Zstandard {message}"),
    )
}

impl<R: Read, T: ExtractionRuntime> Read for Frames<'_, R, T> {
    fn read(&mut self, output: &mut [u8]) -> io::Result<usize> {
        if output.is_empty() {
            return Ok(0);
        }
        loop {
            self.runtime
                .check_cancellation()
                .map_err(io::Error::other)?;
            // Maximum Zstandard frame header including magic is 18 bytes.
            let needed = if self.decoder.is_some() { 1 } else { 18 };
            if self.end - self.start < needed && self.remaining > 0 {
                self.buffer.copy_within(self.start..self.end, 0);
                self.end -= self.start;
                self.start = 0;
                while self.end < needed && self.remaining > 0 {
                    let count = self.remaining.min((self.buffer.len() - self.end) as u64) as usize;
                    let n = self
                        .input
                        .read(&mut self.buffer[self.end..self.end + count])?;
                    if n == 0 {
                        return Err(invalid("条目被截断"));
                    }
                    self.end += n;
                    self.remaining -= n as u64;
                }
            }
            let data = &self.buffer[self.start..self.end];
            if self.decoder.is_none() {
                if data.is_empty() {
                    if self.expected != 0 || self.crc.clone().finalize() != self.expected_crc {
                        return Err(invalid("长度或 CRC 校验失败"));
                    }
                    return Ok(0);
                }
                if *self.frames >= MAX_FRAMES {
                    return Err(io::Error::new(
                        io::ErrorKind::Unsupported,
                        "[archive-inspection:unsupported] 多字典任务超过 4096 帧，请分批选取。",
                    ));
                }
                *self.frames += 1;
                // For skippable frames libzstd also uses the dictID field
                // for the low four bits of the magic. Only data frames
                // carry a real dictionary reference.
                let id = match data {
                    [0x28, 0xb5, 0x2f, 0xfd, ..] => zstd::zstd_safe::get_dict_id_from_frame(data),
                    [0x50..=0x5f, 0x2a, 0x4d, 0x18, ..] => None,
                    _ => return Err(invalid("帧头损坏或不完整")),
                };
                let dictionary = match id {
                    None => &[][..], // Plain or skippable frame. Never try dictionaries by guessing.
                    Some(id) => self.dictionaries.0.iter().find(|(key, _)| *key == id.get())
                        .map(|(_, bytes)| bytes.as_slice()).ok_or_else(|| io::Error::new(
                            io::ErrorKind::Unsupported,
                            format!("[archive-inspection:zstd-dictionary] 还需要 ID 为 {id} 的 Zstandard 字典。")
                        ))?,
                };
                let mut decoder = Decoder::with_dictionary(dictionary)?;
                decoder.set_parameter(zstd::zstd_safe::DParameter::WindowLogMax(27))?;
                self.decoder = Some(decoder);
            }
            let limit = self.expected.saturating_add(1).min(output.len() as u64) as usize;
            let status = self
                .decoder
                .as_mut()
                .unwrap()
                .run_on_buffers(data, &mut output[..limit])
                .map_err(|e| {
                    io::Error::new(
                        e.kind(),
                        format!("ZIP Zstandard 解码失败，请核对字典和来源：{e}"),
                    )
                })?;
            self.start += status.bytes_read;
            if status.remaining == 0 {
                self.decoder = None;
            }
            if status.bytes_written > 0 {
                self.expected = self
                    .expected
                    .checked_sub(status.bytes_written as u64)
                    .ok_or_else(|| invalid("内容超出声明长度"))?;
                self.crc.update(&output[..status.bytes_written]);
                return Ok(status.bytes_written);
            }
            if status.bytes_read == 0 {
                return Err(invalid("帧未完整结束"));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::compression_service::CompressionService;

    #[test]
    fn zstd1106_frame_budget_is_shared_and_cancellation_stops_metadata() {
        let runtime = CompressionService::for_testing();
        let dictionaries = Dictionaries(Vec::new());
        let skip = [0x5f, 0x2a, 0x4d, 0x18, 0, 0, 0, 0];
        let run = |data: &[u8], size: u64, frames: &mut usize| {
            reader(
                data,
                data.len() as u64,
                size,
                0,
                &dictionaries,
                &runtime,
                frames,
            )
            .read_to_end(&mut Vec::new())
        };
        let mut frames = MAX_FRAMES - 2;
        assert_eq!(run(&skip.repeat(2), 0, &mut frames).unwrap(), 0);
        assert_eq!(frames, MAX_FRAMES);
        assert!(run(&skip, 0, &mut frames)
            .unwrap_err()
            .to_string()
            .contains("4096"));
        for len in 1..skip.len() {
            assert!(run(&skip[..len], 0, &mut 0).is_err());
        }
        let encoded = zstd::encode_all(&b"hello"[..], 3).unwrap();
        assert!(run(&encoded, 4, &mut 0)
            .unwrap_err()
            .to_string()
            .contains("超出"));
        assert!(run(&encoded, 6, &mut 0)
            .unwrap_err()
            .to_string()
            .contains("长度"));
        runtime.cancel();
        let mut fresh = 0;
        assert!(run(&skip, 0, &mut fresh).is_err());
        assert_eq!(fresh, 0);
    }
}
