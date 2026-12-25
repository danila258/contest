import json
import os

import pytest

from backend.sandbox import docker
from backend.sandbox.judge import judge


def task(**checks):
    return {
        "mode": "stdout",
        "cases": [{"input": "1", "output": "2 3"}],
        "checks": checks,
    }


def run(item, source, mode="grade"):
    files = {"main.cpp": source} if isinstance(source, str) else source
    return judge(item, {"files": files, "stdin": "1"}, mode, lambda _: None)


def test_fail_closed(monkeypatch):
    monkeypatch.setattr(docker.subprocess, "check_output", lambda *a, **kw: b"")
    monkeypatch.setattr(
        docker, "execute", lambda *_: pytest.fail("unexpected execution")
    )
    with pytest.raises(docker.Unavailable):
        run(task(), "int main(){}")


def test_unit_and_severity(monkeypatch):
    calls = []

    def execute(op, data):
        calls.append((op, data))
        if op == "format":
            return "error", b"", b"format"
        return "ok", b"2\n 3\t", b""

    monkeypatch.setattr(docker, "ready", lambda: None)
    monkeypatch.setattr(docker, "execute", execute)
    assert run(task(format="warn"), "code")[0]
    assert not run(task(format="block"), "code")[0]
    unit = {"mode": "unit", "cases": [{"code": "teacher"}], "checks": {}}
    files = {
        "main.cpp": "student",
        "task_name.cpp": "solution",
        "task_name.h": "header",
    }
    assert run(unit, files)[0]
    inputs = json.loads(calls[-2][1])
    assert inputs["test.cpp"] == "teacher" and "main.cpp" not in inputs
    run(unit, files, "run")
    assert json.loads(calls[-2][1]) == files


sandbox = pytest.mark.skipif(
    os.getenv("RUN_GVISOR") != "1", reason="Requires dedicated runsc host"
)


@sandbox
@pytest.mark.parametrize(
    ("code", "expected"),
    [
        ('#include <cstdio>\nint main(){puts("2  3");}', "ok"),
        ("int main(){}", "wrong_answer"),
        ("broken", "error"),
        ("int main(){volatile int i=0;while(!i){}}", "timeout"),
        (
            "int main(){volatile char *p=new char[512ul<<20];for(long i=0;i<512ul<<20;i+=4096)p[i]=1;}",
            "memory_limit",
        ),
    ],
)
def test_execution(code, expected):
    passed, stages = run(task(), code)
    assert stages[-1]["verdict"] == expected
    assert passed == (expected == "ok")


@sandbox
def test_checks():
    assert not run(task(format="block"), '#include <cstdio>\nint main(){puts("2 3");}')[
        0
    ]
    assert not run(
        {"mode": "none", "cases": [], "checks": {"static": "block"}},
        "int main(){int unused;}",
    )[0]
    assert not run(
        {"mode": "none", "cases": [], "checks": {"dynamic": "block"}},
        "int main(){volatile int n=2147483647;return n+1;}",
    )[0]
    unit = {
        "mode": "unit",
        "cases": [{"code": '#include "task_name.h"\nint main(){return square(3)!=9;}'}],
        "checks": {},
    }
    assert run(
        unit,
        {
            "main.cpp": "invalid",
            "task_name.h": "int square(int);",
            "task_name.cpp": "int square(int x){return x*x;}",
        },
    )[0]


@sandbox
def test_isolation():
    assert run(
        task(),
        """#include <unistd.h>
#include <cstdio>
#include <net/if.h>
int main(){return !getuid() || access("/",W_OK)==0 || if_nametoindex("eth0") || access("/var/run/docker.sock",F_OK)==0;}""",
        "run",
    )[0]
