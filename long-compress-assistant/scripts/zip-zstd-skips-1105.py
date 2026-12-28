"""Rebuild method 93 controls without using the application or its ZIP writer."""
from pathlib import Path
import datetime as dt
import hashlib
import json
import struct
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'tests/fixtures/archives'
SOURCE = BASE / 'zip-zstd-multiframe-1737'
SEVEN = ROOT / 'src-tauri/resources/archive-engine/7z.exe'
digest = lambda raw: hashlib.sha256(raw).hexdigest()
specs = json.loads((SOURCE / 'manifest.json').read_text(encoding='utf-8'))['cases'][:4]
skips = (BASE / 'zip-zstd-skips-1105/frames.bin').read_bytes()
assert digest(skips) == '01488f594d656485dcc5c89dc00e78800f335e693aacdae7b045839c99cd0ded'
pos = 0
for tag in range(16):
    magic, length = struct.unpack_from('<II', skips, pos)
    assert magic == 0x184d2a50 + tag and length == (22 if tag else 0)
    pos += 8 + length
assert pos == len(skips)


def control(spec, mode):
    raw = (SOURCE / spec['name']).read_bytes()
    assert digest(raw) == spec['sha256']
    entries = spec['entries']
    blob = entries[3]
    before = blob['data']
    between = blob['frames'][2]['data']
    after = blob['descriptor']
    pieces = {'first': (skips, b'', b''), 'between': (b'', skips, b''),
              'last': (b'', b'', skips), 'mixed': (skips[:8], skips[8:-30], skips[-30:])}
    lead, middle, tail = pieces[mode]
    payload = lead + raw[before:between] + middle + raw[between:after] + tail
    body = bytearray(raw[:before] + payload + raw[after:])
    delta = len(payload) - blob['compressed']
    dd = before + len(payload) + (4 if spec['signed'] else 0)
    struct.pack_into('<Q' if spec['zip64'] else '<I', body, dd+4, len(payload))
    central = spec['central'] + delta
    at = central
    for i, entry in enumerate(entries):
        assert body[at:at+4] == b'PK\x01\x02'
        if i == 3:
            struct.pack_into('<I', body, at + 20, len(payload))
        elif i > 3:
            struct.pack_into('<I', body, at + 42, entry['local'] + delta)
        at += 46 + sum(struct.unpack_from('<HHH', body, at + 28))
    assert body[at:at+4] == b'PK\x05\x06'
    struct.pack_into('<I', body, at + 16, central)
    return body, central, between + len(lead)


def check_tree(folder, entries):
    assert sorted(p.relative_to(folder).as_posix() for p in folder.rglob('*')) == sorted(
        e['name'].rstrip('/') for e in entries), folder
    for e in entries:
        path = folder / e['name']
        assert path.is_dir() == e['directory']
        if not e['directory']:
            assert digest(path.read_bytes()) == e['sha256'], path
        stamp = e['utc'] if e['utc'] is not None else int(dt.datetime(*e['dos']).timestamp())
        assert path.stat().st_mtime_ns == stamp * 10**9, path


def external(path, entries):
    with tempfile.TemporaryDirectory() as temp:
        result = subprocess.run([str(SEVEN), 'x', '-y', '-bd', '-o'+temp, str(path)],
                                capture_output=True, timeout=30)
        assert result.returncode == 0, (path, result.stderr)
        check_tree(Path(temp), entries)


def probe():
    controls = []
    with tempfile.TemporaryDirectory() as temp:
        for spec in specs:
            for mode in ['first', 'between', 'last', 'mixed']:
                raw, central, _ = control(spec, mode)
                path = Path(temp) / (mode + '-' + spec['name'])
                path.write_bytes(raw)
                external(path, spec['entries'])
                controls.append(dict(name=path.name, sha256=digest(raw),
                                     lostSha256=digest(raw[:central]), entries=len(spec['entries'])))
    expected = ROOT / 'docs/evidence/zip-zstd-1105/controls.json'
    assert controls == json.loads(expected.read_text(encoding='utf-8'))
    print(f'{len(controls)} Zstandard controls verified with 7-Zip')


def desktop(action, folder):
    spec = next(s for s in specs if s['zip64'] and not s['signed'])
    entries = spec['entries']
    raw, central, middle = control(spec, 'mixed')
    bad = raw.copy()
    bad[middle + 4] -= 1
    inputs = {'完整.zip': raw, '附加帧损坏.zip': bad, '目录丢失.zip': raw[:central],
              '目录和帧损坏.zip': bad[:central]}
    cuts = [0, middle+2, middle+6, middle+15, central]
    for i, (start, end) in enumerate(zip(cuts, cuts[1:]), 1):
        inputs[f'分片交付.zip.{i:03}'] = raw[start:end]
    recovered = {'取回全部': entries, '取回前两件': entries[:3], '分片恢复': entries}
    if action == 'prepare':
        folder.mkdir()
        for name, content in inputs.items():
            (folder / name).write_bytes(content)
        for name in ['直接解压', '失败输出', *recovered]:
            (folder / name).mkdir()
        external(folder / '完整.zip', entries)
    elif action == 'verify':
        for name, content in inputs.items():
            assert (folder / name).read_bytes() == content
        check_tree(folder / '直接解压', entries)
        check_tree(folder / '失败输出', [])
        for name, expected in recovered.items():
            check_tree(folder / name, expected)
            path = folder / (name + '.zip')
            with zipfile.ZipFile(path) as archive:
                assert sorted(archive.namelist()) == sorted(e['name'] for e in expected)
                for e in expected:
                    assert digest(archive.read(e['name'])) == e['sha256']
            external(path, expected)
        assert not list(folder.rglob('.long-*'))
    else:
        raise ValueError(action)


if __name__ == '__main__':
    if len(sys.argv) == 1:
        probe()
    else:
        desktop(sys.argv[1], Path(sys.argv[2]))
