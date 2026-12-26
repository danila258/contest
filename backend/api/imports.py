import re
from datetime import datetime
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
        if self.check_event(yaml.AliasEvent) or self.peek_event().anchor:
            raise ValueError()
        return super().compose_node(parent, index)

    def construct_mapping(self, node, deep=False):
        result = super().construct_mapping(node, deep)
        if len(result) != len(node.value):
            raise ValueError()
        return result


# Match the browser's YAML boolean rules so e.g. off remains a check severity.
Loader.yaml_implicit_resolvers = {
    key: [(tag, pattern) for tag, pattern in rules if tag != "tag:yaml.org,2002:bool"]
    for key, rules in yaml.SafeLoader.yaml_implicit_resolvers.items()
}
Loader.add_implicit_resolver("tag:yaml.org,2002:bool", re.compile("^(true|false)$"), ["t", "f"])


def normalize(item):
    # The form schemas accept decimal strings for numeric text inputs.
    if not isinstance(item, dict):
        raise ValueError()
    for field in ("minutes", "attempts", "threshold", "semesterNumber", "durationMinutes"):
        value = item.get(field)
        if isinstance(value, str) and value.isdecimal() and not value.startswith("0"):
            item[field] = int(value)


def material(item):
    normalize(item)
    if item.get("kind") == "quiz":
        for question in item.get("questions", []):
            normalize(question)
            for answer in question.get("answers", []):
                if not isinstance(answer, dict):
                    raise ValueError()
                answer.setdefault("correct", False)
    elif "taskId" not in item and "quizId" not in item:
        if item.get("mode", "stdout") == "stdout":
            item.setdefault("cases", [{"input": "", "output": ""}])
        if item.get("mode") == "unit":
            sources = item.setdefault("sources", {})
            if not isinstance(sources, dict):
                raise ValueError()
            for name in ("main.cpp", "task_name.cpp", "task_name.h"):
                sources.setdefault(name, "")


def schedule(item):
    if not item.get("assessmentType") or not item.get("dueAt"):
        return
    start, end = (datetime.fromisoformat(str(item[k])) for k in ("opensAt", "dueAt"))
    minutes = (end - start).total_seconds() / 60
    if not minutes.is_integer() or item.get("durationMinutes", minutes) != minutes:
        raise ValueError()
    item["durationMinutes"] = int(minutes)
    del item["dueAt"]


@router.post("/imports")
def upload(body: Upload, db: Auth):
    return import_batch(body, db)


def import_batch(body, db, preview=None):
    role(db, "teacher")
    try:
        data = yaml.load(body.yaml, Loader=Loader)
        keys = ["subjects", "tasks", "activities", "questions", "works"]
        if isinstance(data, dict) and isinstance(data.get("_comment"), str):
            data.pop("_comment")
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
                normalize(item)
                if kind in ("tasks", "questions"):
                    item.pop("subject", None)
                alias = item.pop("id", None)
                if alias is not None and (
                    not isinstance(alias, str) or not alias.strip() or alias in links
                ):
                    raise ValueError()
                if kind == "subjects":
                    row = create_subject(Subject(**item), db)
                elif kind == "works":
                    schedule(item)
                    item["subject"] = links.get(item["subject"], item["subject"])
                    for activity in item.get("activities", []):
                        if not isinstance(activity, dict):
                            raise ValueError()
                        material(activity)
                        for key in ("taskId", "quizId"):
                            if key in activity:
                                activity[key] = links.get(activity[key], activity[key])
                    row = persist(db, Work(**item))
                elif kind == "questions":
                    item["taskIds"] = [links.get(k, k) for k in item.get("taskIds", [])]
                    row = save(db, Theory(**item))
                else:
                    material(item)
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
