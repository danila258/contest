from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from pydantic import AwareDatetime

from backend.db import now, require

from .accounts import Auth, Input
from .attempts import activity, close, expire, get_start, latest, pending
from .bank import Text
from .subjects import subject
from .works import read

router = APIRouter()


class Decision(Input):
    decision: Literal["approve", "revise", "comment"]
    comment: Text | Literal[""] = ""
    note: Text | Literal[""] = ""
    generation: int


class Extra(Input):
    deadline: AwareDatetime


def summary(db, start, teacher):
    results = latest(db, start)
    snap = start["snapshot"]
    passed = bool(snap["activities"]) and all(
        results.get(i, {}).get("passed") for i in range(len(snap["activities"]))
    )
    history = db.all(
        "select * from reviews where start_id=:s order by created desc", s=start["id"]
    )
    current = next(
        (
            r
            for r in history
            if r["generation"] == start["generation"] and r["decision"] != "comment"
        ),
        None,
    )
    waiting = db.first(
        """select 1 from submissions x join attempts a on x.attempt=a.id
    where a.start_id=:s and mode='grade' and x.passed is null""",
        s=start["id"],
    )
    approved = (
        passed
        and not waiting
        and (current["decision"] == "approve" if current else not snap["review"])
    )
    state = (
        "checking"
        if waiting
        else "approved"
        if approved
        else "revise"
        if current and current["decision"] == "revise"
        else "waiting"
        if passed
        else "started"
    )
    info = {
        "start": start["id"],
        "student": start["uid"],
        "generation": start["generation"],
        "latest": results,
        "state": state,
        "reviews": history
        if teacher
        else [
            {"comment": r["comment"], "created": r["created"]}
            for r in history
            if r["comment"]
        ],
        "attempts": db.all(
            "select id,pos,created,deadline,closed,extra from attempts where start_id=:s order by created",
            s=start["id"],
        ),
        "grants": db.all(
            "select pos,deadline,used from grants where start_id=:s", s=start["id"]
        ),
    }
    info["serverTime"] = t = now()
    checking_ids = {row["attempt"] for row in db.all(
        """select attempt from submissions x join attempts a on x.attempt=a.id
        where a.start_id=:s and mode='grade' and x.passed is null""", s=start["id"]
    )}
    info["availability"] = []
    for pos, item in enumerate(snap["activities"]):
        attempts = [a for a in info["attempts"] if a["pos"] == pos]
        active = next((a for a in attempts if not a["closed"]), None)
        grants = sorted(g["deadline"] for g in info["grants"]
                        if g["pos"] == pos and not g["used"] and g["deadline"] > t)
        remaining = item.get("attempts", 1) - sum(a["extra"] is None for a in attempts)
        if results.get(pos, {}).get("passed") or t >= datetime.fromisoformat(snap["dueAt"]):
            remaining = 0
        blocked = snap["sequential"] and not all(
            results.get(i, {}).get("passed") for i in range(pos)
        )
        checking = bool(attempts and attempts[-1]["id"] in checking_ids)
        info["availability"].append({
            "checking": checking, "remaining": remaining + len(grants), "extensions": grants,
            "active": active and active["id"], "blocked": blocked,
            "canBegin": bool(not blocked and (active or (not checking and (remaining or grants)))),
        })
    if teacher:
        info["successful"] = [r["pos"] for r in db.all(
            """select distinct pos from submissions x join attempts a on x.attempt=a.id
            where start_id=:s and mode='grade' and x.passed""", s=start["id"]
        )]
        info["history"] = db.all(
            """select a.pos,x.id,x.created,x.passed,x.score,j.status from submissions x
            join attempts a on x.attempt=a.id left join jobs j on j.submission=x.id
            where start_id=:s and mode='grade' order by x.created""", s=start["id"]
        )
    sent = db.one(
        """select count(distinct a.pos) total,max(x.created) last_sent from submissions x
    join attempts a on x.attempt=a.id where a.start_id=:s and x.mode='grade'""",
        s=start["id"],
    )
    info["submittedAt"] = (
        sent["last_sent"]
        if not snap["assessmentType"] or sent["total"] == len(snap["activities"])
        else None
    )
    if teacher:
        info["compiled"] = db.one(
            """select count(*) n from (select distinct on(a.pos) x.id
        from submissions x join attempts a on a.id=x.attempt where a.start_id=:s and x.mode='grade'
        and x.passed is not null order by a.pos,x.created desc) latest
        where (select bool_and(verdict='ok') from stages where submission=latest.id and name='compile')""",
            s=start["id"],
        )["n"]
        info["snapshot"] = snap
    return info


@router.get("/reviews")
def statistics(work: UUID, db: Auth):
    return roster_statistics(work, db, pseudonymous=False)


def roster_statistics(work, db, *, pseudonymous):
    w = read(db, work)
    subject(db, w["subject"], "review")
    identity = (
        "a.alias, array(select gid from members where uid=u.id order by gid) as groups"
        if pseudonymous
        else "u.id,u.name,array(select name from groups join members on groups.id=gid where uid=u.id order by name) as groups"
    )
    rows = db.all(
        f"""select {identity},s.id as start_id from users u join student_aliases a on a.student=u.id
        left join starts s on s.uid=u.id and s.work=:w
    where s.id is not null or u.id in (select uid from students where subject=:c union
    select uid from cohorts join members using(gid) where subject=:c) order by {"a.alias" if pseudonymous else "u.name"}""",
        w=work,
        c=w["subject"],
    )
    for row in rows:
        if row["start_id"]:
            row.update(
                summary(
                    db,
                    db.one("select * from starts where id=:s", s=row["start_id"]),
                    True,
                )
            )
    return rows


@router.get("/reviews/{sid}")
def review(sid: UUID, db: Auth):
    teacher = db.user["role"] != "student"
    return summary(db, get_start(db, sid, teacher), teacher)


@router.post("/reviews/{sid}")
def decide(sid: UUID, body: Decision, db: Auth):
    start = get_start(db, sid, True)
    info = summary(db, start, True)
    require(
        body.generation == start["generation"] and info["state"] != "checking",
        "Работа изменилась или проверяется",
        409,
    )
    if body.decision == "approve":
        require(
            len(info["latest"]) == len(start["snapshot"]["activities"])
            and all(r["passed"] for r in info["latest"].values()),
            "Не все задания зачтены",
            409,
        )
    db.query(
        """insert into reviews(start_id,generation,reviewer,decision,comment,note)
    values(:s,:generation,:u,:decision,:comment,:note)""",
        s=sid,
        u=db.user["id"],
        **body.model_dump(),
    )
    db.audit("review", sid, decision=body.decision, generation=body.generation)
    return summary(db, start, True)


@router.post("/reviews/{sid}/extra/{pos}")
def extra(sid: UUID, pos: int, body: Extra, db: Auth):
    start = get_start(db, sid, True)
    item = activity(start, pos)
    require(body.deadline > now(), "Укажите будущий срок", 422)
    a = db.first(
        "select * from attempts where start_id=:s and pos=:p and not closed",
        s=sid,
        p=pos,
    )
    if a:
        expire(db, start, a)
        if not a["closed"]:
            require(
                item["kind"] == "program" and not pending(db, a["id"]),
                "Попытка ещё активна",
                409,
            )
            close(db, a)
    db.audit("extra", sid, pos=pos, deadline=body.deadline.isoformat())
    return db.one(
        "insert into grants(start_id,pos,deadline) values(:s,:p,:d) returning *",
        s=sid,
        p=pos,
        d=body.deadline,
    )


@router.get("/events")
def events(sid: UUID, db: Auth):
    get_start(db, sid, True)
    return db.all(
        "select e.* from events e join attempts a on a.id=e.attempt where start_id=:s order by e.created",
        s=sid,
    )


@router.get("/submissions")
def history(sid: UUID, db: Auth):
    teacher = db.user["role"] != "student"
    get_start(db, sid, teacher)
    return db.all(
        """select a.pos,x.id,x.attempt,x.mode,x.created,x.passed,x.score,j.status
    from submissions x join attempts a on a.id=x.attempt left join jobs j on j.submission=x.id
    where start_id=:s and (mode='grade' or author=:u) order by x.created desc""",
        s=sid,
        u=db.user["id"],
    )


@router.get("/submissions/{sub}")
@router.get("/runs/{sub}")
def result(sub: UUID, db: Auth):
    row = db.one(
        """select x.*,j.status from submissions x left join jobs j on j.submission=x.id where x.id=:s""",
        s=sub,
    )
    own = row["author"] == db.user["id"]
    full = row["mode"] != "grade" or not own
    if row["mode"] != "grade":
        require(own)
    logs = False
    if row["attempt"]:
        a = db.one("select * from attempts where id=:a", a=row["attempt"])
        start = get_start(db, a["start_id"], not own)
        logs = activity(start, a["pos"]).get("logs", False)
    if not full and "marks" in row["payload"]:
        row["payload"] = {}
    stages = db.all(
        "select name,verdict,log from stages where submission=:s order by pos", s=sub
    )
    for stage in stages:
        if not full:
            log = stage.pop("log")
            stage["severity"] = log.get("severity", "block")
            if stage["verdict"] != "ok":
                stage["message"] = {
                    "timeout": "Превышено время выполнения",
                    "memory_limit": "Превышен лимит памяти",
                    "output_limit": "Превышен лимит вывода",
                    "wrong_answer": "Неверный ответ",
                }.get(stage["verdict"], "Ошибка на этапе проверки")
    row["stages"] = stages if full or logs else []
    return row


@router.get("/submissions/{sub}/log")
def download(sub: UUID, db: Auth):
    return JSONResponse(
        jsonable_encoder(result(sub, db)),
        headers={"Content-Disposition": 'attachment; filename="result.json"'},
    )
