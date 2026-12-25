from uuid import UUID

import yaml
from fastapi import APIRouter
from pydantic import Field

from backend.db import require

from .accounts import Auth, Input, role
from .bank import Program, Quiz, Theory, save
from .subjects import Subject, create_subject
from .works import Work, persist

router = APIRouter()


class Upload(Input):
    yaml: str = Field(max_length=2097152)
    links: dict[str, UUID] = {}


class Loader(yaml.SafeLoader):
    def compose_node(self, parent, index):
        if self.check_event(yaml.AliasEvent):
            raise ValueError()
        return super().compose_node(parent, index)

    def construct_mapping(self, node, deep=False):
        result = super().construct_mapping(node, deep)
        if len(result) != len(node.value):
            raise ValueError()
        return result


@router.post("/imports")
def upload(body: Upload, db: Auth):
    return import_batch(body, db)


def import_batch(body, db, preview=None):
    role(db, "teacher")
    try:
        data = yaml.load(body.yaml, Loader=Loader)
        keys = ["subjects", "tasks", "activities", "questions", "works"]
        if not isinstance(data, dict) or not data or data.keys() - set(keys):
            raise ValueError()
        links = dict(body.links)
        result = []
        for kind in keys:
            rows = data.get(kind, [])
            if not isinstance(rows, list):
                raise ValueError()
            for item in rows:
                if not isinstance(item, dict):
                    raise ValueError()
                alias = item.pop("id", None)
                if alias is not None and (
                    not isinstance(alias, str) or not alias.strip() or alias in links
                ):
                    raise ValueError()
                if kind == "subjects":
                    row = create_subject(Subject(**item), db)
                elif kind == "works":
                    item["subject"] = links.get(item["subject"], item["subject"])
                    for activity in item.get("activities", []):
                        if not isinstance(activity, dict):
                            raise ValueError()
                        for key in ("taskId", "quizId"):
                            if key in activity:
                                activity[key] = links.get(activity[key], activity[key])
                    row = persist(db, Work(**item))
                elif kind == "questions":
                    item["taskIds"] = [links.get(k, k) for k in item.get("taskIds", [])]
                    row = save(db, Theory(**item))
                else:
                    model = (
                        Quiz
                        if kind == "activities" and item["kind"] == "quiz"
                        else Program
                    )
                    row = save(db, model(**item))
                if preview is not None:
                    preview.append(
                        {"section": kind, "title": row["data"]["title"], "alias": alias}
                    )
                if alias:
                    links[alias] = row["id"]
                result.append(row["id"])
        require(result, "Файл пуст", 422)
        return {"created": result, "links": links}
    except (ValueError, TypeError, KeyError, RecursionError, yaml.YAMLError):
        require(False, "Проверьте поля и ссылки YAML", 422)
