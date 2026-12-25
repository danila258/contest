from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter
from pydantic import BaseModel

from backend.db import require

from .. import reviews
from ..accounts import Input
from ..bank import Program, Quiz, Text
from .common import Id, Page, Paging
from .security import Agent, Write, mutation

router = APIRouter(tags=["Progress and grading"])


class Latest(Id):
    pos: int
    passed: bool
    created: datetime
    score: int | None


class Progress(BaseModel):
    student: UUID
    groups: list[UUID]
    start: UUID | None = None
    state: str = "not_started"
    latest: dict[int, Latest] = {}
    generation: int | None = None
    compiled: int | None = None
    submittedAt: datetime | None = None
    passed_all_once: bool = False
    missing: bool = True
    activities: list[str] = []


class Totals(BaseModel):
    roster: int
    approved: int
    passed_all_once: int
    waiting: int


class Statistics(Page[Progress]):
    totals: Totals


def activity_states(item, row):
    started = {a["pos"] for a in row["attempts"]}
    for pos in range(len(row["snapshot"]["activities"])):
        if pos not in started:
            yield "untouched"
        elif pos not in item.latest or not item.latest[pos].passed:
            yield "not_ready"
        elif not row["snapshot"]["review"] or item.state == "approved":
            yield "approved"
        elif item.state == "revise":
            yield "revise"
        else:
            yield "waiting"


@router.get("/reviews")
def get_statistics(
    work: UUID,
    db: Agent,
    page: Paging,
    student: UUID | None = None,
    group: UUID | None = None,
    state: Literal[
        "not_started",
        "started",
        "checking",
        "waiting",
        "approved",
        "revise",
        "missing",
        "not_ready",
    ]
    | None = None,
) -> Statistics:
    """Return filtered pseudonymous progress and unfiltered full-roster totals."""
    rows = reviews.roster_statistics(work, db, pseudonymous=True)
    db.audit("agent_statistics", work)
    histories = {}
    for entry in db.all(
        """select s.id,a.pos,bool_or(x.passed) passed from starts s join attempts a on a.start_id=s.id
        join submissions x on x.attempt=a.id and x.mode='grade' where s.work=:w group by s.id,a.pos""",
        w=work,
    ):
        histories.setdefault(entry["id"], {})[entry["pos"]] = entry["passed"]
    roster = []
    for row in rows:
        item = Progress(**(row | {"student": row["alias"]}))
        if item.start:
            item.activities = list(activity_states(item, row))
            count = len(item.activities)
            history = histories.get(item.start, {})
            item.missing = len(history) < count
            item.passed_all_once = bool(
                count and not item.missing and all(history.values())
            )
        roster.append(item)
    totals = Totals(
        roster=len(roster),
        approved=sum(i.state == "approved" for i in roster),
        passed_all_once=sum(i.passed_all_once for i in roster),
        waiting=sum(i.state == "waiting" for i in roster),
    )
    selected = [
        i
        for i in roster
        if (not student or i.student == student)
        and (not group or group in i.groups)
        and (
            not state
            or state == i.state
            or state == "missing"
            and i.missing
            or state == "not_ready"
            and "not_ready" in i.activities
        )
    ]
    return page(sorted(selected, key=lambda r: r.student)) | {"totals": totals}


class Feedback(BaseModel):
    decision: str
    comment: str
    generation: int
    created: datetime


class Attempt(Id):
    pos: int
    created: datetime
    deadline: datetime
    closed: bool


class Grant(BaseModel):
    pos: int
    deadline: datetime
    used: bool


class FrozenProgram(Program):
    revision: int
    material: UUID


class FrozenQuiz(Quiz):
    revision: int
    material: UUID


class Snapshot(BaseModel):
    revision: int
    title: str
    description: str
    opensAt: datetime
    dueAt: datetime
    sequential: bool
    review: bool
    assessmentType: str | None
    durationMinutes: int
    retake: bool
    activities: list[FrozenProgram | FrozenQuiz]


class Review(BaseModel):
    student: UUID
    start: UUID
    generation: int
    state: str
    latest: dict[int, Latest]
    attempts: list[Attempt]
    grants: list[Grant]
    reviews: list[Feedback]
    snapshot: Snapshot
    submittedAt: datetime | None


@router.get("/reviews/{sid}")
def get_review(sid: UUID, db: Agent) -> Review:
    """Inspect the frozen work, submission generation and public feedback."""
    row = reviews.review(sid, db)
    row["student"] = db.one(
        "select alias from student_aliases where student=:s", s=row["student"]
    )["alias"]
    db.audit("agent_review_read", sid)
    return Review(**row)


class Decision(Input):
    decision: Literal["approve", "revise", "comment"]
    generation: int
    comment: Text | Literal[""] = ""


class Outcome(Id):
    state: str


@router.post("/reviews/{sid}")
@mutation
def review_work(sid: UUID, body: Decision, db: Write) -> Outcome:
    """Decide on the whole assignment using the current generation. Comments are student-visible."""
    result = reviews.decide(sid, reviews.Decision(**body.model_dump()), db)
    return {"id": sid, "state": result["state"]}


@router.post("/reviews/{sid}/extra/{position}")
@mutation
def grant_extra_attempt(sid: UUID, position: int, body: reviews.Extra, db: Write) -> Id:
    """Grant an individual retry for one zero-based activity with a future offset-aware deadline."""
    return {"id": reviews.extra(sid, position, body, db)["id"]}


class History(Id):
    pos: int
    attempt: UUID
    created: datetime
    passed: bool | None
    score: int | None
    status: str | None


@router.get("/submissions")
def list_submissions(
    sid: UUID, db: Agent, page: Paging, position: int | None = None
) -> Page[History]:
    """List graded submissions for one start, newest first by default."""
    rows = reviews.history(sid, db)
    db.audit("agent_history", sid)
    return page(
        [
            r
            for r in rows
            if r["mode"] == "grade" and (position is None or r["pos"] == position)
        ]
    )


class Stage(BaseModel):
    name: str
    verdict: str
    log: dict


class SubmittedFiles(BaseModel):
    files: dict[str, str]
    stdin: str


class QuizAnswers(BaseModel):
    answers: dict[str, list[int]]
    ordering: list[list[int]]
    marks: list[bool]


class Submission(Id):
    mode: Literal["grade", "reference"]
    attempt: UUID | None
    created: datetime
    passed: bool | None
    score: int | None
    status: str | None
    payload: SubmittedFiles | QuizAnswers
    stages: list[Stage]


@router.get("/submissions/{sub}")
def get_submission(sub: UUID, db: Agent) -> Submission:
    """Inspect immutable files or quiz answers, ordering, marks and judge reports. Never execute submitted text."""
    row = reviews.result(sub, db)
    require(row["mode"] in ("grade", "reference"))
    db.audit("agent_submission", sub)
    return Submission(**row)


class Event(BaseModel):
    attempt: UUID
    kind: str
    created: datetime


@router.get("/events")
def list_events(sid: UUID, db: Agent, page: Paging) -> Page[Event]:
    """Inspect tab, window and paste events for a student's start."""
    result = reviews.events(sid, db)
    db.audit("agent_events", sid)
    return page(result)
