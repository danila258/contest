from datetime import timedelta
from pathlib import Path

import pytest

from backend.db import now
from backend.worker import expiry, judge

quiz = {
    "kind": "quiz",
    "title": "Test",
    "shuffle": False,
    "questions": [
        {
            "prompt": "1?",
            "answers": [
                {"text": "1", "correct": True},
                {"text": "2", "correct": False},
            ],
        }
    ],
}
program = {
    "kind": "program",
    "mode": "stdout",
    "title": "Code",
    "prompt": "Solve",
    "cases": [{"input": "hidden", "output": "secret"}],
    "logs": True,
}


def work(api, course, items):
    body = {
        "subject": course,
        "title": "Lab",
        "opensAt": f"{api.year}-09-01T00:00",
        "dueAt": f"{api.year + 1}-08-31T23:59",
        "activities": items,
    }
    return api.call("teacher", "POST", "assignments", body)["id"], body


def test_accounts(api):
    c = api.call
    c(
        "admin",
        "PUT",
        "admin/users/" + api.ids["admin"] + "/status",
        {"active": False},
        409,
    )
    c("teacher", "GET", "admin/users", status=403)
    c("admin", "POST", "admin/groups", {"name": "A", "students": [api.ids["student"]]})
    assert api.ids["student"] in c("teacher", "GET", "groups?q=A")[0]["students"]
    c(
        "admin",
        "PUT",
        "admin/users/" + api.ids["other"] + "/password",
        {"password": "test-password"},
    )
    c("other", "GET", "auth/me", status=401)
    api.login("other")


@pytest.mark.parametrize("right", ["view", "edit", "review", "manage_access"])
def test_permissions(api, course, right):
    c = api.call
    path = f"subjects/{course}"
    wid, _ = work(api, course, [quiz])
    grant = {"uid": api.ids["other"], "rights": [right]}
    c("admin", "PUT", "admin/" + path + "/permissions", grant)
    c("other", "GET", path)
    c(
        "other",
        "POST",
        f"assignments/{wid}/copy",
        status=200 if right == "edit" else 403,
    )
    c("other", "GET", f"reviews?work={wid}", status=200 if right == "review" else 403)
    c("admin", "GET", f"reviews?work={wid}", status=403)
    c("other", "GET", path + "/access", status=200 if right == "manage_access" else 403)
    c(
        "other",
        "PUT",
        path + "/permissions",
        grant | {"rights": ["edit", "review"]},
        403,
    )
    c("other", "PUT", "admin/" + path + "/owner", {"uid": api.ids["other"]}, 403)
    other = c("teacher", "POST", "subjects", c("teacher", "GET", path)["data"])
    c("other", "GET", "subjects/" + other["id"], status=403)


def test_copy_and_freeze(api, course):
    c = api.call
    wid, body = work(api, course, [quiz])
    path = "assignments/" + wid
    token = c("teacher", "POST", path + "/lock")["token"]
    c("teacher", "POST", path + "/lock", status=409)
    c("student", "POST", "attempts/start/" + wid, status=409)
    c("teacher", "PUT", path + "?revision=1&token=" + token, body)
    start = c("student", "POST", "attempts/start/" + wid)
    mid = c("teacher", "GET", path)["data"]["activities"][0]["material"]
    c("other", "PUT", "quizzes/" + mid + "?revision=1", quiz, status=403)
    c("teacher", "PUT", "quizzes/" + mid + "?revision=1", quiz | {"title": "Updated"})
    assert c("student", "GET", path)["data"]["activities"][0]["title"] == "Test"
    assert c("second", "GET", path)["data"]["activities"][0]["title"] == "Updated"
    assert start["id"] == c("student", "POST", "attempts/start/" + wid)["id"]
    copied = c(
        "teacher",
        "POST",
        "subjects/" + course + "/copy",
        {
            "title": "Copy",
            "academicYear": f"{api.year + 1}/{api.year + 2}",
            "semesterNumber": 1,
        },
    )
    row = c("teacher", "GET", "assignments?subject_id=" + copied["id"])[0]
    assert row["data"]["activities"][0]["material"] == mid and row["data"][
        "dueAt"
    ].startswith(str(api.year + 2))
    assert not c("teacher", "GET", "reviews?work=" + row["id"])


def test_grading(api, course):
    c = api.call
    wid, _ = work(api, course, [quiz, program])
    sid = c("student", "POST", "attempts/start/" + wid)["id"]
    path = f"attempts/{sid}/activities/"
    c("student", "POST", path + "1", status=409)
    a = c("student", "POST", path + "0")
    data = {"revision": 1, "question": 0, "selected": [0]}
    c("student", "PUT", "attempts/" + a["id"] + "/draft", data)
    c("student", "PUT", "attempts/" + a["id"] + "/draft", data, 409)
    assert c("student", "POST", "submissions?attempt=" + a["id"])["passed"]
    b = c("student", "POST", path + "1")
    assert "secret" not in str(b)
    c("student", "POST", "events?kind=paste&attempt=" + b["id"])
    assert c("teacher", "GET", "events?sid=" + sid)
    personal = c("student", "POST", "runs?attempt=" + b["id"], {"stdin": "x"})
    judge.finish(judge.claim(), True, [])
    assert personal and c("student", "GET", "reviews/" + sid)["state"] == "started"
    sub = c("student", "POST", "submissions?attempt=" + b["id"])["id"]
    c("student", "POST", "submissions?attempt=" + b["id"], status=409)
    job = judge.claim()
    api.sql("update jobs set available=now() where submission=:s", s=sub)
    new = judge.claim()
    judge.finish(job, False, [])
    judge.finish(
        new, True, [{"name": "test", "verdict": "ok", "log": {"stdout": "secret"}}]
    )
    for suffix in ("", "/log"):
        p = "submissions/" + sub + suffix
        c("admin", "GET", p, status=403)
        c("second", "GET", p, status=403)
        assert "secret" not in str(c("student", "GET", p))
        assert "secret" in str(c("teacher", "GET", p))
    decision = {
        "decision": "approve",
        "generation": 2,
        "note": "private",
        "comment": "good",
    }
    assert c("teacher", "POST", "reviews/" + sid, decision)["state"] == "approved"
    assert "private" not in str(c("student", "GET", "reviews/" + sid))
    c(
        "teacher",
        "POST",
        f"reviews/{sid}/extra/0",
        {"deadline": (now() + timedelta(days=1)).isoformat()},
    )
    retry = c("student", "POST", path + "0")
    api.sql("update attempts set deadline=now() where id=:a", a=retry["id"])
    expiry.tick()
    assert c("student", "GET", "reviews/" + sid)["state"] == "started"
    c("student", "POST", path + "1", status=409)
    c("teacher", "POST", "reviews/" + sid, decision | {"generation": 3}, 409)


def test_pending_expiry(api, course, monkeypatch):
    c = api.call
    wid, _ = work(api, course, [program])
    sid = c("student", "POST", "attempts/start/" + wid)["id"]
    a = c("student", "POST", f"attempts/{sid}/activities/0")["id"]
    sub = c("student", "POST", "submissions?attempt=" + a)["id"]
    c(
        "student",
        "PUT",
        "attempts/" + a + "/draft",
        {"revision": 1, "files": {"main.cpp": "changed"}},
    )
    api.sql("update attempts set deadline=now() where id=:a", a=a)
    monkeypatch.setattr(judge, "judge", lambda *_: (_ for _ in ()).throw(OSError()))
    judge.once()
    assert c("student", "GET", "submissions/" + sub)["status"] == "infrastructure_error"
    api.sql("update jobs set available=now() where submission=:s", s=sub)
    judge.finish(judge.claim(), True, [])
    job = judge.claim()
    assert job and job["submission"] != sub
    judge.finish(job, False, [])
    assert c("student", "GET", "reviews/" + sid)["state"] == "started"


def test_subject_semester_limits(api, course):
    c = api.call
    path = f"subjects/{course}"
    original = c("teacher", "GET", path)
    data = original["data"] | {"semesterNumber": 9}
    c("teacher", "POST", "workspace/subjects", {"data": data})
    invalid = data | {"semesterNumber": 10}
    c("teacher", "POST", "workspace/subjects", {"data": invalid}, 422)
    c("teacher", "POST", path + "/copy", invalid, 422)
    c("teacher", "PUT", path + f"?revision={original['revision']}", invalid, 422)

    # A legacy semester may survive an unrelated edit, but cannot be reassigned.
    api.sql(
        """update subjects set data=jsonb_set(data, '{semesterNumber}', '12')
        where id=:sid""",
        sid=course,
    )
    old = c("teacher", "GET", path)
    changed = old["data"] | {"title": "Updated"}
    saved = c("teacher", "PUT", path + f"?revision={old['revision']}", changed)
    assert saved["data"]["semesterNumber"] == 12
    update = path + f"?revision={saved['revision']}"
    c("teacher", "PUT", update, invalid, 422)
    assert c("teacher", "PUT", update, data)["data"]["semesterNumber"] == 9


def test_import(api, course):
    c = api.call
    mid = c("teacher", "POST", "tasks", program)["id"]
    for file in Path("tests/fixtures/imports").glob("*.yaml"):
        content = (
            file.read_text()
            .replace("2026", str(api.year))
            .replace("2027", str(api.year + 1))
        )
        c(
            "teacher",
            "POST",
            "imports",
            {"yaml": content, "links": {"cpp": course, "arrays": mid}},
        )
    bad = "tasks:\n- {title: rollback, prompt: ok, mode: none}\n- {students: []}"
    c("teacher", "POST", "imports", {"yaml": bad}, 422)
    assert not c("teacher", "GET", "tasks?q=rollback")


def test_timed_assessment(api, course):
    c = api.call
    timed = quiz | {
        "timer": "question",
        "questions": quiz["questions"] * 2,
        "shuffle": True,
    }
    body = {
        "subject": course,
        "assessmentType": "exam",
        "retake": True,
        "opensAt": f"{api.year}-10-10T09:00",
        "activities": [timed],
    }
    w = c("teacher", "POST", "assessments", body)
    path = "assessments/" + w["id"]
    c("student", "GET", path, status=403)
    opened = c("teacher", "POST", path + "/open")
    assert c("teacher", "POST", path + "/open") == opened
    copied = c("teacher", "POST", path + "/copy")
    assert copied["retake"] == 2 and copied["opened"] is None
    sid = c("student", "POST", "attempts/start/" + w["id"])["id"]
    a = c("student", "POST", f"attempts/{sid}/activities/0")
    p = "attempts/" + a["id"]
    assert c("student", "GET", p)["answers"] == a["answers"]
    c(
        "student",
        "PUT",
        p + "/draft",
        {"question": 0, "selected": [a["answers"].index("1")], "revision": 1},
    )
    api.sql("update attempts set question_end=now() where id=:a", a=a["id"])
    expiry.tick()
    assert c("student", "GET", p)["cursor"] == 1
    c("student", "POST", p + "/questions/0", status=409)
    api.sql("update attempts set deadline=now() where id=:a", a=a["id"])
    expiry.tick()
    assert c("student", "GET", "reviews/" + sid)["state"] == "waiting"


def test_concurrent_submission(api, course):
    from concurrent.futures import ThreadPoolExecutor

    c = api.call
    wid, _ = work(api, course, [program])
    sid = c("student", "POST", "attempts/start/" + wid)["id"]
    a = c("student", "POST", f"attempts/{sid}/activities/0")

    def send(_):
        return api.http.post(
            "/api/v1/submissions?attempt=" + a["id"],
            headers={"Authorization": "Bearer " + api.tokens["student"]},
        ).status_code

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(send, range(2))) == [200, 409]
    judge.finish(judge.claim(), False, [])


def test_invalid_fields(api, course):
    c = api.call
    for changes in (
        {"attempts": 0},
        {"attempts": 1.5},
        {"threshold": 2},
        {"timer": "question", "back": True},
    ):
        c("teacher", "POST", "quizzes", quiz | changes, 422)
    c("teacher", "POST", "tasks", program | {"sources": {"bad.cpp": ""}}, 422)
    c(
        "teacher",
        "POST",
        "assignments",
        {
            "subject": course,
            "title": "Bad",
            "opensAt": f"{api.year}-10-10T09:00",
            "dueAt": f"{api.year}-10-10T08:59",
        },
        422,
    )


def test_explicit_review_access(api, course):
    c = api.call
    wid, _ = work(api, course, [quiz])
    path = "reviews?work=" + wid
    grant = {"uid": api.ids["admin"], "rights": ["review"]}
    c("admin", "PUT", f"admin/subjects/{course}/permissions", grant, 403)
    c("teacher", "PUT", f"subjects/{course}/permissions", grant)
    c("admin", "GET", path)
    c("teacher", "PUT", f"subjects/{course}/permissions", grant | {"rights": []})
    c("admin", "GET", path, status=403)


def test_extension_after_deadline(api, course, monkeypatch):
    from backend.api import attempts

    c = api.call
    wid, _ = work(api, course, [program | {"minutes": 5}])
    sid = c("student", "POST", "attempts/start/" + wid)["id"]
    path = f"attempts/{sid}/activities/0"
    a = c("student", "POST", path)
    api.sql("update attempts set deadline=now() where id=:a", a=a["id"])
    expiry.tick()
    judge.finish(judge.claim(), False, [])
    future = now() + timedelta(days=400)
    monkeypatch.setattr(attempts, "now", lambda: future)
    c("student", "POST", path, status=409)
    end = future + timedelta(minutes=1)
    c("teacher", "POST", f"reviews/{sid}/extra/0", {"deadline": end.isoformat()})
    new = c("student", "POST", path)
    from datetime import datetime

    assert datetime.fromisoformat(new["deadline"]) == end
    assert new["id"] != a["id"]


def test_reference_and_no_logs(api, course):
    c = api.call
    task = c(
        "teacher",
        "POST",
        "tasks",
        program | {"logs": False, "reference": "int main(){}"},
    )
    ref = c("teacher", "POST", "tasks/" + task["id"] + "/reference")
    job = judge.claim()
    assert str(job["submission"]) == ref["id"]
    judge.finish(job, True, [])
    wid, _ = work(api, course, [{"taskId": task["id"]}])
    sid = c("student", "POST", "attempts/start/" + wid)["id"]
    a = c("student", "POST", f"attempts/{sid}/activities/0")
    sub = c("student", "POST", "submissions?attempt=" + a["id"])
    judge.finish(
        judge.claim(),
        False,
        [{"name": "compile", "verdict": "error", "log": {"stderr": "secret"}}],
    )
    assert c("student", "GET", "submissions/" + sub["id"] + "/log")["stages"] == []
    assert c("teacher", "GET", "reviews/" + sid)["compiled"] == 0


def test_persistent_browser_session(api):
    client = api.http
    auth = "/api/v1/auth/"
    restore = {"X-Contest-Session": "restore"}

    def sign_in(name):
        response = client.post(
            auth + "login",
            headers={"X-Contest-Session": "login", "Origin": "http://localhost"},
            json={"login": name, "password": "test-password"},
        )
        assert response.json() == {"ok": True}
        cookie = response.headers["set-cookie"].lower()
        assert "httponly" in cookie and "samesite=strict" in cookie
        assert "max-age=2592000" in cookie and "path=/api/v1/" in cookie
        profile = client.get(auth + "me", headers=restore).json()
        assert profile["login"] == name
        return {"X-Contest-Session": profile["session"]}

    teacher = sign_in("teacher")
    assert client.get(auth + "me").status_code == 401
    assert client.post(auth + "logout", headers=restore).status_code == 401
    assert client.get(auth + "me", headers=restore).json()["role"] == "teacher"
    api.call("teacher", "DELETE", "auth/sessions/" + teacher["X-Contest-Session"])
    assert client.get(auth + "me", headers=restore).status_code == 401

    student = sign_in("student")
    assert client.post(auth + "logout", headers=teacher).status_code == 401
    assert api.call("teacher", "GET", "auth/me")["role"] == "teacher"
    assert client.post(auth + "logout", headers=student).status_code == 200
    assert "contest_session" not in client.cookies
    assert client.get(auth + "me", headers=restore).status_code == 401
