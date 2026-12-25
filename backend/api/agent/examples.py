"""Example request bodies for the public agent contract."""

from backend.db import now

from ..subjects import MOSCOW


def request_examples():
    today = now().astimezone(MOSCOW)
    year = today.year - int(today.month < 9)
    identifier = "11111111-1111-4111-8111-111111111111"
    course = {
        "title": "Programming",
        "academicYear": f"{year}/{year + 1}",
        "semesterNumber": 1,
    }
    task = {
        "title": "Double",
        "prompt": "Print twice the input integer.",
        "cases": [{"input": "3", "output": "6"}],
    }
    quiz = {
        "title": "C++ types",
        "questions": [
            {
                "prompt": "Which type is integral?",
                "answers": [
                    {"text": "int", "correct": True},
                    {"text": "double", "correct": False},
                ],
            }
        ],
    }
    question = {
        "title": "Complexity",
        "prompt": "Explain the complexity of binary search.",
    }
    work = {
        "subject": identifier,
        "opensAt": f"{year}-09-01T09:00",
        "activities": [{"taskId": identifier}],
    }
    examples = {
        "replace_access": {"students": [identifier], "groups": []},
        "set_teacher_permissions": {"uid": identifier, "rights": ["review"]},
        "replace_collaborators": [identifier],
        "review_work": {
            "generation": 1,
            "decision": "revise",
            "comment": "Check the empty input case.",
        },
        "grant_extra_attempt": {"deadline": f"{year + 1}-08-31T23:59:00+03:00"},
        "copy_subject": course,
        "copy_assignment": {"revision": 1},
        "copy_assessment": {"revision": 1},
        "import_yaml": {
            "yaml": "tasks:\n  - title: Double\n    prompt: Print twice the input.\n    mode: none\n"
        },
    }
    examples["preview_import"] = examples["import_yaml"]
    for name, value in {
        "subject": course,
        "task": task,
        "quiz": quiz,
        "question": question,
        "assignment": work | {"title": "Lab 1", "dueAt": f"{year + 1}-06-01T18:00"},
        "assessment": work | {"assessmentType": "exam", "durationMinutes": 90},
    }.items():
        for action in ("create", "update"):
            examples[f"{action}_{name}"] = value
    return examples
