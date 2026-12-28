"""Smoke test a locally built portable package on a private Windows desktop."""
import argparse
import ctypes as c
from ctypes import wintypes as w
import hashlib
import os
from pathlib import Path
import shutil
import sqlite3
import stat
import subprocess
import sys
import tempfile
import time
import winreg

from private_desktop import run_isolated, user


def test_windows(coexist):
    # Local runs always use an isolated desktop. On the disposable CI runner
    # both editions must share the same interactive desktop, like a normal
    # user session. Only address windows belonging to the test child PID.
    user.GetThreadDesktop.restype = w.HANDLE
    desktop = user.GetThreadDesktop(c.windll.kernel32.GetCurrentThreadId())
    name = c.create_unicode_buffer(150)
    size = w.DWORD()
    if not user.GetUserObjectInformationW(w.HANDLE(desktop), 2, name, c.sizeof(name), c.byref(size)):
        raise c.WinError(c.get_last_error())
    if not coexist and (not name.value.startswith("LongTest-") or name.value != os.environ["LONG_PRIVATE_DESKTOP"]):
        raise RuntimeError("Test desktop was not isolated")
    print("Test desktop:", name.value, flush=True)
    callback = c.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
    user.EnumDesktopWindows.argtypes = [w.HANDLE, callback, w.LPARAM]
    user.GetWindowThreadProcessId.argtypes = [w.HWND, c.POINTER(w.DWORD)]
    user.PostMessageW.argtypes = [w.HWND, w.UINT, w.WPARAM, w.LPARAM]
    user.IsWindowVisible.argtypes = [w.HWND]

    def visible(child):
        handles = []

        @callback
        def inspect(hwnd, unused):
            pid = w.DWORD()
            user.GetWindowThreadProcessId(hwnd, c.byref(pid))
            if pid.value == child.pid and user.IsWindowVisible(hwnd):
                title = c.create_unicode_buffer(128)
                user.GetWindowTextW(w.HWND(hwnd), title, len(title))
                if "Long" in title.value:
                    handles.append(hwnd)
            return True

        user.EnumDesktopWindows(desktop, inspect, 0)
        return handles

    return visible


def installed_snapshot():
    def read(path, name):
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Software\\" + path) as key:
                return winreg.QueryValueEx(key, name)
        except FileNotFoundError:
            return None

    snapshot = [
        read(r"Microsoft\Windows\CurrentVersion\Run", "Long解压"),
        read("RegisteredApplications", "LongDecompress"),
    ]
    for verb in ("", "QuickPack", "QuickExtract"):
        snapshot.append(read(r"Classes\*\shell\LongDecompressNative" + verb, "ExplorerCommandHandler"))
    for var, folder in [("APPDATA", "LongDecompress"), ("APPDATA", "com.longcompress.assistant"),
                        ("LOCALAPPDATA", "com.longcompress.assistant")]:
        path = Path(os.environ[var]) / folder
        top_files = sorted((x.name, x.stat().st_mtime_ns) for x in path.glob("*") if x.is_file())
        snapshot.append((path.exists(), top_files))
    return snapshot


def assert_released(work):
    subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
        "$ErrorActionPreference='Stop'; "
        "$rows = Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\"; "
        "if ($rows | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:LONG_TEST_HOME) }) { "
        " Start-Sleep -Seconds 3; "
        " if (Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" | "
        " Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:LONG_TEST_HOME) }) { exit 2 } }"],
        creationflags=subprocess.CREATE_NO_WINDOW, env={**os.environ, "LONG_TEST_HOME":str(work)}, check=True)


def expect_error_dialog(start, visible, folder):
    child = start(folder)
    until = time.monotonic() + 10
    handles = []
    while time.monotonic() < until and child.poll() is None:
        handles = visible(child)
        if handles:
            break
        time.sleep(0.1)
    assert len(handles) == 1, "Missing startup error"
    kind = c.create_unicode_buffer(128)
    user.GetClassNameW(w.HWND(handles[0]), kind, len(kind))
    assert kind.value == "#32770", "Expected a native error dialog"
    assert user.PostMessageW(handles[0], 0x0010, 0, 0)
    assert child.wait(timeout=8) == 0


def read_only_test(folder, start, visible):
    # The caller just extracted this disposable copy. Never change inherited
    # permissions or touch an existing Data directory.
    data = folder / "Data"
    data.mkdir()
    command = ["icacls.exe", str(data)]
    def acl(*args):
        subprocess.run([*command, *args], check=True, stdout=subprocess.DEVNULL,
                       creationflags=subprocess.CREATE_NO_WINDOW)
    # Deny create-file and create-directory only on this empty directory.
    acl("/deny", "*S-1-1-0:(WD,AD)")
    try:
        expect_error_dialog(start, visible, folder)
        assert not any(data.iterdir()), "Files created in the read-only data directory"
    finally:
        acl("/remove:d", "*S-1-1-0")
    print("Blocked writes before startup, restored permissions on test copy", flush=True)


def upgrade_test(previous, folder, package, seven, start, visible, launch, close):
    # Only use test fixtures. The old executable and profile are never
    # launched or edited, even if a previous preview had an exit failure.
    folder.mkdir(parents=True)
    data = folder / "Data"
    data.mkdir()
    db = data / "data.db"
    exe = folder / "Long解压.exe"
    shutil.copyfile(previous / exe.name, exe)
    shutil.copyfile(previous / "Data" / "data.db", db)
    old = hashlib.sha256(exe.read_bytes()).digest()
    marker = os.urandom(16).hex()
    with sqlite3.connect(db) as con:
        con.execute("INSERT INTO application_settings(id, key, value, category, created_at, updated_at) "
                    "VALUES (?, 'portable_upgrade_probe', ?, 'test', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
                    (marker, marker))
    con.close()
    sample = data / "app-settings" / "保留测试.json"
    sample.parent.mkdir()
    sample.write_text('"' + marker + '"', encoding="utf-8")
    before = db.read_bytes()
    subprocess.run([seven, "x", package, "-aoa", "-o" + str(folder.parent)],
                   check=True, stdout=subprocess.DEVNULL)
    assert hashlib.sha256(exe.read_bytes()).digest() != old, "Use two different builds"
    assert db.read_bytes() == before
    assert not (data / "WebView2").exists()

    # A copied database may still be read-only even though Data is writable.
    db.chmod(stat.S_IREAD)
    try:
        expect_error_dialog(start, visible, folder)
        assert not (data / "WebView2").exists()
        assert db.read_bytes() == before
        print("Read-only database blocked before opening WebView2, bytes unchanged", flush=True)
    finally:
        db.chmod(stat.S_IREAD | stat.S_IWRITE)

    running = launch(folder)
    assert start(folder).wait(timeout=8) == 0 and running.poll() is None
    close(running, folder)
    with sqlite3.connect(db.as_uri() + "?mode=ro", uri=True) as con:
        assert con.execute("PRAGMA quick_check").fetchone() == ("ok",)
        assert con.execute("SELECT value FROM application_settings WHERE id=?", (marker,)).fetchone() == (marker,)
    con.close()
    assert sample.read_text(encoding="utf-8") == '"' + marker + '"'
    assert "Failed to initialize database" not in (folder / "stderr.log").read_text(errors="replace")
    print("Replaced program, preserved previous database setting and local file after reopening", flush=True)

    # Only move copies of our test data. No drive mapping and no real USB
    # volume required when TEMP and the repository are on separate drives.
    if Path(tempfile.gettempdir()).drive.lower() != folder.drive.lower():
        assert_released(folder)
        with tempfile.TemporaryDirectory(prefix="LongPortable-") as scratch:
            relocated = Path(scratch) / "换盘 测试"
            shutil.copytree(folder, relocated)
            # Only the new location should receive window state on shutdown.
            (relocated / "Data/window-state.json").rename(relocated / "Data/old-window-state.json")
            original = db.read_bytes()
            close(launch(relocated), relocated)
            assert_released(relocated)
            assert (relocated / "Data/window-state.json").exists() and db.read_bytes() == original
            copy = relocated / "Data/data.db"
            with sqlite3.connect(copy.as_uri() + "?mode=ro", uri=True) as con:
                assert con.execute("SELECT value FROM application_settings WHERE id=?", (marker,)).fetchone() == (marker,)
            con.close()
            print(f"Reopened on {relocated.drive} after copying from {folder.drive}, original unchanged")
    else:
        print("Skipped drive-letter test: TEMP is on the same drive as the test package")


def smoke_test(package, previous, coexist, read_only):
    if coexist and (os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted" or not os.environ.get("GITHUB_ACTIONS")):
        raise RuntimeError("Use the disposable Windows upgrade job for the coexistence test")
    visible = test_windows(coexist)
    before = installed_snapshot()
    children = []
    seven = Path.cwd() / "src-tauri/resources/archive-engine/7z.exe"
    work = Path(tempfile.mkdtemp(dir=package.parent, prefix="live-"))
    print("Private test data:", work, flush=True)

    def start(folder):
        with (folder / "stderr.log").open("ab") as log:
            child = subprocess.Popen([str(folder / "Long解压.exe")], cwd=work, stdout=subprocess.DEVNULL,
                                     stderr=log, env={**os.environ, "RUST_BACKTRACE":"1"})
        children.append(child)
        return child

    def launch(folder):
        child = start(folder)
        until = time.monotonic() + 22
        while time.monotonic() < until and child.poll() is None:
            if (visible(child) and (folder / "Data/data.db").is_file()
                    and any((folder / "Data/WebView2").glob("*"))):
                return child
            time.sleep(0.25)
        data = folder / "Data"
        print("Created data entries:", [entry.name for entry in data.glob("*")], flush=True)
        if coexist:
            print((folder / "stderr.log").read_text(encoding="utf8", errors="replace")[-1200:], flush=True)
        code = f"{child.returncode & 0xffffffff:#x}" if child.returncode is not None else "timeout"
        raise RuntimeError(f"Startup failed ({code}), inspect {folder / 'stderr.log'}")

    def close(child, folder):
        handles = visible(child)
        assert len(handles) == 1 and child.poll() is None
        if not user.PostMessageW(handles[0], 0x0010, 0, 0):  # WM_CLOSE
            raise c.WinError(c.get_last_error())
        if child.wait(timeout=14) != 0:
            raise RuntimeError(f"Exit failed ({child.returncode:#x}), inspect {folder / 'stderr.log'}")
        assert (folder / "Data/window-state.json").exists()
        print("Normal close:", child.pid, flush=True)

    try:
        if coexist or read_only:
            folder = work / "Long-Decompress-Portable"
            subprocess.run([seven, "x", package, "-o" + str(work)], check=True, stdout=subprocess.DEVNULL)
            if read_only:
                read_only_test(folder, start, visible)
            child = launch(folder)
            assert start(folder).wait(timeout=8) == 0
            close(child, folder)
            # The upgrade job seeded this row only in the installed library.
            with sqlite3.connect((folder / "Data/data.db").as_uri() + "?mode=ro", uri=True) as con:
                assert con.execute("SELECT COUNT(*) FROM archive_library_entries WHERE source_id='previous'").fetchone() == (0,)
            con.close()
        elif previous:
            upgrade_test(previous, work / "升级 副本" / "Long-Decompress-Portable",
                         package, seven, start, visible, launch, close)
        else:
            first, second = [work / name / "Long-Decompress-Portable" for name in ["副本 一", "副本 二"]]
            for folder in [first, second]:
                subprocess.run([seven, "x", package, "-o" + str(folder.parent)], check=True, stdout=subprocess.DEVNULL)
                assert not (folder / "Data").exists()
            a = launch(first)
            b = launch(second)
            assert not (work / "Data").exists()
            assert start(first).wait(timeout=8) == 0
            assert a.poll() is None and b.poll() is None
            close(a, first)
            close(b, second)
            moved = work / "改名后 目录"
            # The browser may still be flushing its own files just after the
            # parent exits. Check when the profile can actually be moved.
            closed = time.monotonic()
            while True:
                try:
                    first.rename(moved)
                    break
                except PermissionError:
                    if time.monotonic() - closed >= 5:
                        raise
                    time.sleep(0.1)
            print(f"Directory released after {time.monotonic() - closed:.2f}s", flush=True)
            close(launch(moved), moved)
        assert_released(work)
        after = installed_snapshot()
        # A live installed app can update its own cache timestamps. Check its
        # actual database row in the parent upgrade test instead.
        if coexist:
            assert before[:5] == after[:5], "Installed registry changed"
        else:
            assert before == after, "Installed data or associations changed during the test"
        print("No leftover WebView2, installation checks passed")
    finally:
        for child in children:
            if child.poll() is None:
                child.kill()
                child.wait(5)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("package", type=Path)
    parser.add_argument("--upgrade-from", type=Path, help="Closed previous test directory under test-results")
    parser.add_argument("--read-only", action="store_true", help="Test a new copy with a non-writable Data directory on NTFS")
    parser.add_argument("--coexist", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--child", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    package = args.package.resolve(strict=True)
    root = Path(__file__).resolve().parents[1] / "test-results"
    if not package.is_relative_to(root) or not package.name.endswith("_portable_x64.zip"):
        raise ValueError("Expected a local portable package from scripts/build-portable.mjs")
    previous = args.upgrade_from.resolve(strict=True) if args.upgrade_from else None
    if previous and (not previous.is_relative_to(root) or previous.name not in ("Long-Decompress-Portable", "Long-Decompress-Preview")
                     or not (previous / "Data/data.db").resolve(strict=True).is_relative_to(root)):
        raise ValueError("Expected a local portable test directory")
    if args.child or args.coexist:
        smoke_test(package, previous, args.coexist, args.read_only)
    else:
        command = [sys.executable, "-B", "-X", "utf8", str(Path(__file__).resolve()), str(package), "--child"]
        if args.read_only:
            command.append("--read-only")
        if previous:
            command.extend(["--upgrade-from", str(previous)])
        sys.exit(run_isolated(command))
