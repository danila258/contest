import json
import secrets
from datetime import datetime
from functools import wraps
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Request
from fastapi.encoders import jsonable_encoder
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from backend.db import DB, require

from .. import bank, subjects
from ..accounts import Auth, Input, Name, Tx, digest, role

keys = APIRouter(prefix="/agent-keys", tags=["Teacher API keys"])


class KeyInput(Input):
    name: Name
    days: int = Field(default=30, ge=1, le=30, strict=True)


class Key(BaseModel):
    id: UUID
    name: str
    created: datetime
    expires: datetime
    revoked: datetime | None


class Issued(Key):
    token: str


@keys.post("")
def issue_key(body: KeyInput, db: Auth) -> Issued:
    """Save the returned bearer token now. It cannot be retrieved later."""
    role(db, "teacher")
    uid = db.user["id"]
    db.one("select id from users where active and id=:u for share", u=uid)
    token = "contest_" + secrets.token_urlsafe(32)
    row = db.one(
        """insert into agent_keys(teacher,name,digest,expires)
        values(:u,:n,:d,now()+:days*interval '1 day') returning id,name,created,expires,revoked""",
        u=uid,
        n=body.name,
        d=digest(token),
        days=body.days,
    )
    db.audit("agent_key_issued", row["id"])
    return Issued(**row, token=token)


@keys.get("")
def list_keys(db: Auth) -> list[Key]:
    role(db, "teacher")
    return db.all(
        "select id,name,created,expires,revoked from agent_keys where teacher=:u order by created desc",
        u=db.user["id"],
    )


@keys.delete("/{kid}")
def revoke_key(kid: UUID, db: Auth):
    role(db, "teacher")
    db.one(
        "update agent_keys set revoked=coalesce(revoked,now()) where id=:k and teacher=:u returning id",
        k=kid,
        u=db.user["id"],
    )
    db.audit("agent_key_revoked", kid)


def authenticate(
    db: Tx,
    request: Request,
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))
    ],
):
    row = credentials and db.first(
        """select u.id,u.role,k.id agent,k.name,k.expires
        from agent_keys k join users u on u.id=k.teacher
        where u.active and u.role='teacher' and k.revoked is null and k.expires>now() and k.digest=:d""",
        d=digest(credentials.credentials),
    )
    require(row, "Invalid or expired agent key", 401)
    db.user = row
    db.operation = request.scope["route"].unique_id
    return db


Agent = Annotated[DB, Depends(authenticate, scope="function")]


def writing(
    db: Agent,
    request: Request,
    idempotency_key: Annotated[
        str | None, Header(min_length=1, max_length=128, pattern=r"^[!-~]+$")
    ] = None,
):
    # FastAPI normally ignores unknown query parameters. A misspelled
    # validation flag must never turn a preview into a real write.
    allowed = {field.alias for field in request.scope["route"].dependant.query_params}
    require(
        all(
            k in allowed and len(request.query_params.getlist(k)) == 1
            for k in request.query_params
        ),
        "Unknown or repeated query parameter",
        422,
    )
    db.request_key = idempotency_key
    return db


Write = Annotated[DB, Depends(writing, scope="function")]


def mutation(fn):
    """Keep receipts and business changes in the same request transaction."""

    @wraps(fn)
    def execute(**kwargs):
        db = kwargs["db"]
        agent = db.user["agent"]
        key = db.request_key
        if kwargs.get("validate_only"):
            savepoint = db.conn.begin_nested()
            try:
                fn(**kwargs)
                return {"validated": True}
            finally:
                savepoint.rollback()
        if key:
            params = jsonable_encoder({k: v for k, v in kwargs.items() if k != "db"})
            fingerprint = digest(json.dumps([db.operation, params], sort_keys=True))
            # Serialize concurrent retries even when there is no receipt yet.
            db.one(
                "select id from agent_keys where id=:a and revoked is null for update",
                a=agent,
            )
            old = db.first(
                "select * from agent_requests where agent=:a and request_key=:k",
                a=agent,
                k=key,
            )
            if old:
                require(
                    old["fingerprint"] == fingerprint,
                    "Idempotency key already used for a different request",
                    409,
                )
                for check in db.all(
                    "select subject,permission from agent_request_rights where agent=:a and request_key=:k",
                    a=agent,
                    k=key,
                ):
                    subjects.subject(db, check["subject"], check["permission"])
                if "mid" in kwargs and "revision" in kwargs:
                    bank.require_editor(
                        db,
                        db.one("select * from materials where id=:m", m=kwargs["mid"]),
                    )
                return old["receipt"]
        result = fn(**kwargs)
        db.audit(db.operation, result.get("id", agent))
        if key:
            db.query(
                "insert into agent_requests values(:a,:k,:f,:r)",
                a=agent,
                k=key,
                f=fingerprint,
                r=jsonable_encoder(result),
            )
            for sid, right in db.subject_checks:
                db.query(
                    "insert into agent_request_rights values(:a,:k,:s,:p)",
                    a=agent,
                    k=key,
                    s=sid,
                    p=right,
                )
        return result

    return execute
