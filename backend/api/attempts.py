from datetime import datetime, timedelta
from secrets import SystemRandom
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Body
from pydantic import StrictInt

from backend.db import now, require

from .accounts import Auth, Input, role
from .bank import filenames
from .subjects import subject
from .works import active_lock, conditions, read, snapshot

router = APIRouter()


def activity(start, pos):
    items = start["snapshot"]["activities"]
    require(0 <= pos < len(items), "Задание не найдено", 404)
    return items[pos]


def get_start(db, sid, review=False):
    row = db.one("select * from starts where id=:s for update", s=sid)
    if not review:
        require(db.user["id"] == row["uid"])
    subject(db, read(db, row["work"])["subject"], "review" if review else "view")
    return row


def latest(db, start):
    rows = db.all(
        """select distinct on (a.pos) a.pos,s.id,s.passed,s.created,s.score
    from submissions s join attempts a on a.id=s.attempt where a.start_id=:s and s.mode='grade'
    and s.passed is not null order by a.pos,s.created desc""",
        s=start["id"],
    )
    return {r["pos"]: r for r in rows}


def pending(db, aid):
    return db.first(
        "select payload from submissions where attempt=:a and mode='grade' and passed is null",
        a=aid,
    )


def unlocked(db, start, pos):
    results = latest(db, start)
    require(
        not start["snapshot"]["sequential"]
        or all(results.get(i, {}).get("passed") for i in range(pos)),
        "Выполните предыдущие задания",
        409,
    )
    return results


@router.post("/attempts/start/{wid}")
def start_work(wid: UUID, db: Auth, revision: int | None = None):
    role(db, "student")
    row = read(db, wid, True)
    subject(db, row["subject"])
    existing = db.first(
        "select * from starts where work=:w and uid=:u", w=wid, u=db.user["id"]
    )
    if not existing:
        require(not active_lock(db, wid), "Работу редактируют", 409)
        snap = snapshot(db, row)
        require(revision is None or revision == row["revision"], "Условия изменились. Обновите страницу.", 409)
        require(
            snap["activities"]
            and snap["dueAt"]
            and datetime.fromisoformat(snap["opensAt"])
            <= now()
            < datetime.fromisoformat(snap["dueAt"]),
            "Работа закрыта",
            409,
        )
        existing = db.one(
            "insert into starts(work,uid,snapshot) values(:w,:u,:d) returning *",
            w=wid,
            u=db.user["id"],
            d=snap,
        )
    return {"id": existing["id"], "data": conditions(existing["snapshot"])}


def draft(db, aid):
    return db.one("select * from drafts where attempt=:a", a=aid)


def present(db, start, a):
    item = activity(start, a["pos"])
    d = draft(db, a["id"])
    result = {
        k: a[k] for k in ("id", "deadline", "closed", "cursor", "question_end", "pos")
    }
    result.update(serverTime=now(), revision=d["revision"], pending=bool(pending(db, a["id"])))
    if item["kind"] == "program":
        return result | {"files": d["data"], "starter": item["sources"], "prompt": item["prompt"]}
    i = a["cursor"]
    q = item["questions"][i]
    options = [q["answers"][j]["text"] for j in a["ordering"][i]]
    return result | {
        "prompt": q["prompt"],
        "answers": options,
        "multiple": sum(answer["correct"] for answer in q["answers"]) > 1,
        "selected": d["data"].get(str(i), []),
    }


@router.post("/attempts/{sid}/activities/{pos}")
def begin(sid: UUID, pos: int, db: Auth):
    start = get_start(db, sid)
    item = activity(start, pos)
    results = unlocked(db, start, pos)
    previous = db.all(
        "select * from attempts where start_id=:s and pos=:p order by created desc",
        s=sid,
        p=pos,
    )
    if previous and not previous[0]["closed"]:
        a = previous[0]
        expire(db, start, a)
        return present(db, start, a)
    require(
        not previous or not pending(db, previous[0]["id"]), "Проверка уже идёт", 409
    )
    extra = db.first(
        "select * from grants where start_id=:s and pos=:p and not used and deadline>clock_timestamp() order by deadline",
        s=sid,
        p=pos,
    )
    quiz = item["kind"] == "quiz"
    limit = item["attempts"] if quiz else 1
    normal = sum(a["extra"] is None for a in previous)
    if not extra:
        require(
            normal < limit and not results.get(pos, {}).get("passed"),
            "Нет доступных попыток",
            409,
        )
    due = (
        extra["deadline"]
        if extra
        else datetime.fromisoformat(start["snapshot"]["dueAt"])
    )
    t = now()
    require(t < due, "Срок истёк", 409)
    if extra:
        db.query("update grants set used=true where id=:g", g=extra["id"])
    end = None
    order = []
    if quiz:
        for q in item["questions"]:
            choices = list(range(len(q["answers"])))
            if item["shuffle"]:
                SystemRandom().shuffle(choices)
            order.append(choices)
    if item.get("timer") == "question":
        end = min(due, t + timedelta(minutes=item["questions"][0]["minutes"]))
    elif item["minutes"]:
        due = min(due, t + timedelta(minutes=item["minutes"]))
    a = db.one(
        """insert into attempts(start_id,pos,deadline,ordering,question_end,extra)
    values(:s,:p,:d,:o,:e,:g) returning *""",
        s=sid,
        p=pos,
        d=due,
        o=order,
        e=end,
        g=extra and extra["id"],
    )
    db.query(
        "insert into drafts(attempt,data) values(:a,:d)",
        a=a["id"],
        d={} if quiz else item["sources"],
    )
    return present(db, start, a)


def context(db, aid, editing=True):
    sid = db.one("select start_id from attempts where id=:a", a=aid)["start_id"]
    start = get_start(db, sid)
    a = db.one("select * from attempts where id=:a", a=aid)
    unlocked(db, start, a["pos"])
    if editing:
        require(
            not a["closed"]
            and now() < min(a["deadline"], a["question_end"] or a["deadline"]),
            "Время истекло или попытка завершена",
            409,
        )
    else:
        expire(db, start, a)
    return start, a, activity(start, a["pos"])


@router.get("/attempts/{aid}")
def resume(aid: UUID, db: Auth):
    start, a, _ = context(db, aid, False)
    return present(db, start, a)


class Files(Input):
    files: dict[str, str]
    revision: StrictInt


class Selection(Input):
    question: StrictInt
    selected: list[StrictInt]
    revision: StrictInt


@router.put("/attempts/{aid}/draft")
def autosave(aid: UUID, body: Files | Selection, db: Auth):
    start, a, item = context(db, aid)
    d = draft(db, aid)
    require(body.revision == d["revision"], "Черновик изменён", 409)
    if item["kind"] == "quiz":
        require(
            isinstance(body, Selection)
            and body.question == a["cursor"]
            and len(set(body.selected)) == len(body.selected)
            and all(0 <= i < len(a["ordering"][a["cursor"]]) for i in body.selected),
            "Проверьте ответы",
            422,
        )
        data = d["data"] | {str(body.question): body.selected}
    else:
        require(
            isinstance(body, Files)
            and set(body.files) == filenames(item["mode"])
            and sum(len(s.encode()) for s in body.files.values()) <= 1048576,
            "Проверьте файлы",
            422,
        )
        data = body.files
    db.query(
        "update drafts set data=:d,revision=revision+1 where attempt=:a", a=aid, d=data
    )
    return present(db, start, a)


def move(db, a, item, i, t):
    end = (
        min(a["deadline"], t + timedelta(minutes=item["questions"][i]["minutes"]))
        if a["question_end"]
        else None
    )
    db.query(
        "update attempts set cursor=:i, question_end=:e where id=:a",
        i=i,
        e=end,
        a=a["id"],
    )
    a.update(cursor=i, question_end=end)


@router.post("/attempts/{aid}/questions/{index}")
def navigate(aid: UUID, index: int, db: Auth):
    start, a, item = context(db, aid)
    require(
        item["kind"] == "quiz"
        and 0 <= index < len(item["questions"])
        and (item["back"] or index == a["cursor"] + 1),
        "Переход недоступен",
        409,
    )
    move(db, a, item, index, now())
    return present(db, start, a)


def close(db, a):
    db.query("update attempts set closed=true where id=:a", a=a["id"])
    a["closed"] = True


def queue(db, uid, item, files, mode, aid=None, stdin=""):
    row = db.one(
        """insert into submissions(attempt,author,mode,material,revision,payload)
    values(:a,:u,:m,:mid,:r,:d) returning id""",
        a=aid,
        u=uid,
        m=mode,
        mid=item["material"],
        r=item["revision"],
        d={"files": files, "stdin": stdin},
    )
    for name, content in files.items():
        db.query("insert into sources values(:s,:n,:c)", s=row["id"], n=name, c=content)
    db.query("insert into jobs(submission) values(:s)", s=row["id"])
    return row


def submit(db, start, a):
    item = activity(start, a["pos"])
    aid = a["id"]
    d = draft(db, aid)["data"]
    if item["kind"] == "quiz":
        marks = []
        for i, q in enumerate(item["questions"]):
            selected = {a["ordering"][i][j] for j in d.get(str(i), [])}
            marks.append(
                selected == {j for j, v in enumerate(q["answers"]) if v["correct"]}
            )
        row = db.one(
            """insert into submissions(attempt,author,mode,payload,score,passed)
        values(:a,:u,'grade',:d,:score,:passed) returning id,score,passed""",
            a=aid,
            u=start["uid"],
            d={"answers": d, "marks": marks, "ordering": a["ordering"]},
            score=sum(marks),
            passed=sum(marks) >= item["threshold"],
        )
        close(db, a)
    else:
        require(not pending(db, aid), "Проверка уже идёт", 409)
        row = queue(db, start["uid"], item, d, "grade", aid)
    db.query("update starts set generation=generation+1 where id=:s", s=start["id"])
    return row


def check_revision(db, attempt, revision):
    if revision is not None:
        require(draft(db, attempt)["revision"] == revision, "Черновик изменён в другой вкладке. Обновите страницу.", 409)


@router.post("/submissions")
def send(attempt: UUID, db: Auth, revision: int | None = None):
    start, a, _ = context(db, attempt)
    check_revision(db, attempt, revision)
    return submit(db, start, a)


@router.post("/runs")
def run(
    attempt: UUID, db: Auth,
    stdin: str = Body("", embed=True, max_length=1048576),
    revision: int | None = None,
):
    start, _, item = context(db, attempt)
    require(item["kind"] == "program")
    check_revision(db, attempt, revision)
    return queue(
        db, start["uid"], item, draft(db, attempt)["data"], "run", attempt, stdin
    )


@router.post("/tasks/{mid}/reference")
def reference(mid: UUID, db: Auth):
    role(db, "teacher")
    item = db.one(
        """select v.* from versions v join materials m on m.id=v.material and v.revision=m.revision
    where m.id=:m and kind='program'""",
        m=mid,
    )
    ref = item["data"]["reference"]
    require(ref, "Нет эталонного решения", 422)
    if isinstance(ref, str):
        ref = item["data"]["sources"] | {
            "task_name.cpp" if item["data"]["mode"] == "unit" else "main.cpp": ref
        }
    return queue(db, db.user["id"], item, ref, "reference")


@router.post("/events")
def event(attempt: UUID, kind: Literal["tab", "window", "paste"], db: Auth):
    context(db, attempt)
    db.query("insert into events(attempt,kind) values(:a,:k)", a=attempt, k=kind)


def expire(db, start, a):
    if a["closed"]:
        return
    item = activity(start, a["pos"])
    t = now()
    while (
        a["question_end"]
        and a["question_end"] <= t
        and a["question_end"] < a["deadline"]
        and a["cursor"] + 1 < len(item["questions"])
    ):
        move(db, a, item, a["cursor"] + 1, a["question_end"])
    if t < min(a["deadline"], a["question_end"] or a["deadline"]):
        return
    if item["kind"] == "program":
        last = db.first(
            """select payload from submissions where attempt=:a and mode='grade'
        order by created desc limit 1""",
            a=a["id"],
        )
        if last and last["payload"]["files"] == draft(db, a["id"])["data"]:
            close(db, a)
            return
        if pending(db, a["id"]):
            return
    submit(db, start, a)
    close(db, a)
