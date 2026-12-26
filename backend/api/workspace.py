"""Session-only views. Keep student conditions and agent projections separate."""
from uuid import UUID

from fastapi import APIRouter

from backend.db import now, require

from . import subjects, works
from .accounts import Auth, Input, role
from .reviews import summary

router = APIRouter()


class Settings(Input):
    data: subjects.Subject | None = None
    revision: int | None = None
    source: UUID | None = None
    roster: subjects.Access | None = None
    previous: subjects.Access | None = None
    permissions: list[subjects.Permission] = []
    previousPermissions: list[subjects.Permission] = []


def teacher_grants(db, sid):
    return db.all(
        """select uid,rights from permissions join users on uid=users.id
        where subject=:s and role='teacher'""", s=sid
    )


def permissions_by_id(items):
    return {p.uid: p.rights for p in items}


@router.post("/workspace/subjects")
@router.put("/workspace/subjects/{sid}")
def settings(body: Settings, db: Auth, sid: UUID | None = None):
    role(db, "teacher")
    if sid:
        row = subjects.subject(db, sid, lock=True)
        require(row["revision"] == body.revision, "Предмет изменён", 409)
        if body.data:
            row = subjects.update_subject(sid, body.revision, body.data, db)
    else:
        require(body.data, "Укажите настройки предмета", 422)
        if body.source:
            source = subjects.subject(db, body.source, lock=True)
            require(source["revision"] == body.revision, "Предмет изменён", 409)
            row = works.copy_subject(body.source, body.data, db)
        else:
            row = subjects.create_subject(body.data, db)
    target = row["id"]
    if body.roster is not None or body.permissions or body.previousPermissions:
        existing = subjects.roster(target, db)
        old = {r["uid"]: set(r["rights"]) for r in teacher_grants(db, target)}
        if sid:
            require(
                subjects.Access(**existing) == body.previous
                and old == permissions_by_id(body.previousPermissions),
                "Доступ изменён. Откройте настройки заново.", 409
            )
        require(body.roster is not None, "Укажите списки доступа", 422)
        if subjects.Access(**existing) != body.roster:
            subjects.access(target, body.roster, db)
        new = permissions_by_id(body.permissions)
        for uid in old.keys() | new.keys():
            if old.get(uid) != new.get(uid):
                subjects.delegate(target, subjects.Permission(uid=uid, rights=new.get(uid, set())), db)
    return row


@router.get("/workspace")
def catalogue(db: Auth):
    role(db, "teacher", "student")
    teacher = db.user["role"] == "teacher"
    courses = subjects.subjects(db)
    assignments = []
    for course in courses:
        sid = course["id"]
        course["teacher"] = db.one("select name from users where id=:u", u=course["owner"])["name"]
        if teacher:
            course["rights"] = sorted(subjects.rights(db, course))
            course["groupNames"] = [g["name"] for g in db.all(
                "select name from groups join cohorts on groups.id=gid where subject=:s order by name", s=sid
            )]
            if "manage_access" in course["rights"]:
                course["roster"] = subjects.roster(sid, db)
                course["permissions"] = teacher_grants(db, sid)
        for row in db.all("select * from works where subject=:s", s=sid):
            if not teacher and row["data"]["assessmentType"] and not row["opened"]:
                continue
            item = works.visible(db, row)
            if teacher:
                item["locked"] = bool(works.active_lock(db, row["id"]))
                if row["opened"]:
                    item["plannedStart"] = row["data"]["opensAt"]
            elif item["start"]:
                start = db.one("select * from starts where id=:s", s=item["start"])
                item["progress"] = summary(db, start, False)
            assignments.append(item)
    return {"subjects": courses, "works": assignments, "serverTime": now()}
