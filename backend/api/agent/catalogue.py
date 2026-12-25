from datetime import datetime, timedelta
from uuid import UUID

from fastapi import APIRouter
from pydantic import BaseModel

from backend.db import now

from .. import subjects as courses
from .. import works
from ..accounts import check_user
from .common import Id, Page, Paging, Valid, Version, version
from .security import Agent, Write, mutation

router = APIRouter(tags=["Subjects and access"])


class Identity(BaseModel):
    agent: UUID
    name: str
    expires: datetime


@router.get("/me")
def get_agent(db: Agent) -> Identity:
    """Identify the active agent key and its expiration."""
    return db.user


class SubjectInfo(Version):
    data: courses.Subject
    rights: list[courses.Right]
    owned: bool


def info(db, s):
    return s | {
        "rights": sorted(courses.rights(db, s)),
        "owned": s["owner"] == db.user["id"],
    }


@router.get("/subjects")
def list_subjects(
    db: Agent, page: Paging, q: str = "", year: str = "", semester: int = 0
) -> Page[SubjectInfo]:
    """Search accessible subjects by title, academic year and semester number."""
    rows = courses.subjects(db, q, year, semester)
    return page([info(db, s) for s in rows])


@router.get("/subjects/{sid}")
def get_subject(sid: UUID, db: Agent) -> SubjectInfo:
    """Read settings and effective rights for a subject."""
    return info(db, courses.subject(db, sid))


@router.post("/subjects")
@mutation
def create_subject(
    body: courses.Subject, db: Write, validate_only: bool = False
) -> Version | Valid:
    """Create a subject owned by the teacher. Configure access separately."""
    return version(courses.create_subject(body, db))


@router.put("/subjects/{sid}")
@mutation
def update_subject(
    sid: UUID,
    revision: int,
    body: courses.Subject,
    db: Write,
    validate_only: bool = False,
) -> Version | Valid:
    """Replace subject settings at the given revision."""
    return version(courses.update_subject(sid, revision, body, db))


@router.post("/subjects/{sid}/copy")
@mutation
def copy_subject(
    sid: UUID, body: courses.Subject, db: Write, validate_only: bool = False
) -> Version | Valid:
    """Shift dates to the new year and retain shared links. Excludes results and access grants."""
    return version(works.copy_subject(sid, body, db))


class Person(Id):
    name: str


class Group(Person):
    students: list[UUID]


@router.get("/teachers")
def list_teachers(db: Agent, page: Paging, q: str = "") -> Page[Person]:
    """Find active teachers by name for access grants."""
    return page(
        db.all(
            "select id,name from users where active and role='teacher' and name ilike :q order by name,id",
            q=f"%{q}%",
        )
    )


@router.get("/students")
def list_students(
    db: Agent, page: Paging, q: str = "", group: UUID | None = None
) -> Page[Id]:
    """Find active students by pseudonym or group. Names and account IDs are unavailable."""
    return page(
        db.all(
            """select alias id from student_aliases a join users u on u.id=a.student
         where active and cast(alias as text) ilike :q and (cast(:g as uuid) is null or exists
         (select 1 from members where uid=a.student and gid=:g)) order by alias""",
            q=f"%{q}%",
            g=group,
        )
    )


@router.get("/groups")
def list_groups(db: Agent, page: Paging, q: str = "") -> Page[Group]:
    """Find groups by name with pseudonymous member IDs."""
    return page(
        db.all(
            """select g.id,g.name,array(select alias from members m join student_aliases a
        on m.uid=a.student where m.gid=g.id order by alias) students from groups g
        where g.name ilike :q order by g.name,g.id""",
            q=f"%{q}%",
        )
    )


@router.get("/subjects/{sid}/access")
def get_access(sid: UUID, db: Agent) -> courses.Access:
    """Read directly enrolled pseudonyms and group IDs."""
    courses.subject(db, sid, "manage_access")
    return db.one(
        """select array(select alias from students join student_aliases on student=uid where subject=:s) students,
        array(select gid from cohorts where subject=:s) groups""",
        s=sid,
    )


@router.put("/subjects/{sid}/access")
@mutation
def replace_access(
    sid: UUID, body: courses.Access, db: Write, validate_only: bool = False
) -> Id | Valid:
    """Replace both lists. Supply pseudonymous student IDs and group IDs."""
    courses.subject(db, sid, "manage_access")
    students = {
        db.one("select student from student_aliases where alias=:a", a=a)["student"]
        for a in body.students
    }
    courses.access(sid, courses.Access(students=students, groups=body.groups), db)
    return {"id": sid}


@router.get("/subjects/{sid}/permissions")
def list_permissions(sid: UUID, db: Agent) -> list[courses.Permission]:
    """List explicit subject grants. Ownership is separate."""
    return courses.grants(sid, db)


@router.put("/subjects/{sid}/permissions")
@mutation
def set_teacher_permissions(
    sid: UUID, body: courses.Permission, db: Write, validate_only: bool = False
) -> Id | Valid:
    """Replace the selected teacher's rights. Empty rights revoke access."""
    check_user(db, body.uid, "teacher")
    courses.delegate(sid, body, db)
    return {"id": sid}


class WorkSummary(Version):
    subject: UUID
    title: str
    opensAt: datetime
    dueAt: datetime | None
    assessmentType: str | None
    opened: datetime | None


def summaries(db, courses_list):
    for s in courses_list:
        for w in db.all("select * from works where subject=:s order by id", s=s["id"]):
            d = w["data"]
            yield WorkSummary(
                **version(w),
                subject=s["id"],
                title=d["title"],
                assessmentType=d["assessmentType"],
                opened=w["opened"],
                opensAt=w["opened"] or d["opensAt"],
                dueAt=w["opened"] + timedelta(minutes=d["durationMinutes"])
                if w["opened"]
                else d["dueAt"],
            )


class Dashboard(BaseModel):
    subjects: list[SubjectInfo]
    assignments: list[WorkSummary]
    assessments: list[WorkSummary]


@router.get("/dashboard")
def dashboard(db: Agent) -> Dashboard:
    """Current semester in Moscow time, open assignments and upcoming assessments."""
    t = now().astimezone(courses.MOSCOW)
    y = t.year - int(t.month < 9)
    spring = (2, 5) <= (t.month, t.day) < (9, 1)
    rows = [
        s
        for s in courses.subjects(db, year=f"{y}/{y + 1}")
        if s["data"]["semesterNumber"] % 2 == int(not spring)
    ]
    items = list(summaries(db, rows))
    return Dashboard(
        subjects=[info(db, s) for s in rows],
        assignments=sorted(
            [w for w in items if not w.assessmentType and w.opensAt <= t < w.dueAt],
            key=lambda w: w.dueAt,
        ),
        assessments=sorted(
            [w for w in items if w.assessmentType and (not w.dueAt or w.dueAt >= t)],
            key=lambda w: w.opensAt,
        ),
    )
