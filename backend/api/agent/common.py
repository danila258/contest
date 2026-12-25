from typing import Annotated, Generic, Literal, TypeVar
from uuid import UUID

from fastapi import Depends, Query
from pydantic import BaseModel

T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int


class Window:
    def __init__(
        self,
        offset: int = Query(0, ge=0),
        limit: int = Query(50, ge=1, le=200),
        order: Literal["asc", "desc"] = "asc",
    ):
        self.offset = offset
        self.limit = limit
        self.desc = order == "desc"

    def __call__(self, rows):
        if self.desc:
            rows = rows[::-1]
        return {
            "items": rows[self.offset : self.offset + self.limit],
            "total": len(rows),
        }


Paging = Annotated[Window, Depends()]


class Id(BaseModel):
    id: UUID


class Version(Id):
    revision: int


class Valid(BaseModel):
    validated: Literal[True]


def version(row):
    return {"id": row["id"], "revision": row["revision"]}
