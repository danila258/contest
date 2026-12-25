from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter
from pydantic import BaseModel

from backend.db import now, require

from .. import attempts, bank, subjects, works
from ..accounts import Input
from .catalogue import WorkSummary, summaries
from .common import Id, Page, Paging, Valid, Version, version
from .security import Agent, Write, mutation

router = APIRouter(tags=["Authoring"])


class Link(Id):
    subject: UUID
    title: str
    course: str


class Material(Version):
    data: bank.Program | bank.Quiz | bank.Theory
    works: list[Link]


def material_routes(path, model, kind):
    singular = "quiz" if path == "quizzes" else path[:-1]

    @router.get("/" + path, operation_id="list_" + path)
    def search(
        db: Agent, page: Paging, q: str = "", subject: UUID | None = None
    ) -> Page[Material]:
        """Search titles and prompts, optionally filtered by linked subject."""
        if subject:
            subjects.subject(db, subject)
        return page(bank.list_materials(db, kind, q, subject))

    @router.get("/" + path + "/{mid}", operation_id="get_" + singular)
    def detail(mid: UUID, db: Agent) -> Material:
        """Inspect the latest bank version and visible linked works."""
        rows = bank.list_materials(db, kind, mid=mid)
        require(rows, "Material not found", 404)
        return rows[0]

    @router.post("/" + path, operation_id="create_" + singular)
    @mutation
    def create(body: model, db: Write, validate_only: bool = False) -> Version | Valid:
        """Create a shared material. Use validate_only to check without saving."""
        return version(bank.save(db, body))

    @router.put("/" + path + "/{mid}", operation_id="update_" + singular)
    @mutation
    def update(
        mid: UUID, revision: int, body: model, db: Write, validate_only: bool = False
    ) -> Version | Valid:
        """Replace a shared material for all future starts. Requires authorship or collaboration."""
        return version(bank.save(db, body, mid, revision))


material_routes("tasks", bank.Program, "program")
material_routes("quizzes", bank.Quiz, "quiz")
material_routes("questions", bank.Theory, "theory")


@router.put("/materials/{mid}/collaborators")
@mutation
def replace_collaborators(
    mid: UUID, teachers: set[UUID], db: Write, validate_only: bool = False
) -> Id | Valid:
    """Replace the complete collaborator list as material author."""
    bank.collaborators(mid, teachers, db)
    return {"id": mid}


@router.get("/materials/{mid}/collaborators")
def list_collaborators(mid: UUID, db: Agent) -> list[UUID]:
    """List collaborators as the author of a bank material."""
    require(
        db.one("select creator from materials where id=:m", m=mid)["creator"]
        == db.user["id"]
    )
    return [
        r["uid"]
        for r in db.all("select uid from collaborators where material=:m", m=mid)
    ]


@router.post("/tasks/{mid}/reference")
@mutation
def run_reference(mid: UUID, db: Write) -> Id:
    """Queue the saved reference solution. Poll the returned submission ID."""
    return attempts.reference(mid, db)


class WorkDetail(Version):
    data: works.Work
    opened: datetime | None
    locked: bool


class Lock(BaseModel):
    id: UUID
    token: UUID
    expires: datetime


class Opened(Id):
    opened: datetime


class Copy(Input):
    revision: int
    replacement: works.Work | None = None


def editable(db, row):
    links = [
        {"quizId" if a["kind"] == "quiz" else "taskId": a["material"]}
        for a in works.snapshot(db, row)["activities"]
    ]
    return works.Work(**row["data"], subject=row["subject"], activities=links)


def work_routes(path, assessment):
    def check(value):
        require(bool(value) == assessment, "Incorrect work type", 422)

    def read(wid, db, lock=False):
        row = works.read(db, wid, lock)
        subjects.subject(db, row["subject"])
        check(row["data"]["assessmentType"])
        return row

    @router.get("/" + path, operation_id="list_" + path)
    def listing(
        db: Agent,
        page: Paging,
        q: str = "",
        subject: UUID | None = None,
        kind: Literal["credit", "exam"] | None = None,
        status: Literal["scheduled", "open", "closed"] | None = None,
        sort: Literal["title", "opensAt", "dueAt"] = "title",
    ) -> Page[WorkSummary]:
        """Filter works by title, subject, assessment kind and current availability."""
        rows = [subjects.subject(db, subject)] if subject else subjects.subjects(db)
        result = []
        t = now()
        for w in summaries(db, rows):
            if (
                bool(w.assessmentType) != assessment
                or (kind and kind != w.assessmentType)
                or q.casefold() not in w.title.casefold()
            ):
                continue
            state = (
                "scheduled"
                if w.opensAt > t or not w.dueAt
                else "closed"
                if w.dueAt <= t
                else "open"
            )
            if not status or state == status:
                result.append(w)
        return page(
            sorted(
                result, key=lambda w: (getattr(w, sort) is None, getattr(w, sort), w.id)
            )
        )

    @router.get("/" + path + "/{wid}", operation_id="get_" + path[:-1])
    def get(wid: UUID, db: Agent) -> WorkDetail:
        """Return editable settings with ordered taskId and quizId links."""
        row = read(wid, db)
        return WorkDetail(
            **version(row),
            data=editable(db, row),
            opened=row["opened"],
            locked=bool(works.active_lock(db, wid)),
        )

    @router.post("/" + path, operation_id="create_" + path[:-1])
    @mutation
    def create(
        body: works.Work, db: Write, validate_only: bool = False
    ) -> Version | Valid:
        """Create a work and atomically register inline activities in the shared bank."""
        check(body.assessmentType)
        return version(works.persist(db, body))

    @router.post("/" + path + "/{wid}/lock", operation_id="lock_" + path[:-1])
    @mutation
    def lock(wid: UUID, db: Write, token: UUID | None = None) -> Lock:
        """Acquire a two-minute edit lock or renew using its token."""
        read(wid, db)
        lock = works.acquire(wid, db, token)
        return {"id": wid, "token": lock["token"], "expires": lock["expires"]}

    @router.delete("/" + path + "/{wid}/lock", operation_id="unlock_" + path[:-1])
    @mutation
    def unlock(wid: UUID, token: UUID, db: Write) -> Id:
        """Cancel editing without saving."""
        read(wid, db)
        works.release(wid, token, db)
        return {"id": wid}

    @router.put("/" + path + "/{wid}", operation_id="update_" + path[:-1])
    @mutation
    def update(
        wid: UUID,
        revision: int,
        token: UUID,
        body: works.Work,
        db: Write,
        validate_only: bool = False,
    ) -> Version | Valid:
        """Replace a work and release its lock. Existing student snapshots remain unchanged."""
        row = read(wid, db, True)
        require(row["revision"] == revision, "Work changed", 409)
        works.release(wid, token, db)
        return version(works.persist(db, body, row))

    @router.post("/" + path + "/{wid}/copy", operation_id="copy_" + path[:-1])
    @mutation
    def copy(
        wid: UUID, body: Copy, db: Write, validate_only: bool = False
    ) -> Version | Valid:
        """Copy the source or supply a full edited replacement with existing bank links."""
        row = read(wid, db, True)
        require(row["revision"] == body.revision, "Work changed", 409)
        data = body.replacement or editable(db, row)
        check(data.assessmentType)
        require(data.subject == row["subject"], "Copy within the same subject", 422)
        return version(works.persist(db, data))


work_routes("assignments", False)
work_routes("assessments", True)


@router.post("/assessments/{wid}/open")
@mutation
def open_assessment(wid: UUID, db: Write) -> Opened:
    """Open access now and start the assessment clock."""
    return {"id": wid, **works.opening(wid, db)}
