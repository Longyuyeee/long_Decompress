"""Build method-95 controls from genuine liblzma streams and compare the desktop's files."""
import datetime
import hashlib
import json
import lzma
from pathlib import Path
import struct
import subprocess
import sys
import zipfile
import zlib

root = Path(sys.argv[2])
seven = Path(__file__).resolve().parents[1] / 'src-tauri/resources/archive-engine/7z.exe'
files = {'先读我.txt': '本周归档清单\n'.encode() * 10,
         '交付资料.txt': ('第一份合同\n' * 2500 + '第二份合同\n' * 2500).encode(),
         '后续说明.txt': b'After the multi-stream file\n'}
date = (2024, 5, 6, 7, 8, 10)
time = (date[3] << 11) | (date[4] << 5) | (date[5] // 2)
day = ((date[0] - 1980) << 9) | (date[1] << 5) | date[2]
sha = lambda data: hashlib.sha256(data).hexdigest()


def controls():
    records = bytearray()
    central = bytearray()
    for name, data in files.items():
        payload = lzma.compress(data)
        offset = len(records)
        encoded = name.encode()
        if name == '交付资料.txt':
            mid = len(data) // 2
            payload = lzma.compress(data[:mid]) + bytes(8) + lzma.compress(data[mid:]) + bytes(4)
        fields = (63, 0x808, 95, time, day)
        sizes = (zlib.crc32(data), len(payload), len(data))
        records += struct.pack('<4s5H3I2H', b'PK\x03\x04', *fields, 0, 0, 0, len(encoded), 0) + encoded
        records += payload
        if name == '交付资料.txt':
            footer = len(records) - 5
        records += struct.pack('<4s3I', b'PK\x07\x08', *sizes)
        central += struct.pack('<4s6H3I5H2I', b'PK\x01\x02', 63, *fields, *sizes,
                               len(encoded), 0, 0, 0, 0, 0, offset) + encoded
    end = struct.pack('<4s4H2IH', b'PK\x05\x06', 0, 0, len(files), len(files), len(central), len(records), 0)
    damaged = bytearray(records)
    damaged[footer] ^= 1
    return {'完整.zipx': records + central + end, '丢目录.zipx': records,
            '后流损坏.zipx': damaged, '有目录后流损坏.zipx': damaged + central + end}


def compare(folder, expected):
    assert sorted(p.name for p in folder.iterdir()) == sorted(expected), folder
    for name, data in expected.items():
        path = folder / name
        assert path.read_bytes() == data, path
        assert path.stat().st_mtime_ns == int(datetime.datetime(*date).timestamp()) * 10**9, path


def external(source, folder, expected):
    subprocess.run([str(seven), 'x', '-y', '-bd', '-o' + str(folder), str(source)],
                   check=True, capture_output=True, timeout=30)
    compare(folder, expected)


if sys.argv[1] == 'prepare':
    root.mkdir()
    samples = controls()
    for name, raw in samples.items():
        (root / name).write_bytes(raw)
    for folder in ['直接解压', '失败输出', '取回全部', '取回首件']:
        (root / folder).mkdir()
    external(root / '完整.zipx', root / '原包对照', files)
    (root / 'inputs.json').write_text(json.dumps({k: sha(v) for k, v in samples.items()}))
elif sys.argv[1] == 'verify':
    for name, digest in json.loads((root / 'inputs.json').read_text()).items():
        assert sha((root / name).read_bytes()) == digest
    compare(root / '直接解压', files)
    compare(root / '失败输出', {})
    for stem, expected in [('取回全部', files), ('取回首件', dict(list(files.items())[:1]))]:
        output = root / (stem + '.zip')
        compare(root / stem, expected)
        with zipfile.ZipFile(output) as archive:
            assert sorted(archive.namelist()) == sorted(expected)
            for name, data in expected.items():
                assert archive.read(name) == data and archive.getinfo(name).date_time == date
        external(output, root / (stem + '对照'), expected)
    assert not list(root.rglob('.long-*'))
else:
    raise ValueError(sys.argv[1])
