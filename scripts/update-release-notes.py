"""Publish plain text to the website and game without replacing either installer.

Run on the web host with the UTF-8 notice on stdin. The first line is the
launcher summary. Use the same directory and lock as the client publisher.
"""
import argparse
import fcntl
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile


def update(root, version, message):
    message = message.strip()
    if not message or len(message.encode("utf-16-le")) // 2 > 2000:
        raise ValueError("Expected 1 to 2000 characters of plain text")
    with (root / ".publish.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        files = {}
        for platform in ("android", "windows"):
            path = root / f"manifest-{platform}.json"
            data = json.loads(path.read_text(encoding="utf-8-sig"))
            if data["platform"] != platform or data["version"] != version:
                raise ValueError(f"{platform} is not on {version}")
            data["releaseNotes"] = message
            files[path] = data
        backup = Path(tempfile.mkdtemp(prefix=".notes-", dir=root))
        for path, data in files.items():
            shutil.copy2(path, backup / path.name)
            staged = backup / (path.name + ".new")
            staged.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
            shutil.copymode(path, staged)
        applied = []
        try:
            for path in files:
                os.replace(backup / (path.name + ".new"), path)
                applied.append(path)
        except OSError:
            for path in reversed(applied):
                os.replace(backup / path.name, path)
            raise
        print("Previous manifests saved in", backup)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("version")
    parser.add_argument("--root", type=Path, default=Path("/home/website/client-updates"))
    args = parser.parse_args()
    update(args.root, args.version, sys.stdin.buffer.read(8193).decode("utf-8-sig"))
