import os
from datetime import UTC, datetime

from fastapi import HTTPException
from psycopg.types.json import Jsonb
from sqlalchemy import create_engine, text

engine = create_engine(
    os.environ["DATABASE_URL"], pool_pre_ping=True, hide_parameters=True
)


def now():
    return datetime.now(UTC)


def require(condition, message="Нет доступа", status=403):
    if not condition:
        raise HTTPException(status, message)


class DB:
    def __init__(self, conn):
        self.conn = conn
        self.subject_checks = set()

    def query(self, sql, **params):
        values = {
            k: Jsonb(v) if isinstance(v, (list, dict)) else v for k, v in params.items()
        }
        return self.conn.execute(text(sql), values)

    def all(self, sql, **params):
        return [dict(row) for row in self.query(sql, **params).mappings()]

    def first(self, sql, **params):
        row = self.query(sql, **params).mappings().first()
        return dict(row) if row else None

    def one(self, sql, **params):
        row = self.first(sql, **params)
        require(row, "Запись не найдена", 404)
        return row

    def audit(self, action, target, **details):
        self.query(
            "insert into audit(actor,action,target,details,agent) values(:a,:b,:c,:d,:agent)",
            agent=self.user.get("agent"),
            a=self.user["id"],
            b=action,
            c=target,
            d=details,
        )


def transaction():
    with engine.begin() as conn:
        yield DB(conn)
