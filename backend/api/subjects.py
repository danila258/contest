from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from pydantic import Field, model_validator

from backend.db import now, require

from .accounts import Admin, Auth, Input, Name, admin, check_user, role

router = APIRouter()
MOSCOW = ZoneInfo("Europe/Moscow")
Right = Literal["view", "edit", "review", "manage_access"]
FULL = {"view", "edit", "review", "manage_access"}
MAX_SEMESTER = 9


class Subject(Input):
    title: Name
    academicYear: str = Field(pattern=r"^20\d\d/20\d\d$")
    # Keep already saved semesters readable, including in agent responses.
    semesterNumber: int = Field(
        ge=1, le=12, strict=True,
        description="Use 1–9. A stored semester from 10 to 12 may be kept unchanged.",
    )
    description: str = ""
    faq: str = ""
    review: str = ""
    color: Name = "teal"
    icon: Name = "terminal"

    @model_validator(mode="after")
    def year(self):
        if int(self.academicYear[:4]) + 1 != int(self.academicYear[-4:]):
            raise ValueError()
        return self


class Access(Input):
    students: set[UUID] = set()
    groups: set[UUID] = set()


class Owner(Input):
    uid: UUID


class Permission(Owner):
    rights: set[Right]


def rights(db, row):
    uid = db.user["id"]
    if row["owner"] == uid:
        return FULL
    r = db.first(
        "select rights from permissions where subject=:s and uid=:u", s=row["id"], u=uid
    )
    return set(r["rights"]) if r else set()


def allowed(db, sid):
    return db.first(
        """select uid from students where subject=:s and uid=:u union
    select uid from cohorts join members using(gid) where subject=:s and uid=:u""",
        s=sid,
        u=db.user["id"],
    )


def subject(db, sid, right="view", lock=False, administrative=False):
    row = db.one(
        "select * from subjects where id=:s" + (" for update" if lock else ""), s=sid
    )
    if db.user["role"] == "student":
        require(right == "view" and allowed(db, sid))
        row["data"].pop("review", None)
        return row
    if administrative and db.user["role"] == "admin":
        return row
    require(right in rights(db, row))
    db.subject_checks.add((sid, right))
    return row


@router.get("/admin/subjects")
def inventory(db: Admin):
    return db.all("select id,owner,data->>'title' title from subjects")


@router.put("/admin/subjects/{sid}/owner")
def transfer(sid: UUID, body: Owner, db: Admin):
    check_user(db, body.uid, "teacher")
    db.one("update subjects set owner=:u where id=:s returning id", s=sid, u=body.uid)
    db.query("delete from permissions where subject=:s and uid=:u", s=sid, u=body.uid)
    db.audit("transfer", sid, uid=str(body.uid))


@router.get(
    "/admin/subjects/{sid}/permissions", dependencies=[Depends(admin, scope="function")]
)
@router.get("/subjects/{sid}/permissions")
def grants(sid: UUID, db: Auth):
    subject(db, sid, "manage_access", administrative=True)
    return db.all("select uid,rights from permissions where subject=:s", s=sid)


@router.put(
    "/admin/subjects/{sid}/permissions", dependencies=[Depends(admin, scope="function")]
)
@router.put("/subjects/{sid}/permissions")
def delegate(sid: UUID, body: Permission, db: Auth):
    row = subject(db, sid, "manage_access", True, True)
    target = db.one("select role from users where id=:u and active", u=body.uid)
    if target["role"] == "admin":
        require(row["owner"] == db.user["id"] and body.rights <= {"view", "review"})
    else:
        require(target["role"] == "teacher")
    require(body.uid != row["owner"])
    actual = body.rights | {"view"} if body.rights else set()
    old = db.first(
        "select rights from permissions where subject=:s and uid=:u", s=sid, u=body.uid
    )
    if db.user["role"] != "admin":
        require((actual | set(old["rights"] if old else [])) <= rights(db, row))
    db.query("delete from permissions where subject=:s and uid=:u", s=sid, u=body.uid)
    if actual:
        db.query(
            "insert into permissions values(:s,:u,:r)",
            s=sid,
            u=body.uid,
            r=sorted(actual),
        )
    db.audit("permissions", sid, uid=str(body.uid), rights=sorted(actual))


@router.put("/subjects/{sid}/access")
def access(sid: UUID, body: Access, db: Auth):
    subject(db, sid, "manage_access", True)
    db.query("delete from students where subject=:s", s=sid)
    db.query("delete from cohorts where subject=:s", s=sid)
    for uid in body.students:
        check_user(db, uid, "student")
        db.query("insert into students values(:s,:u)", s=sid, u=uid)
    for gid in body.groups:
        db.query("insert into cohorts values(:s,:g)", s=sid, g=gid)
    db.audit("access", sid, **body.model_dump(mode="json"))


@router.get("/subjects/{sid}/access")
def roster(sid: UUID, db: Auth):
    subject(db, sid, "manage_access")
    return db.one(
        """select array(select uid from students where subject=:s) students,
    array(select gid from cohorts where subject=:s) groups""",
        s=sid,
    )


def semester_check(body, previous=None):
    require(
        body.semesterNumber <= MAX_SEMESTER or body.semesterNumber == previous,
        "Введите номер семестра от 1 до 9.",
        422,
    )


def year_check(body):
    today = now().astimezone(MOSCOW)
    start = today.year - int(today.month < 9)
    require(
        start <= int(body.academicYear[:4]) <= start + 3, "Недоступный учебный год", 422
    )


@router.post("/subjects")
def create_subject(body: Subject, db: Auth):
    role(db, "teacher")
    semester_check(body)
    year_check(body)
    return db.one(
        "insert into subjects(owner,data) values(:u,:d) returning *",
        u=db.user["id"],
        d=body.model_dump(),
    )


@router.put("/subjects/{sid}")
def update_subject(sid: UUID, revision: int, body: Subject, db: Auth):
    row = subject(db, sid, "edit", True)
    require(row["revision"] == revision, "Предмет изменён", 409)
    semester_check(body, row["data"]["semesterNumber"])
    if body.academicYear != row["data"]["academicYear"]:
        year_check(body)
        require(
            not db.first("select id from works where subject=:s", s=sid),
            "Скопируйте предмет с работами",
            409,
        )
    return db.one(
        "update subjects set data=:d,revision=revision+1 where id=:s returning *",
        s=sid,
        d=body.model_dump(),
    )


@router.get("/subjects/{sid}")
def get_subject(sid: UUID, db: Auth):
    return subject(db, sid)


@router.get("/subjects")
def subjects(db: Auth, q: str = "", year: str = "", semester: int = 0):
    rows = db.all("select * from subjects order by data->>'title'")
    result = []
    for row in rows:
        d = row["data"]
        if (
            q.casefold() not in d["title"].casefold()
            or year
            and year != d["academicYear"]
            or semester
            and semester != d["semesterNumber"]
        ):
            continue
        if rights(db, row) or allowed(db, row["id"]):
            result.append(subject(db, row["id"]))
    return result
