"""Independent original/content hashes and external readback of rescued ZIPs."""
from pathlib import Path
import datetime as dt
import struct
import hashlib
import json
import subprocess
import zipfile
import sys

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'test-results/zip-xz-rescue-1738'
FIXTURES = ROOT / 'tests/fixtures/archives/zip-xz-rescue-1738'
SEVEN = ROOT / 'src-tauri/resources/archive-engine/7z.exe'
load = lambda p: json.loads(p.read_text(encoding='utf-8'))
sha = lambda b: hashlib.sha256(b).hexdigest()
producer = load(FIXTURES / 'manifest.json')


source_warnings=[]

def external(archive, expected, label, source_control=False):
    destination = BASE / ('external-' + label)
    destination.mkdir(exist_ok=True)
    result = subprocess.run([str(SEVEN), 'x', '-y', '-bd', '-o' + str(destination), str(archive)], capture_output=True)
    if source_control:
        errors=[line for line in (result.stdout+result.stderr).decode(errors='replace').splitlines() if line.startswith('ERROR:')]
        assert result.returncode==2 and len(errors)==1 and 'docs/02-empty.txt' in errors[0].replace('\\','/'),(archive,errors)
        assert 'some data after the end of the payload data' in errors[0]
        source_warnings.append({'name':Path(archive).name,'expectedZeroByteXzWarning':True,'exitCode':2})
    else:
        assert result.returncode == 0, (archive, result.stdout.decode(errors='replace'), result.stderr.decode(errors='replace'))
    actual = {p.relative_to(destination).as_posix(): p for p in destination.rglob('*')}
    assert set(actual) == {e['name'].rstrip('/') for e in expected}, actual
    for entry in expected:
        path = actual[entry['name'].rstrip('/')]
        assert path.is_dir() == entry['directory'], path
        if not entry['directory']:
            content = path.read_bytes()
            assert len(content) == entry['size'] and sha(content) == entry['sha256'], path
        if not source_control: # Source central NTFS has finer dates; recovered ZIP follows the existing DOS/UT policy.
            assert path.stat().st_mtime_ns == seconds(entry) * 10**9, path


def seconds(entry):
    return entry['utc'] if entry['utc'] is not None else int(dt.datetime(*entry['dos']).timestamp())


def utc_fields(raw):
    fields=[]
    while raw:
        kind,length=struct.unpack_from('<HH',raw)
        assert len(raw)>=4+length
        if kind==0x5455: fields.append(raw[4:4+length])
        raw=raw[4+length:]
    return fields


import lzma,zlib
streams=set()
for source in producer['sources']:
    path=FIXTURES/source['path'];raw=path.read_bytes();assert sha(raw)==source['sha256']
    if path.suffix=='.xz':
        assert lzma.decompress(raw)==b'';streams.add(sha(raw));continue
    with zipfile.ZipFile(path) as archive:
        for info in archive.infolist():
            if info.compress_type!=95:continue
            n,x=struct.unpack_from('<HH',raw,info.header_offset+26);at=info.header_offset+30+n+x
            stream=raw[at:at+info.compress_size];d=lzma.LZMADecompressor(lzma.FORMAT_XZ);content=d.decompress(stream+b'lookahead')
            assert d.eof and d.unused_data==b'lookahead' and len(content)==info.file_size and zlib.crc32(content)==info.CRC
            streams.add(sha(stream))
for variant in producer['cases']:
    path=FIXTURES/variant['name'];raw=path.read_bytes()
    assert sha(raw)==variant['sha256'] and sha(raw[:variant['central']])==variant['lostSha256']
    with zipfile.ZipFile(path) as archive:
        for entry in variant['entries']:
            member=archive.getinfo(entry['name']);assert member.compress_type==entry['method'] and member.CRC==entry['crc']
            assert member.compress_size==entry['compressed'] and member.file_size==entry['size']
            if member.compress_type==95:
                stream=raw[entry['data']:entry['descriptor']];assert sha(stream) in streams
                decoder=lzma.LZMADecompressor(lzma.FORMAT_XZ);content=decoder.decompress(stream+b'lookahead')
                assert decoder.eof and decoder.unused_data==b'lookahead' and sha(content)==entry['sha256']
    external(path,variant['entries'],'control-'+variant['name'],source_control=True)
multi = '--multistream-1104' in sys.argv
cases = load(BASE / 'native.json') + load(BASE / 'numeric.json') + load(BASE / 'stops.json') + [load(BASE / 'retry.json')]
if multi:
    complete = load(BASE / 'multistream-1104.json')
    stopped = load(BASE / 'stops-1104.json')
    assert len(complete) == 8 and len(stopped) == 10
    assert all(len(c['expected']) == 6 for c in complete)
    assert all(len(c['expected']) == 3 for c in stopped)
    # Independently construct the expected content from the pinned 7-Zip stream.
    source = producer['cases'][0]
    blob = source['entries'][3]
    stream = (FIXTURES / source['name']).read_bytes()[blob['data']:blob['descriptor']]
    data = lzma.decompress(stream) * 2
    for case in complete:
        assert case['expected'][3]['sha256'] == sha(data)
        assert case['expected'][3]['size'] == len(data)
    cases += complete + stopped
checked = []
for index, case in enumerate(cases):
    result = case['result']
    assert result['verified'] and result['partial'] and result['directoryRebuilt'] and not result['outputEncrypted']
    assert any(e['name'] is None and e['status'] == 'unknown' for e in result['entryResults'])
    if 'diagnosis' in case:
        report = case['diagnosis']
        assert report['status'] == 'directory_lost' and report['canRepair'] and not report['integrityTested']
        assert not report['totalUncompressedSizeKnown']
    for source in case['sources']:
        assert sha(Path(source['path']).read_bytes()) == source['sha256']
    archive_path = Path(case['output'])
    expected = case['expected']
    assert result['recoveredFiles'] == sum(not e['directory'] for e in expected)
    assert result['recoveredDirectories'] == sum(e['directory'] for e in expected)
    assert set(result['recoveredEntries']) == {e['name'] for e in expected if not e['directory']}
    raw=archive_path.read_bytes()
    with zipfile.ZipFile(archive_path) as archive:
        assert archive.testzip() is None
        assert set(archive.namelist()) == {e['name'] for e in expected}
        for entry in expected:
            member = archive.getinfo(entry['name'])
            assert member.is_dir() == entry['directory']
            assert list(member.date_time)==entry['dos']
            clock,date=struct.unpack_from('<HH',raw,member.header_offset+10)
            assert [1980+(date>>9),(date>>5)&15,date&31,clock>>11,(clock>>5)&63,(clock&31)*2]==entry['dos']
            n,x=struct.unpack_from('<HH',raw,member.header_offset+26)
            local=raw[member.header_offset+30+n:member.header_offset+30+n+x]
            expected_time=[] if entry['utc'] is None else [b'\x01'+struct.pack('<I',entry['utc'])]
            assert utc_fields(local)==utc_fields(member.extra)==expected_time
            content = archive.read(member)
            assert len(content) == entry['size'] and sha(content) == entry['sha256']
    destination=Path(case['nativeDestination'])
    actual={p.relative_to(destination).as_posix():p for p in destination.rglob('*')}
    assert set(actual)=={e['name'].rstrip('/') for e in expected}
    for e in expected:
        path=actual[e['name'].rstrip('/')]
        assert path.is_dir()==e['directory']
        if not e['directory']: assert len(path.read_bytes())==e['size'] and sha(path.read_bytes())==e['sha256']
        assert path.stat().st_mtime_ns==seconds(e)*10**9,path
    external(archive_path, expected, str(index))
    checked.append({'variant': case['variant'], 'entries': len(expected), 'files': result['recoveredFiles'],
                    'partial': True, 'unknownTotalRetained': True, 'originalUnchanged': True, 'externalReadback': True, 'nativeDatesAndContent': True})
failures = load(BASE / 'failures.json')
assert all(c['noNewOutput'] and c['originalUnchanged'] and c['stagingCleaned'] for c in failures)
assert all(c['missingMiddleRejected'] for c in load(BASE / 'numeric.json'))
receipt = {'version': '1.10.4' if multi else '1.7.38', 'passed': True, 'frozenSources': len(producer['sources']), 'structuralControls': len(producer['cases']),
           'recoveredArchives': len(cases), 'recoveredEntries': sum(c['entries'] for c in checked),
           'externalReadbacks': len(cases), 'knownSourceWarnings': source_warnings, 'controlledStops': len(load(BASE / 'stops.json')) + (len(stopped) if multi else 0),
           'noPublicationCases': len(failures), 'checks': checked}
(BASE / ('verified-1104.json' if multi else 'verified.json')).write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps({k: v for k, v in receipt.items() if k != 'checks'}))
