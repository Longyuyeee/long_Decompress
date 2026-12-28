"""Run isolated Windows integration tests without switching the user's desktop."""

import ctypes as c
from ctypes import wintypes as w
import msvcrt
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import uuid


class StartupInfo(c.Structure):
    _fields_ = [
        ("cb", w.DWORD), ("reserved", w.LPWSTR), ("desktop", w.LPWSTR), ("title", w.LPWSTR),
        *[(key, w.DWORD) for key in "x y width height cols rows fill flags".split()],
        ("show", w.WORD), ("size", w.WORD), ("reserved2", c.c_void_p),
        ("stdin", w.HANDLE), ("stdout", w.HANDLE), ("stderr", w.HANDLE),
    ]


class ProcessInfo(c.Structure):
    _fields_ = [("process", w.HANDLE), ("thread", w.HANDLE), ("pid", w.DWORD), ("tid", w.DWORD)]


user = c.WinDLL("user32", use_last_error=True)
kernel = c.WinDLL("kernel32", use_last_error=True)
user.CreateDesktopW.argtypes = [w.LPCWSTR, c.c_void_p, c.c_void_p, w.DWORD, w.DWORD, c.c_void_p]
user.CreateDesktopW.restype = w.HANDLE
user.CloseDesktop.argtypes = [w.HANDLE]
kernel.CreateProcessW.argtypes = [
    w.LPCWSTR, w.LPWSTR, c.c_void_p, c.c_void_p, w.BOOL, w.DWORD, c.c_void_p,
    w.LPCWSTR, c.POINTER(StartupInfo), c.POINTER(ProcessInfo),
]
kernel.WaitForSingleObject.argtypes = [w.HANDLE, w.DWORD]
kernel.GetExitCodeProcess.argtypes = [w.HANDLE, c.POINTER(w.DWORD)]
kernel.CloseHandle.argtypes = [w.HANDLE]


def run_isolated(args):
    root = Path(__file__).resolve().parents[1]
    output = root / "test-results"
    output.mkdir(exist_ok=True)
    name = "LongTest-" + uuid.uuid4().hex
    desktop = user.CreateDesktopW(name, None, None, 0, 0x10000000, None)
    if not desktop:
        raise c.WinError(c.get_last_error())
    try:
        with tempfile.NamedTemporaryFile(dir=output, suffix=".log", delete=False) as log, open(os.devnull, "rb") as null:
            print("Isolated desktop log:", log.name, flush=True)
            stdin, stdout = (msvcrt.get_osfhandle(stream.fileno()) for stream in (null, log))
            for handle in (stdin, stdout):
                os.set_handle_inheritable(handle, True)
            startup = StartupInfo(cb=c.sizeof(StartupInfo), desktop=name,
                                  flags=subprocess.STARTF_USESTDHANDLES | subprocess.STARTF_USESHOWWINDOW,
                                  show=0, stdin=stdin, stdout=stdout, stderr=stdout)
            process = ProcessInfo()
            command = c.create_unicode_buffer(subprocess.list2cmdline(args))
            os.environ["LONG_PRIVATE_DESKTOP"] = name
            if not kernel.CreateProcessW(args[0], command, None, None, True, subprocess.CREATE_NO_WINDOW,
                                         None, str(root), c.byref(startup), c.byref(process)):
                raise c.WinError(c.get_last_error())
            kernel.CloseHandle(process.thread)
            try:
                code = w.DWORD()
                if kernel.WaitForSingleObject(process.process, 0xffffffff) != 0:
                    raise c.WinError(c.get_last_error())
                if not kernel.GetExitCodeProcess(process.process, c.byref(code)):
                    raise c.WinError(c.get_last_error())
            finally:
                kernel.CloseHandle(process.process)
        print(Path(log.name).read_text(encoding="utf-8", errors="replace")[-2600:])
        return code.value
    finally:
        user.CloseDesktop(desktop)


if __name__ == "__main__":
    node = shutil.which("node")
    if not node:
        raise RuntimeError("Node.js is required")
    command = [node, "scripts/test-roadmap-desktop.mjs", "--optimized", "--only=tray-wake"]
    if "--built" in sys.argv:
        command.append("--built")
    sys.exit(run_isolated(command))
