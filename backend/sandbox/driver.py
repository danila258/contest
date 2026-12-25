"""Runs only inside the disposable toolchain image."""

import json
import os
import subprocess
import sys
from pathlib import Path

mode = sys.argv[1]
if mode == "run":
    stream = sys.stdin.buffer
    size = int(stream.readline())
    Path("app").write_bytes(stream.read(size))
    Path("app").chmod(0o700)
    # Buffered reads may have consumed part of stdin.
    with open("input", "w+b") as data:
        data.write(stream.read())
        data.seek(0)
        # Reserve Docker CLI launch errors for infrastructure retries.
        code = subprocess.call(["./app"], stdin=data)
        if code < 0:
            sys.exit(128 - code)
        sys.exit(1 if code in (125, 126, 127) else code)
files = json.load(sys.stdin)
for name, source in files.items():
    if name not in ("main.cpp", "task_name.cpp", "task_name.h", "test.cpp"):
        sys.exit(125)
    Path(name).write_text(source)
flags = ["-std=c++20", "-O2", "-Wall", "-Wextra"]
cpp = [n for n in files if n.endswith(".cpp")]
if mode == "format":
    os.execvp(
        "clang-format-14",
        ["clang-format-14", "--style=LLVM", "--dry-run", "--Werror", *files],
    )
if mode == "static":
    os.execvp(
        "clang-tidy-14",
        [
            "clang-tidy-14",
            "-checks=-*,clang-diagnostic-*,bugprone-*",
            "-warnings-as-errors=*",
            *cpp,
            "--",
            *flags,
        ],
    )
if mode == "sanitize":
    flags += ["-fsanitize=address,undefined", "-fno-sanitize-recover=all"]
code = subprocess.call(["clang++-14", *flags, *cpp, "-o", "app"], stdout=sys.stderr)
if code:
    sys.exit(1)
sys.stdout.buffer.write(Path("app").read_bytes())
