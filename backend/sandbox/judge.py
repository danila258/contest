import json

from . import docker


def decode(data):
    return data.decode(errors="replace").replace("\x00", "�")


def judge(item, payload, mode, heartbeat):
    docker.ready()
    files = payload["files"]
    stages = []
    passed = True
    personal = mode == "run"
    unit = item["mode"] == "unit" and not personal
    checks = item["checks"] if mode == "grade" else {}
    cases = [{"input": payload["stdin"]}] if personal else item["cases"] or [{}]

    def stage(name, operation, data, severity="block", expected=None):
        nonlocal passed
        heartbeat("compiling" if not stages else "checking")
        verdict, out, err = docker.execute(operation, data)
        log = {"stderr": decode(err)}
        if operation not in ("compile", "sanitize"):
            log["stdout"] = decode(out)
        if expected is not None:
            log["expected"] = expected
            if verdict == "ok" and out.split() != expected.encode().split():
                verdict = "wrong_answer"
        if verdict != "ok" and severity == "block":
            passed = False
        stages.append(
            {"name": name, "verdict": verdict, "log": log | {"severity": severity}}
        )
        return out if verdict == "ok" else None

    editable = {k: v for k, v in files.items() if not unit or k != "main.cpp"}

    def build_and_test(dynamic):
        operation = "sanitize" if dynamic else "compile"
        severity = checks["dynamic"] if dynamic else "block"
        app = None
        for index, case in enumerate(cases):
            if unit or app is None:
                sources = editable | ({"test.cpp": case["code"]} if unit else {})
                app = stage(
                    operation, operation, json.dumps(sources).encode(), severity
                )
                if app is None:
                    return
            if not personal and item["mode"] == "none" and not dynamic:
                return
            data = str(len(app)).encode() + b"\n" + app + case.get("input", "").encode()
            stage(
                ("dynamic" if dynamic else "test") + f" {index + 1}",
                "run",
                data,
                severity,
                None if dynamic else case.get("output"),
            )

    build_and_test(False)
    if stages[0]["verdict"] == "ok":
        for key in ("format", "static"):
            if checks.get(key, "off") != "off":
                stage(key, key, json.dumps(editable).encode(), checks[key])
        if checks.get("dynamic", "off") != "off":
            build_and_test(True)
    return passed, stages
