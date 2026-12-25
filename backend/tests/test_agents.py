from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
import yaml

from backend.db import now
from backend.worker import judge

from .test_api import program, quiz, work


@pytest.fixture
def agent(api):
    key = api.call("teacher", "POST", "agent-keys", {"name": "Assistant"})

    def request(method, path, data=None, status=200, key_id=None):
        headers = {"Authorization": "Bearer " + key["token"]}
        if key_id:
            headers["Idempotency-Key"] = key_id
        response = api.http.request(
            method, "/api/v1/agent/" + path, json=data, headers=headers
        )
        assert response.status_code == status, (path, response.text)
        assert (
            api.ids["student"] not in response.text
            and api.ids["second"] not in response.text
        )
        assert "private marker" not in response.text
        return response.json()

    request.key = key
    return request


def test_key_lifecycle(api, agent):
    c = api.call
    key = agent.key
    api.tokens["robot"] = key["token"]
    assert agent("GET", "me")["agent"] == key["id"]
    assert "token" not in c("teacher", "GET", "agent-keys")[0]
    c("robot", "GET", "users", status=401)
    c("robot", "GET", "agent-keys", status=401)
    c("teacher", "GET", "agent/me", status=401)
    c("student", "POST", "agent-keys", {"name": "invalid"}, 403)
    c("teacher", "POST", "agent-keys", {"name": "test", "days": 31}, 422)
    c("other", "DELETE", "agent-keys/" + key["id"], status=404)
    c("teacher", "DELETE", "agent-keys/" + key["id"])
    agent("GET", "me", status=401)


@pytest.mark.parametrize("event", ["password", "status", "expired"])
def test_revocation(api, agent, event):
    if event == "expired":
        api.sql("update agent_keys set expires=now() where id=:k", k=agent.key["id"])
    else:
        path = "admin/users/" + api.ids["teacher"] + "/" + event
        api.call(
            "admin",
            "PUT",
            path,
            {"active": False} if event == "status" else {"password": "test-password"},
        )
        if event == "status":
            api.call("admin", "PUT", path, {"active": True})
        api.login("teacher")
    agent("GET", "me", status=401)


def test_catalogue(api, agent, course):
    c = agent
    s = c("GET", "subjects/" + course)
    body = s["data"] | {"title": "Systems"}
    assert c("POST", "subjects?validate_only=true", body) == {"validated": True}
    c("POST", "subjects?validateOnly=true", body, 422)
    c("POST", "subjects?validate_only=true&validate_only=false", body, 422)
    assert not c("GET", "subjects?q=Systems")["total"]
    subject = c("POST", "subjects", body)["id"]
    c("PUT", f"subjects/{subject}?revision=1", body)
    c("PUT", f"subjects/{subject}?revision=1", body, 409)
    c("POST", f"subjects/{subject}/copy", body)
    assert c("GET", "subjects?q=Systems&limit=1")["total"] == 2
    c("GET", "dashboard")
    api.call(
        "admin",
        "POST",
        "admin/groups",
        {"name": "Team", "students": [api.ids["student"]]},
    )
    group = c("GET", "groups?q=Team")["items"][0]
    student = c("GET", "students?group=" + group["id"])["items"][0]["id"]
    assert group["students"] == [student]
    roster = {"groups": [group["id"]], "students": [student]}
    path = f"subjects/{subject}/access"
    c("PUT", path, roster)
    assert c("GET", path) == roster
    c("PUT", path, {"students": [api.ids["student"]]}, 404)
    assert c("GET", path) == roster
    grant = {"uid": c("GET", "teachers?q=other")["items"][0]["id"], "rights": ["view"]}
    path = f"subjects/{subject}/permissions"
    c("PUT", path, grant)
    assert c("GET", path) == [grant]
    token = api.call("other", "POST", "agent-keys", {"name": "observer"})["token"]
    api.tokens["observer"] = token
    api.call("observer", "GET", "agent/subjects/" + subject)
    api.call("observer", "GET", "agent/subjects/" + subject + "/access", status=403)
    headers = {"Authorization": "Bearer " + token, "Idempotency-Key": "copy-once"}
    url = f"/api/v1/agent/subjects/{subject}/copy"
    assert api.http.post(url, headers=headers, json=body).status_code == 200
    c("PUT", path, grant | {"rights": []})
    assert api.http.post(url, headers=headers, json=body).status_code == 403
    api.call("observer", "GET", "agent/subjects/" + subject, status=403)


def test_bank(api, agent, course):
    c = agent

    def create(_):
        return c("POST", "tasks", program, key_id="same")

    with ThreadPoolExecutor(2) as pool:
        first, second = pool.map(create, range(2))
    assert first == second
    c("POST", "tasks", program | {"title": "changed"}, 409, "same")
    assert c("GET", "tasks?q=Solve")["total"] == 1
    mid = first["id"]
    for path, body in [
        ("tasks", program),
        ("quizzes", quiz),
        ("questions", {"title": "Theory", "prompt": "Explain", "taskIds": [mid]}),
    ]:
        rid = mid if path == "tasks" else c("POST", path, body)["id"]
        assert c("GET", path)["total"]
        assert c("GET", path + "/" + rid)["data"]["title"] == body["title"]
        c("PUT", path + "/" + rid + "?revision=1", body)
        c("PUT", path + "/" + rid + "?revision=1", body, 409)
    c("PUT", f"materials/{mid}/collaborators", [api.ids["other"]])
    assert c("GET", f"materials/{mid}/collaborators") == [api.ids["other"]]
    c("PUT", f"tasks/{mid}?revision=2", program | {"reference": "int main(){}"})
    sub = c("POST", f"tasks/{mid}/reference")["id"]
    assert c("GET", "submissions/" + sub)["status"] == "queued"
    judge.finish(judge.claim(), True, [])
    assert c("GET", "submissions/" + sub)["passed"]
    assert c("POST", "tasks", program | {"cases": []}, 422)["fields"]


@pytest.mark.parametrize("path", ["assignments", "assessments"])
def test_authoring(api, agent, course, path):
    c = agent
    body = {
        "subject": course,
        "opensAt": f"{api.year}-09-01T09:00",
        "activities": [program, quiz],
    }
    if path == "assessments":
        body.update(assessmentType="exam", retake=True)
        c(
            "POST",
            path,
            body | {"opensAt": f"{api.year + 1}-08-31T19:40", "durationMinutes": 400},
            422,
        )
    else:
        body.update(title="Work", dueAt=f"{api.year + 1}-08-31T23:59")
    wid = c("POST", path, body)["id"]
    assert c("GET", path + "?subject=" + course)["items"][0]["id"] == wid
    p = path + "/" + wid
    data = c("GET", p)["data"]
    assert "taskId" in data["activities"][0]
    assert c("GET", "tasks?subject=" + course)["total"] == 1
    data["activities"].reverse()
    copy = c("POST", p + "/copy", {"revision": 1, "replacement": data})
    expected = data.copy()
    if path == "assessments":
        assert data["title"].endswith("№1")
        expected["title"] = data["title"].replace("№1", "№2")
    assert c("GET", path + "/" + copy["id"])["data"] == expected
    assert c("GET", "tasks?subject=" + course)["total"] == 1
    token = c("POST", p + "/lock")["token"]
    c("POST", p + "/lock", status=409)
    c("DELETE", p + "/lock?token=" + token)
    token = c("POST", p + "/lock")["token"]
    url = p + "?revision=1&token=" + token
    c("PUT", url + "&validate_only=true", data)
    assert c("GET", p)["locked"]
    c("PUT", url, data)
    assert not c("GET", p)["locked"]
    c("PUT", url, data, 409)
    if path == "assessments":
        opened = c("POST", p + "/open")
        assert opened == c("POST", p + "/open")


def test_review(api, agent, course):
    c = agent
    wid, _ = work(api, course, [quiz, program])

    def student(path, data=None):
        return api.call("student", "POST", path, data)

    sid = student("attempts/start/" + wid)["id"]
    review = "reviews/" + sid
    activity = f"attempts/{sid}/activities/"

    def submit_quiz(index):
        aid = student(activity + "0")["id"]
        api.call(
            "student",
            "PUT",
            "attempts/" + aid + "/draft",
            {"revision": 1, "question": 0, "selected": [index]},
        )
        return student("submissions?attempt=" + aid)["id"]

    submit_quiz(0)
    aid = student(activity + "1")["id"]
    student("events?kind=paste&attempt=" + aid)
    student("submissions?attempt=" + aid)
    c("POST", review, {"decision": "approve", "generation": 2}, 409)
    judge.finish(judge.claim(), True, [])
    api.call(
        "teacher",
        "POST",
        review,
        {"decision": "revise", "note": "private marker", "generation": 2},
    )
    assert c("GET", review)["generation"] == 2
    c(
        "POST",
        review + "?validate_only=true",
        {"decision": "approve", "generation": 2},
        422,
    )
    assert c("GET", review)["state"] == "revise"
    assert c("GET", "events?sid=" + sid)["items"][0]["kind"] == "paste"
    history = c("GET", "submissions?sid=" + sid)["items"]
    assert len(history) == 2
    for sub in history:
        assert c("GET", "submissions/" + sub["id"])["passed"]
    assert (
        c("POST", review, {"decision": "approve", "generation": 2})["state"]
        == "approved"
    )
    assert c("GET", "reviews?work=" + wid)["totals"]["approved"] == 1
    c("POST", review, {"decision": "comment", "generation": 2, "note": "bad"}, 422)
    c("POST", review, {"decision": "revise", "generation": 2, "comment": "Try again"})
    assert "private marker" in str(api.call("teacher", "GET", review))
    c(
        "POST",
        review + "/extra/0",
        {"deadline": (now() + timedelta(days=1)).isoformat()},
    )
    submit_quiz(1)
    c("POST", review, {"decision": "approve", "generation": 2}, 409)
    c("POST", review, {"decision": "approve", "generation": 3}, 409)
    stats = c("GET", "reviews?work=" + wid)
    assert c("GET", "reviews?work=" + wid + "&state=not_ready")["items"][0][
        "activities"
    ] == ["not_ready", "waiting"]
    assert stats["totals"] == {
        "roster": 2,
        "passed_all_once": 1,
        "waiting": 0,
        "approved": 0,
    }
    assert c("GET", "reviews?work=" + wid + "&state=missing")["total"] == 1
    assert any(
        r["agent"] == c.key["id"] and r["action"] == "agent_submission"
        for r in api.call("admin", "GET", "admin/audit")
    )
    api.tokens["other_agent"] = api.call(
        "other", "POST", "agent-keys", {"name": "unrelated"}
    )["token"]
    for path in [
        review,
        "reviews?work=" + wid,
        "submissions/" + history[0]["id"],
        "events?sid=" + sid,
    ]:
        api.call("other_agent", "GET", "agent/" + path, status=403)


def test_import_and_schema(api, agent, course):
    for kind in (
        "work",
        "subject",
        "tasks",
        "program",
        "quiz",
        "questions",
        "activities",
        "assessment",
    ):
        response = api.http.get(
            "/api/v1/agent/imports/schemas/" + kind,
            headers={"Authorization": "Bearer " + agent.key["token"]},
        )
        assert yaml.safe_load(response.text)["type"] == "object"
    data = {
        "tasks": [program | {"id": "new", "title": "Imported"}],
        "works": [
            {
                "subject": "course",
                "title": "Imported",
                "opensAt": f"{api.year}-09-01T00:00",
                "dueAt": f"{api.year + 1}-06-01T00:00",
                "activities": [{"taskId": "new"}],
            }
        ],
    }
    body = {"yaml": yaml.safe_dump(data), "links": {"course": course}}
    assert len(agent("POST", "imports/validate", body)) == 2
    agent("POST", "imports", body | {"links": {}}, 422)
    assert not agent("GET", "tasks?q=Imported")["items"]
    assert len(agent("POST", "imports", body)["created"]) == 2


def test_contract(api):
    schema = api.http.get("/api/v1/agent/openapi.json").json()
    ops = [op for path in schema["paths"].values() for op in path.values()]
    assert len({op["operationId"] for op in ops}) == len(ops)
    assert all(op["security"] for op in ops)
    assert all(op["description"] for op in ops)
    for op in ops:
        if "requestBody" in op:
            assert "example" in op["requestBody"]["content"]["application/json"]
    assert not any(
        path.startswith(("/admin", "/auth", "/agent-keys", "/attempts"))
        for path in schema["paths"]
    )
