"""Smoke test a locally built preview on a private Windows desktop."""
import ctypes as c
from ctypes import wintypes as w
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import winreg

from private_desktop import run_isolated, user


def private_windows():
    # Only enumerate the test desktop. Never address existing app windows.
    user.GetThreadDesktop.restype = w.HANDLE
    desktop = user.GetThreadDesktop(c.windll.kernel32.GetCurrentThreadId())
    name = c.create_unicode_buffer(150)
    size = w.DWORD()
    if not user.GetUserObjectInformationW(w.HANDLE(desktop), 2, name, c.sizeof(name), c.byref(size)):
        raise c.WinError(c.get_last_error())
    if not name.value.startswith("LongTest-") or name.value != os.environ["LONG_PRIVATE_DESKTOP"]:
        raise RuntimeError("Test desktop was not isolated")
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


def smoke_test(package):
    visible = private_windows()
    before = installed_snapshot()
    children = []
    seven = Path.cwd() / "src-tauri/resources/archive-engine/7z.exe"
    work = Path(tempfile.mkdtemp(dir=package.parent, prefix="live-"))
    print("Private test data:", work, flush=True)

    def start(folder):
        with (folder / "stderr.log").open("ab") as log:
            child = subprocess.Popen([str(folder / "Long解压.exe")], cwd=work, stdout=subprocess.DEVNULL, stderr=log)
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
        raise RuntimeError(f"Startup failed, inspect {folder / 'stderr.log'}")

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
        first, second = [work / name / "Long-Decompress-Preview" for name in ["副本 一", "副本 二"]]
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
        subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
            "$ErrorActionPreference='Stop'; "
            "$rows = Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\"; "
            "if ($rows | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:LONG_TEST_HOME) }) { "
            " Start-Sleep -Seconds 3; "
            " if (Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" | "
            " Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:LONG_TEST_HOME) }) { exit 2 } }"],
            creationflags=subprocess.CREATE_NO_WINDOW, env={**os.environ, "LONG_TEST_HOME":str(work)}, check=True)
        assert before == installed_snapshot(), "Installed data or associations changed during the test"
        print("Two copies, same-copy forwarding, exit, directory move and registry snapshot passed")
    finally:
        for child in children:
            if child.poll() is None:
                child.kill()
                child.wait(5)


if __name__ == "__main__":
    package = Path(sys.argv[1]).resolve(strict=True)
    root = Path(__file__).resolve().parents[1] / "test-results"
    if not package.is_relative_to(root) or not package.name.endswith("_portable-preview_x64.zip"):
        raise ValueError("Expected a local portable preview from scripts/build-portable-preview.mjs")
    if "--child" in sys.argv:
        smoke_test(package)
    else:
        sys.exit(run_isolated([sys.executable, "-B", "-X", "utf8", str(Path(__file__).resolve()), str(package), "--child"]))
