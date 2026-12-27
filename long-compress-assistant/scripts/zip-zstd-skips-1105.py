"""Rebuild method 93 controls without using the application or its ZIP writer."""
from pathlib import Path
import datetime as dt
import hashlib
import json
import struct
import subprocess
import sys
import tempfile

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
    print(json.dumps(controls, indent=2))


if __name__ == '__main__':
    probe()
