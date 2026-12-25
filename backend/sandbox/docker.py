"""No fallback runtime. Inputs and artifacts cross the boundary only via pipes."""

import os
import selectors
import subprocess
import time
from uuid import uuid4

IMAGE = os.getenv("JUDGE_IMAGE", "contest-clang:14")
LIMIT = 1024**2


class Unavailable(Exception):
    pass


def ready():
    try:
        for args in (
            ["info", "--format", '{{if index .Runtimes "runsc"}}ok{{end}}'],
            ["image", "inspect", "--format", "ok", IMAGE],
        ):
            if (
                subprocess.check_output(
                    ["docker", *args], stderr=subprocess.DEVNULL, timeout=10
                ).strip()
                != b"ok"
            ):
                raise Unavailable()
    except (OSError, subprocess.SubprocessError) as e:
        raise Unavailable() from e


def execute(mode, payload):
    name = "contest-" + uuid4().hex
    run = mode == "run"
    memory = "256m" if run else "1g"
    args = [
        "docker",
        "run",
        "--rm",
        "--name",
        name,
        "--runtime=runsc",
        "--pull=never",
        "--network=none",
        "--read-only",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        "--user=65534:65534",
        "--tmpfs=/work:rw,exec,nosuid,nodev,size=128m,mode=1777",
        "--ipc=none",
        "--pids-limit=64",
        "--cpus=1",
        "--memory=" + memory,
        "--memory-swap=" + memory,
        "--log-driver=none",
        "-i",
        IMAGE,
        mode,
    ]
    proc = subprocess.Popen(
        args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE
    )
    try:
        return communicate(
            proc, payload, 3 if run else 30, mode in ("compile", "sanitize")
        )
    finally:
        if proc.poll() is None:
            proc.kill()
        proc.wait()
        subprocess.run(
            ["docker", "rm", "-f", name],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=10,
        )
        for pipe in (proc.stdin, proc.stdout, proc.stderr):
            pipe.close()


def communicate(proc, payload, seconds, binary):
    out, err = bytearray(), bytearray()
    end = time.monotonic() + seconds
    verdict = None
    with selectors.DefaultSelector() as selector:
        selector.register(proc.stdout, selectors.EVENT_READ, out)
        selector.register(proc.stderr, selectors.EVENT_READ, err)
        selector.register(proc.stdin, selectors.EVENT_WRITE)
        view = memoryview(payload)
        while selector.get_map() and not verdict:
            left = end - time.monotonic()
            if left <= 0:
                verdict = "timeout"
                break
            for key, _ in selector.select(left):
                if key.data is None:
                    try:
                        view = view[os.write(key.fd, view[:4096]) :]
                    except BrokenPipeError:
                        view = b""
                    if not view:
                        selector.unregister(key.fileobj)
                        proc.stdin.close()
                else:
                    chunk = os.read(key.fd, 65536)
                    if not chunk:
                        selector.unregister(key.fileobj)
                        continue
                    if (
                        len(err) + (0 if binary else len(out)) + len(chunk) > LIMIT
                        and (not binary or key.data is err)
                        or binary
                        and len(out) + len(chunk) > 128 * LIMIT
                    ):
                        verdict = "output_limit"
                        break
                    key.data.extend(chunk)
    if verdict is None:
        try:
            code = proc.wait(timeout=max(0, end - time.monotonic()))
        except subprocess.TimeoutExpired:
            verdict = "timeout"
        else:
            if code in (125, 126, 127) or (
                code != 0 and err.startswith(b"docker:") and binary
            ):
                raise Unavailable()
            verdict = "ok" if not code else "memory_limit" if code == 137 else "error"
    return verdict, bytes(out), bytes(err)
