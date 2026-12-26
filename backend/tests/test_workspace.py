from datetime import timedelta

from backend.db import now


def test_atomic_settings(api, course):
    c = api.call
    path = "workspace/subjects/" + course
    original = next(s for s in c("teacher", "GET", "workspace")["subjects"] if s["id"] == course)
    body = {
        "data": original["data"] | {"title": "Changed"},
        "revision": original["revision"],
        "previous": original["roster"],
        "roster": {"students": [api.ids["second"]]},
        "permissions": [{"uid": api.ids["student"], "rights": ["review"]}],
    }
    c("teacher", "PUT", path, body, 403)
    assert c("student", "GET", "subjects/" + course)["data"]["title"] == "C++"
    body["permissions"][0]["uid"] = api.ids["other"]
    c("teacher", "PUT", path, body)
    c("teacher", "PUT", path, body, 409)
    c("student", "GET", "subjects/" + course, status=403)
    row = next(s for s in c("other", "GET", "workspace")["subjects"] if s["id"] == course)
    assert row["rights"] == ["review", "view"] and "roster" not in row


def test_student_projection(api, course):
    c = api.call
    quiz = {"kind": "quiz", "title": "Q", "questions": [
        {"prompt": "Choose", "answers": [{"text": "x", "correct": True}]}
    ]}
    task = {"kind": "program", "title": "P", "prompt": "Solve",
            "cases": [{"output": "SECRET"}], "reference": "PRIVATE"}
    work = c("teacher", "POST", "assignments", {
        "subject": course, "title": "W", "activities": [quiz, task],
        "opensAt": (now()-timedelta(seconds=1)).isoformat(),
        "dueAt": (now()+timedelta(minutes=5)).isoformat()
    })
    sid = c("student", "POST", "attempts/start/" + work["id"])["id"]
    a = c("student", "POST", f"attempts/{sid}/activities/0")
    assert a["serverTime"] and not a["multiple"] and "correct" not in str(a)
    c("teacher", "POST", "reviews/" + sid, {"decision": "comment", "note": "HIDDEN", "generation": 0})
    view = c("student", "GET", "workspace")
    assert all(v not in str(view) for v in ("SECRET", "PRIVATE", "HIDDEN", "correct"))
    progress = view["works"][0]["progress"]
    assert progress["availability"][0]["active"] == a["id"]
    assert progress["availability"][1]["blocked"]
