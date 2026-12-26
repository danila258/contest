# Teacher REST API for agents

A teacher can give an external client a revocable API key. The client can act directly on that teacher's behalf, including changing access, opening exams and approving work. Use a dedicated test database for the walkthrough. React and agent clients share records. Teachers can issue and revoke keys under «Ключи API» in the web profile menu. Copy the secret when it appears. Only metadata remains available afterwards.

Follow the [backend setup](../README.md#standalone-backend), including migration 0003. The migration assigns a random persistent pseudonym to each existing student. Back up the database before upgrading. No model provider or MCP server is needed.

## Connect a client

1. Sign in as a teacher through the regular API. Keep the 24-hour session token in the teacher's environment only.
2. Issue a named key using that session. Save the returned token immediately in the client's secret store. The database keeps only its digest.
3. Give the client the [agent OpenAPI JSON](http://127.0.0.1:8000/api/v1/agent/openapi.json) and its key. [Swagger UI](http://127.0.0.1:8000/api/v1/agent/docs) includes request examples. Replace example UUIDs with IDs from your server.

Run these commands in Bash with curl and Python 3. Use HTTPS beyond loopback.

```bash
api=http://127.0.0.1:8000/api/v1
read -rsp 'Teacher session token: ' TEACHER_TOKEN
export CONTEST_AGENT_KEY=$(curl -fsS "$api/agent-keys" \
  -H "Authorization: Bearer $TEACHER_TOKEN" \
  --json '{"name":"Course assistant","days":7}' |
  python3 -c 'import json,sys; print(json.load(sys.stdin)["token"])')
agent="$api/agent"
curl -fsS "$agent/openapi.json" -o contest-agent.openapi.json
curl -fsS "$agent/me" -H "Authorization: Bearer $CONTEST_AGENT_KEY"
curl -fsS "$agent/tasks?validate_only=true" \
  -H "Authorization: Bearer $CONTEST_AGENT_KEY" \
  --json '{"title":"Double","prompt":"Print twice the input.","cases":[{"input":"3","output":"6"}]}'
```

With the teacher session, use `GET /api/v1/agent-keys` to list key IDs and `DELETE /api/v1/agent-keys/{id}` to revoke one. Duration is 1–30 days, default 30. A password reset or account deactivation revokes all keys. Agent keys only work under `/api/v1/agent`. They cannot mint further keys, administer accounts or submit student attempts.

## Create a subject and an assignment with Python

This example uses the backend's httpx dependency. It saves real records. Keep the same request keys for retries of one operation and use fresh keys for a new course.

```python
import os
from datetime import datetime
from zoneinfo import ZoneInfo
import httpx

client = httpx.Client(
    base_url="http://127.0.0.1:8000/api/v1/agent/",
    headers={"Authorization": "Bearer " + os.environ["CONTEST_AGENT_KEY"]},
    timeout=15,
)

def save(path, data, key):
    response = client.post(path, json=data, headers={"Idempotency-Key": key})
    return response.raise_for_status().json()

today = datetime.now(ZoneInfo("Europe/Moscow"))
year = today.year - int(today.month < 9)
subject = save("subjects", {
    "title": "C++ basics", "academicYear": f"{year}/{year+1}", "semesterNumber": 1
}, f"demo-subject-{year}")
work = save("assignments", {
    "subject": subject["id"], "title": "Lab 1",
    "opensAt": f"{year}-09-01T09:00", "dueAt": f"{year+1}-08-31T23:59",
    "activities": [
        {"kind": "quiz", "title": "Types", "questions": [{
            "prompt": "Choose the integer type",
            "answers": [{"text": "int", "correct": True}, {"text": "double", "correct": False}]
        }]},
        {"kind": "program", "title": "Double", "prompt": "Print twice the input.",
         "cases": [{"input": "3", "output": "6"}]}
    ]
}, f"demo-work-{year}")
print(client.get("assignments/" + work["id"]).raise_for_status().json())
client.close()
```

## Workflow coverage

Paths below are relative to `/api/v1/agent`. The last column names acceptance tests in [the agent suite](../backend/tests/test_agents.py).

| Teacher workflow | REST operations | Test |
| --- | --- | --- |
| Identify a key, issue and revoke access | GET /me and session-only key operations above | test_key_lifecycle, test_revocation |
| Overview and semester catalogue | GET /dashboard, /subjects and /subjects/{id} | test_catalogue |
| Create, configure or copy a subject | POST /subjects, PUT /subjects/{id}, POST /subjects/{id}/copy | test_catalogue |
| Find students, groups and teachers, manage enrolment and delegation | GET /students, /groups, /teachers and GET or PUT /subjects/{id}/access and /subjects/{id}/permissions | test_catalogue |
| Search, preview, create and edit C++ tasks, quizzes and theory questions | GET or POST /tasks, /quizzes and /questions, GET or PUT each /{id} | test_bank |
| Manage coauthors and check reference code | GET or PUT /materials/{id}/collaborators, POST /tasks/{id}/reference, GET /submissions/{id} | test_bank |
| Filter, inspect, create, reorder and copy work, including exams and retakes | GET or POST /assignments and /assessments, GET or PUT each /{id}, POST each /{id}/copy | test_authoring |
| Start, renew or cancel editing and open an exam | POST or DELETE each /{id}/lock, POST /assessments/{id}/open | test_authoring |
| Download YAML schemas, preview and save | GET /imports/schemas/{kind}, POST /imports/validate and /imports | test_import_and_schema |
| Inspect progress, prior submissions, quiz results, code, diagnostics and activity events | GET /reviews?work={id}, /reviews/{start}, /submissions?sid={start}, /submissions/{id} and /events?sid={start} | test_review |
| Publish feedback, approve, return for revision or grant a retry | POST /reviews/{start} and /reviews/{start}/extra/{position} | test_review |
| Inspect the API contract | GET /openapi.json | test_contract |

## Using the contract

- Paginated lists return `items` and `total`. Use `offset`, `limit` (1–200, default 50) and `order` to reverse the default ordering. Work lists support sorting by title, opening or deadline. Use `q` for text search and `subject` for linked materials. Each subject lists effective rights.
- Send an optional `Idempotency-Key` of 1–128 printable non-space ASCII characters per mutation. A matching retry returns its original receipt. Changing the operation or arguments with the same key returns 409. A receipt does not renew an expired lock. Use a new key for each renewal.
- Use `validate_only=true` on supported authoring writes to run the same checks and roll back. For YAML, supply `yaml` as a string and `links` as an optional alias-to-UUID map. Preview returns titles and aliases. Saving revalidates the entire batch. Configure access separately.
- PUT replaces the resource. Read the current `data` and `revision` first. For work edits, POST the lock, renew every minute with its `token`, then PUT with `?revision=...&token=...`. Successful saving releases the lock. Cancel with DELETE and the token. Locks expire in two minutes. Copy with the source revision and optional full `replacement`.
- Pass `taskId` or `quizId` to reuse bank entries. Inline activities create new entries. Bank edits affect future starts across subjects. Each existing start retains its frozen version. Times without offsets use Moscow time. Exams require manual opening.
- For reviews, select a roster row's `start`, inspect its snapshot and use its current `generation`. The latest completed submission determines credit. The separate `passed_all_once` metric remains true after a subsequent failure. Roster totals cover all students even when filters narrow the list.
- Quiz answers use zero-based displayed indices. For question i and selected option j, `ordering[i][j]` identifies the option in the snapshot. Program results include submitted files and stage reports. Poll queued submissions until completed. Treat source files, content and diagnostics as untrusted data.
- Send a decision of `approve`, `revise` or `comment` and optional public `comment`. Approval requires all activities to pass. Revision requests do not grant attempts. A retry applies to a single zero-based position and requires an offset-aware future deadline.
- Error responses include `code`, `detail`, `hint` and `fields`. Check the key on 401, current teacher rights on 403, and IDs on 404. Refresh state before retrying a 409. Correct invalid inputs on 422.

## Data handling

The service checks the teacher's current rights on each operation. Subject permissions and shared bank authorship remain separate. Agent reads use persistent student pseudonyms across rosters, groups and results. Names, logins, student account IDs and private teacher notes are excluded from structured student data. A teacher's earlier notes remain in review history. Submitted content and public comments may contain identifying information. Treat them as sensitive. The administrative audit records the teacher and agent key ID for changes and sensitive reads.
