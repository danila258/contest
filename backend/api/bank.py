from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter
from pydantic import Field, StringConstraints, model_validator

from backend.db import require

from .accounts import Auth, Input, Name, check_user, role

router = APIRouter()
Positive = Annotated[int, Field(strict=True, ge=1, le=525600)]
Text = Annotated[str, StringConstraints(pattern=r"\S", max_length=1048576)]
Severity = Literal["off", "warn", "block"]


class Checks(Input):
    format: Severity = "block"
    static: Severity = "warn"
    dynamic: Severity = "warn"


class Stdout(Input):
    input: str = ""
    output: str


class Unit(Input):
    code: Text


def filenames(mode):
    return (
        {"main.cpp", "task_name.cpp", "task_name.h"} if mode == "unit" else {"main.cpp"}
    )


class Program(Input):
    kind: Literal["program"] = "program"
    title: Name
    prompt: Text
    mode: Literal["stdout", "unit", "none"] = "stdout"
    sources: dict[str, str] = {"main.cpp": ""}
    cases: list[Stdout | Unit] = []
    reference: str | dict[str, str] = ""
    minutes: Positive | Literal[""] = ""
    logs: bool = False
    checks: Checks = Checks()

    @model_validator(mode="after")
    def valid(self):
        if set(self.sources) != filenames(self.mode) or bool(self.cases) != (
            self.mode != "none"
        ):
            raise ValueError()
        if any(isinstance(c, Unit) != (self.mode == "unit") for c in self.cases):
            raise ValueError()
        if isinstance(self.reference, dict) and set(self.reference) != filenames(
            self.mode
        ):
            raise ValueError()
        return self


class Answer(Input):
    text: Text
    correct: bool


class Question(Input):
    prompt: Text
    minutes: Positive = 5
    answers: list[Answer]


class Quiz(Input):
    kind: Literal["quiz"] = "quiz"
    title: Name
    questions: list[Question]
    threshold: Positive = 1
    attempts: Positive = 1
    shuffle: bool = True
    back: bool = False
    timer: Literal["whole", "question"] = "whole"
    minutes: Positive = 30

    @model_validator(mode="after")
    def valid(self):
        if (
            self.threshold > len(self.questions)
            or self.back
            and self.timer == "question"
            or any(not any(a.correct for a in q.answers) for q in self.questions)
        ):
            raise ValueError()
        return self


class Theory(Input):
    kind: Literal["theory"] = "theory"
    title: Name
    prompt: Text
    taskIds: list[UUID] = []


def require_editor(db, m):
    uid = db.user["id"]
    require(
        m["creator"] == uid
        or db.first(
            "select 1 from collaborators where material=:m and uid=:u", m=m["id"], u=uid
        )
    )


def save(db, body, mid=None, revision=None):
    role(db, "teacher")
    uid = db.user["id"]
    if mid:
        m = db.one("select * from materials where id=:m for update", m=mid)
        require_editor(db, m)
        require(
            m["revision"] == revision and m["kind"] == body.kind,
            "Материал изменён",
            409,
        )
        row = db.one(
            "update materials set revision=revision+1 where id=:m returning *", m=mid
        )
    else:
        row = db.one(
            "insert into materials(creator,kind) values(:u,:k) returning *",
            u=uid,
            k=body.kind,
        )
    data = body.model_dump(mode="json")
    key = {"m": row["id"], "r": row["revision"]}
    db.query(
        "insert into material_versions values(:m,:r,:d)",
        **key,
        d=body.model_dump(mode="json", exclude={"cases", "questions"}),
    )
    for pos, case in enumerate(data.get("cases", [])):
        db.query("insert into test_cases values(:m,:r,:pos,:d)", **key, pos=pos, d=case)
    for pos, q in enumerate(data.get("questions", [])):
        db.query(
            "insert into quiz_questions values(:m,:r,:pos,:prompt,:minutes)",
            **key,
            pos=pos,
            prompt=q["prompt"],
            minutes=q["minutes"],
        )
        for index, answer in enumerate(q["answers"]):
            db.query(
                "insert into answer_options values(:m,:r,:pos,:i,:text,:correct)",
                **key,
                pos=pos,
                i=index,
                **answer,
            )
    for task in data.get("taskIds", []):
        db.one("select id from materials where id=:m and kind='program'", m=task)
        db.query(
            "insert into question_tasks values(:m,:r,:t)",
            m=row["id"],
            r=row["revision"],
            t=task,
        )
    return row | {"data": data}


@router.put("/materials/{mid}/collaborators")
def collaborators(mid: UUID, teachers: set[UUID], db: Auth):
    role(db, "teacher")
    m = db.one("select * from materials where id=:m for update", m=mid)
    require(m["creator"] == db.user["id"])
    db.query("delete from collaborators where material=:m", m=mid)
    for uid in teachers:
        check_user(db, uid, "teacher")
        db.query("insert into collaborators values(:m,:u)", m=mid, u=uid)
    db.audit("collaborators", mid, teachers=list(map(str, teachers)))


def list_materials(db, kind, q="", subject=None, mid=None):
    role(db, "teacher")
    rows = db.all(
        """select m.*,v.data,(m.creator=:viewer or exists(select 1 from collaborators where material=m.id and uid=:viewer)) as editable from materials m join versions v on v.material=m.id and v.revision=m.revision
    where m.kind=:k and (v.data->>'title' ilike :q or v.data->>'prompt' ilike :q
        or exists (select 1 from quiz_questions qq where qq.material=m.id and qq.revision=m.revision and qq.prompt ilike :q))
        and (cast(:mid as uuid) is null or m.id=:mid) order by m.id""",
        k=kind,
        viewer=db.user["id"],
        mid=mid,
        q=f"%{q}%",
    )
    result = []
    for m in rows:
        links = db.all(
            """select w.id,w.subject,w.data->>'title' title,s.data->>'title' course from activities a
        join works w on a.work=w.id join subjects s on s.id=w.subject
        where a.material=:m and (s.owner=:u or exists(select 1 from permissions p where p.subject=s.id and p.uid=:u))
        order by course""",
            u=db.user["id"],
            m=m["id"],
        )
        if not subject or any(w["subject"] == subject for w in links):
            result.append(m | {"works": links})
    return sorted(
        result,
        key=lambda m: (
            not m["works"],
            m["works"][0]["course"] if m["works"] else "",
            m["data"]["title"],
        ),
    )


def routes(path, model, kind):
    @router.post(path)
    def create(body: model, db: Auth):
        return save(db, body)

    @router.put(path + "/{mid}")
    def edit(mid: UUID, revision: int, body: model, db: Auth):
        return save(db, body, mid, revision)

    @router.get(path)
    def bank(
        db: Auth, q: str = "", subject: UUID | None = None, mid: UUID | None = None
    ):
        return list_materials(db, kind, q, subject, mid)

    @router.get(path + "/{mid}")
    def detail(mid: UUID, db: Auth):
        rows = bank(db, mid=mid)
        require(rows, "Материал не найден", 404)
        return rows[0]


routes("/tasks", Program, "program")
routes("/quizzes", Quiz, "quiz")
routes("/questions", Theory, "theory")
