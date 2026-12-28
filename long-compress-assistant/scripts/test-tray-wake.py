"""Measure isolated desktop restores with the optimized desktop-e2e binary."""
import shutil
import sys

from private_desktop import run_isolated


if __name__ == "__main__":
    node = shutil.which("node")
    if not node:
        raise RuntimeError("Node.js is required")
    command = [node, "scripts/test-roadmap-desktop.mjs", "--optimized", "--only=tray-wake"]
    if "--built" in sys.argv:
        command.append("--built")
    sys.exit(run_isolated(command))
