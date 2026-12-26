from datetime import datetime, timedelta
from typing import Literal
from uuid import UUID

from fastapi import APIRouter
from pydantic import field_validator

from backend.db import require

from .accounts import Auth, Input, Name, role
from .bank import Positive, Program, Quiz, save
from .subjects import MOSCOW, Subject, create_subject, subject, subjects

router = APIRouter()


class TaskLink(Input):
    taskId: UUID


class QuizLink(Input):
    quizId: UUID


class Work(Input):
    subject: UUID
    title: Name | None = None
    description: str = ""
    opensAt: datetime
    dueAt: datetime | None = None
    sequential: bool = True
    review: bool = True
    assessmentType: Literal["exam", "credit"] | None = None
    durationMinutes: Positive = 90
    retake: bool = False
    activities: list[TaskLink | QuizLink | Quiz | Program] = []

    @field_validator("opensAt", "dueAt")
    @classmethod
    def local(cls, v):
        if v:
            return v.astimezone(MOSCOW) if v.tzinfo else v.replace(tzinfo=MOSCOW)


def read(db, wid, lock=False):
    return db.one(
        "select * from works where id=:w" + (" for update" if lock else ""), w=wid
    )


def active_lock(db, wid):
    return db.first(
        "select * from locks where work=:w and expires>clock_timestamp()", w=wid
    )


@router.post("/assignments/{wid}/lock")
@router.post("/assessments/{wid}/lock")
def acquire(wid: UUID, db: Auth, token: UUID | None = None):
    subject(db, read(db, wid, True)["subject"], "edit")
    old = active_lock(db, wid)
    if old:
        require(
            old["uid"] == db.user["id"] and old["token"] == token,
            "Работу редактируют",
            409,
        )
        return db.one(
            "update locks set expires=now()+interval '2 minutes' where work=:w returning *",
            w=wid,
        )
    db.query("delete from locks where work=:w", w=wid)
    return db.one(
        "insert into locks(work,uid,expires) values(:w,:u,now()+interval '2 minutes') returning *",
        w=wid,
        u=db.user["id"],
    )


@router.delete("/assignments/{wid}/lock")
@router.delete("/assessments/{wid}/lock")
def release(wid: UUID, token: UUID, db: Auth):
    db.one(
        "delete from locks where work=:w and token=:t and uid=:u and expires>clock_timestamp() returning work",
        w=wid,
        t=token,
        u=db.user["id"],
    )


def persist(db, b, old=None):
    role(db, "teacher")
    s = subject(db, b.subject, "edit", True)["data"]
    y = int(s["academicYear"][:4])
    for date in (b.opensAt, b.dueAt):
        if date:
            require(date.year - int(date.month < 9) == y, "Дата вне учебного года", 422)
    number = None
    if b.assessmentType:
        require(
            b.opensAt.strftime("%H:%M")
            in {"09:00", "10:40", "12:40", "14:20", "16:20", "18:00", "19:40"}
            and not b.opensAt.second
            and not b.opensAt.microsecond,
            "Выберите время начала пары",
            422,
        )
        end = b.opensAt + timedelta(minutes=b.durationMinutes)
        require(end.year - int(end.month < 9) == y, "Дата вне учебного года", 422)
        require(not b.dueAt, "Срок определяется при открытии", 422)
        b.title = (
            ("Экзамен" if b.assessmentType == "exam" else "Зачёт") + " · " + s["title"]
        )
        if b.retake:
            number = (old and old["retake"]) or db.one(
                """select coalesce(max(retake),0)+1 n from works
            where subject=:s and data->>'assessmentType'=:k""",
                s=b.subject,
                k=b.assessmentType,
            )["n"]
            b.title += f" · Пересдача №{number}"
    else:
        require(
            b.title and b.dueAt and b.opensAt < b.dueAt and not b.retake,
            "Проверьте название и сроки",
            422,
        )
    data = b.model_dump(mode="json", exclude={"activities", "subject"})
    if old:
        require(
            old["subject"] == b.subject
            and old["data"]["assessmentType"] == b.assessmentType,
            "Нельзя менять предмет или вид",
            422,
        )
        if old["opened"]:
            require(
                b.durationMinutes == old["data"]["durationMinutes"],
                "Отсчёт уже начат",
                409,
            )
        row = db.one(
            "update works set data=:d,revision=revision+1,retake=:n where id=:w returning *",
            w=old["id"],
            d=data,
            n=number,
        )
        db.query("delete from activities where work=:w", w=row["id"])
    else:
        row = db.one(
            "insert into works(subject,data,retake) values(:s,:d,:n) returning *",
            s=b.subject,
            d=data,
            n=number,
        )
    for i, a in enumerate(b.activities):
        if isinstance(a, (QuizLink, TaskLink)):
            mid = a.quizId if isinstance(a, QuizLink) else a.taskId
            db.one(
                "select id from materials where id=:m and kind=:k",
                m=mid,
                k="quiz" if isinstance(a, QuizLink) else "program",
            )
        else:
            mid = save(db, a)["id"]
        db.query("insert into activities values(:w,:i,:m)", w=row["id"], i=i, m=mid)
    return row


def snapshot(db, row):
    d = row["data"].copy()
    if row["opened"]:
        d["opensAt"] = row["opened"].isoformat()
        d["dueAt"] = (
            row["opened"] + timedelta(minutes=d["durationMinutes"])
        ).isoformat()
    items = db.all(
        """select a.material,m.revision,v.data from activities a join materials m on m.id=a.material
    join versions v on v.material=m.id and v.revision=m.revision where a.work=:w order by a.pos""",
        w=row["id"],
    )
    return d | {
        "revision": row["revision"],
        "activities": [
            i["data"] | {"material": str(i["material"]), "revision": i["revision"]}
            for i in items
        ],
    }


def conditions(snap):
    fields = {
        "title",
        "kind",
        "minutes",
        "threshold",
        "back",
        "attempts",
        "timer",
        "mode",
    }
    items = []
    for a in snap["activities"]:
        item = {k: v for k, v in a.items() if k in fields}
        if a["kind"] == "quiz":
            item["questionCount"] = len(a["questions"])
            if a["timer"] == "question":
                item["questionMinutes"] = [q["minutes"] for q in a["questions"]]
        items.append(item)
    return snap | {"activities": items}


def visible(db, row):
    subject(db, row["subject"])
    if db.user["role"] == "student":
        require(not row["data"]["assessmentType"] or row["opened"])
        start = db.first(
            "select id,snapshot from starts where work=:w and uid=:u",
            w=row["id"],
            u=db.user["id"],
        )
        data = conditions(start["snapshot"] if start else snapshot(db, row))
        return {
            "id": row["id"],
            "subject": row["subject"],
            "data": data,
            "start": start and start["id"],
            "locked": bool(active_lock(db, row["id"])),
        }
    return row | {"data": snapshot(db, row)}


@router.post("/assessments/{wid}/open")
def opening(wid: UUID, db: Auth):
    row = read(db, wid, True)
    subject(db, row["subject"], "edit")
    require(
        row["data"]["assessmentType"] and not active_lock(db, wid),
        "Открытие недоступно",
        409,
    )
    return db.one(
        "update works set opened=coalesce(opened,clock_timestamp()) where id=:w returning opened",
        w=wid,
    )


def duplicate(db, row, target, shift=0):
    d = row["data"].copy()
    for key in ["opensAt", "dueAt"]:
        if d[key]:
            dt = datetime.fromisoformat(d[key]).astimezone(MOSCOW)
            try:
                d[key] = dt.replace(year=dt.year + shift)
            except ValueError:
                d[key] = dt.replace(year=dt.year + shift, day=28)
    links = [
        {"quizId" if a["kind"] == "quiz" else "taskId": a["material"]}
        for a in snapshot(db, row)["activities"]
    ]
    return persist(db, Work(**d, subject=target, activities=links))


@router.post("/subjects/{sid}/copy")
def copy_subject(sid: UUID, body: Subject, db: Auth):
    src = subject(db, sid, "view", True)
    target = create_subject(body, db)
    for row in db.all("select * from works where subject=:s order by retake", s=sid):
        duplicate(
            db,
            row,
            target["id"],
            int(body.academicYear[:4]) - int(src["data"]["academicYear"][:4]),
        )
    return target


def endpoints(path, assessment):
    def check(data):
        require(bool(data["assessmentType"]) == assessment, "Неверный вид работы", 422)

    @router.post(path)
    def create(body: Work, db: Auth):
        check(body.model_dump())
        return persist(db, body)

    @router.get(path)
    def listing(db: Auth, subject_id: UUID | None = None, q: str = "", kind: str = ""):
        result = []
        for s in subjects(db):
            if subject_id and s["id"] != subject_id:
                continue
            for row in db.all("select * from works where subject=:s", s=s["id"]):
                k = row["data"]["assessmentType"]
                if (
                    bool(k) != assessment
                    or kind
                    and k != kind
                    or assessment
                    and not row["opened"]
                    and db.user["role"] == "student"
                ):
                    continue
                item = visible(db, row)
                if q.casefold() in item["data"]["title"].casefold():
                    result.append(item)
        return result

    @router.get(path + "/{wid}")
    def detail(wid: UUID, db: Auth):
        row = read(db, wid)
        check(row["data"])
        return visible(db, row)

    @router.put(path + "/{wid}")
    def edit(wid: UUID, revision: int, token: UUID, body: Work, db: Auth):
        row = read(db, wid, True)
        check(row["data"])
        require(row["revision"] == revision, "Работа изменена", 409)
        release(wid, token, db)
        return persist(db, body, row)

    @router.post(path + "/{wid}/copy")
    def copy(wid: UUID, db: Auth, revision: int | None = None, body: Work | None = None):
        row = read(db, wid, True)
        check(row["data"])
        require(revision is None or revision == row["revision"], "Работа изменена", 409)
        if body:
            check(body.model_dump())
            require(body.subject == row["subject"], "Выберите исходный предмет", 422)
            return persist(db, body)
        return duplicate(db, row, row["subject"])


endpoints("/assignments", False)
endpoints("/assessments", True)
