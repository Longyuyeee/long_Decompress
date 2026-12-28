"""Build or check the ZIP independently of the application and Rust ZIP reader."""
from pathlib import Path
from struct import pack
from zlib import crc32
import argparse

root = Path(__file__).resolve().parents[1] / "tests/fixtures/archives"
folder = root / "zip-zstd-dictionary-1106"


def samples():
    frame = (folder / "order.zst").read_bytes()
    second = (folder / "second.zst").read_bytes()
    plain = (folder / "order.bin").read_bytes()
    skip = (root / "zip-zstd-skips-1105/frames.bin").read_bytes()
    yield "orders.zip", archive([
        ("说明.txt", 0, b"start", b"start"),
        ("订单/明细.txt", 93, skip + frame + skip + frame, plain * 2),
        ("end.txt", 0, b"end", b"end"),
    ])
    yield "entries.zip", archive([
        ("A.txt", 93, skip + frame, plain),
        ("B.txt", 93, skip + second, plain),
    ])
    yield "frames.zip", archive([
        ("AB.txt", 93, skip + frame + skip + second, plain * 2),
    ])


def archive(entries):
    local, central = bytearray(), bytearray()
    for name, method, data, source in entries:
        path = name.encode()
        common = pack("<5H3I2H", 63, 2048, method, 0, 0x5821, crc32(source),
                      len(data), len(source), len(path), 0)
        central += pack("<IH", 0x02014b50, 63) + common + pack("<3H2I", 0, 0, 0, 0, len(local)) + path
        local += pack("<I", 0x04034b50) + common + path + data
    return local + central + pack("<I4H2IH", 0x06054b50, 0, 0, len(entries), len(entries),
                                  len(central), len(local), 0)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    for name, data in samples():
        sample = folder / name
        if args.write:
            sample.write_bytes(data)
        if sample.read_bytes() != data:
            raise SystemExit(f"{name} fixture mismatch")
        print(f"{name} verified")
