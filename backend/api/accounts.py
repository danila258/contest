import secrets
from hashlib import sha256
from typing import Annotated, Literal
from uuid import UUID

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from backend.db import DB, require, transaction

router = APIRouter()
SESSION_SECONDS = 30 * 24 * 60 * 60
SESSION_COOKIE = "contest_session"
SESSION_PATH = "/api/v1/"
SESSION_HEADER = "X-Contest-Session"
hasher = PasswordHasher()
Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=250)
]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Password(Input):
    password: str = Field(min_length=8, max_length=256, pattern=r"\S")


class Login(Password):
    login: Name


class Account(Login):
    role: Literal["admin", "teacher", "student"]
    name: Name


class Profile(Input):
    name: Name
    login: Name


class Status(Input):
    active: bool


class Group(Input):
    name: Name
    students: set[UUID] = set()


Tx = Annotated[DB, Depends(transaction, scope="function")]


def digest(token):
    return sha256(token.encode()).hexdigest()


def authenticate(
    request: Request,
    db: Tx,
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))
    ],
):
    # Cookie requests require a non-simple header (no cross-origin forms).
    # Never fall back to a cookie for a broken Authorization header.
    browser = "authorization" not in request.headers
    tab = request.headers.get(SESSION_HEADER)
    if browser:
        token = tab and request.cookies.get(SESSION_COOKIE)
    else:
        token = credentials and credentials.credentials
    require(token, "Войдите в систему", 401)
    row = db.first(
        """select u.id,u.login,u.name,u.role,s.id as session from users u join sessions s
    on s.uid=u.id where active and digest=:d and expires>now()""",
        d=digest(token),
    )
    require(row, "Войдите в систему", 401)
    # A tab opened before an account switch must not act as the new user.
    if browser and not (request.scope["endpoint"] is me and tab == "restore"):
        require(tab == str(row["session"]), "Сеанс изменился", 401)
    db.user = row
    return db


Auth = Annotated[DB, Depends(authenticate, scope="function")]


def role(db, *roles):
    require(db.user["role"] in roles)


def admin(db: Auth):
    role(db, "admin")
    return db


Admin = Annotated[DB, Depends(admin, scope="function")]


@router.post("/auth/login")
def login(body: Login, db: Tx, request: Request, response: Response):
    row = db.first(
        "select * from users where active and login=:l for share", l=body.login
    )
    try:
        if row and hasher.verify(row["password"], body.password):
            browser = request.headers.get(SESSION_HEADER) == "login"
            if browser:
                require(
                    row["role"] != "admin",
                    "Для управления аккаунтами используйте API администратора.",
                )
            token = secrets.token_urlsafe(32)
            db.query(
                "insert into sessions(uid,digest,expires) values(:u,:d,now()+:ttl * interval '1 second')",
                u=row["id"],
                ttl=SESSION_SECONDS,
                d=digest(token),
            )
            if not browser:
                return {"token": token}
            # Origin preserves the browser scheme behind the HTTP reverse proxy.
            response.set_cookie(
                SESSION_COOKIE,
                token,
                max_age=SESSION_SECONDS,
                path=SESSION_PATH,
                httponly=True,
                samesite="strict",
                secure=request.url.scheme == "https"
                or request.headers.get("origin", "").startswith("https://"),
            )
            return {"ok": True}
    except VerifyMismatchError:
        pass
    require(False, "Неверный логин или пароль", 401)


@router.get("/auth/me")
def me(db: Auth):
    return db.user


@router.get("/auth/sessions")
def sessions(db: Auth):
    return db.all(
        "select id,expires from sessions where uid=:u and expires>now()",
        u=db.user["id"],
    )


@router.delete("/auth/sessions/{sid}")
def revoke(sid: UUID, db: Auth):
    db.query("delete from sessions where uid=:u and id=:s", u=db.user["id"], s=sid)


@router.post("/auth/logout")
def logout(db: Auth, request: Request, response: Response):
    if "authorization" not in request.headers:
        response.delete_cookie(
            SESSION_COOKIE, path=SESSION_PATH, httponly=True, samesite="strict"
        )
    revoke(db.user["session"], db)


def create_account(body, db):
    row = db.one(
        """insert into users(login,name,role,password) values(:login,:name,:role,:password)
    returning id,name,login,role,active""",
        **(body.model_dump() | {"password": hasher.hash(body.password)}),
    )
    if row["role"] == "student":
        db.query("insert into student_aliases(student) values(:u)", u=row["id"])
    if not hasattr(db, "user"):
        db.user = row
    db.audit("account", row["id"], role=body.role)
    return row


@router.post("/admin/users")
def create(body: Account, db: Admin):
    return create_account(body, db)


@router.put("/admin/users/{uid}")
def edit(uid: UUID, body: Profile, db: Admin):
    row = db.one(
        "update users set login=:login,name=:name where id=:u returning id,name,login",
        u=uid,
        **body.model_dump(),
    )
    db.audit("profile", uid, **body.model_dump())
    return row


@router.put("/admin/users/{uid}/password")
def reset(uid: UUID, body: Password, db: Admin):
    db.one(
        "update users set password=:p where id=:u returning id",
        p=hasher.hash(body.password),
        u=uid,
    )
    db.query("delete from sessions where uid=:u", u=uid)
    db.query(
        "update agent_keys set revoked=now() where teacher=:u and revoked is null",
        u=uid,
    )
    db.audit("reset", uid)


@router.put("/admin/users/{uid}/status")
def status(uid: UUID, body: Status, db: Admin):
    admins = db.all(
        "select id from users where role='admin' and active order by id for update"
    )
    require(
        body.active or any(r["id"] != uid for r in admins),
        "Нужен активный администратор",
        409,
    )
    db.one("update users set active=:a where id=:u returning id", a=body.active, u=uid)
    if not body.active:
        db.query("delete from sessions where uid=:u", u=uid)
        db.query(
            "update agent_keys set revoked=now() where teacher=:u and revoked is null",
            u=uid,
        )
    db.audit("active", uid, active=body.active)


@router.get("/users")
@router.get("/admin/users", dependencies=[Depends(admin, scope="function")])
def users(db: Auth, q: str = ""):
    role(db, "teacher", "admin")
    return db.all(
        """select id,name,login,role,active from users where (name ilike :q or login ilike :q)
    and (:admin or (active and role!='admin')) order by name""",
        q=f"%{q}%",
        admin=db.user["role"] == "admin",
    )


def check_user(db, uid, kind):
    require(
        db.first(
            "select id from users where id=:u and active and role=:k", u=uid, k=kind
        ),
        "Недопустимый пользователь",
        422,
    )


@router.get("/groups")
@router.get("/admin/groups", dependencies=[Depends(admin, scope="function")])
def groups(db: Auth, q: str = ""):
    role(db, "teacher", "admin")
    return db.all(
        """select g.*,array(select uid from members where gid=g.id) students
    from groups g where name ilike :q order by name""",
        q=f"%{q}%",
    )


@router.post("/admin/groups")
def new_group(body: Group, db: Admin):
    return group(
        db.one("insert into groups(name) values(:n) returning id", n=body.name)["id"],
        body,
        db,
    )


@router.put("/admin/groups/{gid}")
def group(gid: UUID, body: Group, db: Admin):
    db.one("update groups set name=:n where id=:g returning id", n=body.name, g=gid)
    db.query("delete from members where gid=:g", g=gid)
    for uid in body.students:
        check_user(db, uid, "student")
        db.query("insert into members values(:g,:u)", g=gid, u=uid)
    db.audit("group", gid, **body.model_dump(mode="json"))
    return {"id": gid}


@router.get("/admin/audit")
def audit(db: Admin):
    return db.all("select * from audit order by created desc")
