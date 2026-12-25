from typing import Literal
from uuid import UUID

import yaml
from fastapi import APIRouter, Response
from pydantic import BaseModel, TypeAdapter

from .. import bank, imports, subjects, works
from .security import Agent, Write, mutation

router = APIRouter(tags=["YAML"])
Kind = Literal[
    "subject",
    "subjects",
    "tasks",
    "program",
    "quiz",
    "activities",
    "work",
    "works",
    "assessment",
    "assessments",
    "questions",
]


@router.get(
    "/imports/schemas/{kind}",
    response_class=Response,
    responses={200: {"content": {"application/yaml": {"schema": {"type": "string"}}}}},
)
def download_schema(kind: Kind, db: Agent):
    """Download a standalone YAML-encoded JSON Schema. References accept UUIDs and import aliases."""
    specs = {
        "subject": ("subjects", subjects.Subject),
        "subjects": ("subjects", subjects.Subject),
        "tasks": ("tasks", bank.Program),
        "program": ("activities", bank.Program),
        "quiz": ("activities", bank.Quiz),
        "activities": ("activities", bank.Program | bank.Quiz),
        "work": ("works", works.Work),
        "works": ("works", works.Work),
        "assessment": ("works", works.Work),
        "assessments": ("works", works.Work),
        "questions": ("questions", bank.Theory),
    }

    field, model = specs[kind]
    item = TypeAdapter(model).json_schema()
    definitions = item.pop("$defs", {})
    for obj in [item, *definitions.values()]:
        fields = obj.get("properties", {})
        for name in ("subject", "taskId", "quizId"):
            if name in fields:
                fields[name] = {"type": "string", "minLength": 1}
        if "taskIds" in fields:
            fields["taskIds"]["items"] = {"type": "string", "minLength": 1}
    for obj in definitions.values() if kind == "activities" else [item]:
        if "kind" in obj.get("properties", {}) or kind != "activities":
            obj["properties"]["id"] = {"type": "string", "pattern": r"\S"}
            if field == "activities":
                obj["required"].append("kind")
    if kind.startswith("assessment"):
        item["properties"]["assessmentType"] = {"enum": ["exam", "credit"]}
        item["required"].append("assessmentType")
        item["properties"]["dueAt"] = {"type": "null"}
    if kind in ("work", "works"):
        item["required"].extend(["title", "dueAt"])
        item["properties"]["assessmentType"] = {"type": "null"}
    array = {"type": "array", "items": item, "minItems": 1}
    if not kind.endswith("s"):
        array["maxItems"] = 1
    schema = {
        "type": "object",
        "additionalProperties": False,
        "required": [field],
        "properties": {field: array},
        "$defs": definitions,
    }
    body = (
        "# For AI: write a separate human-readable YAML file with two-space indentation and literal code blocks.\n"
        + yaml.safe_dump(schema, sort_keys=False, allow_unicode=True)
    )
    return Response(
        body,
        media_type="application/yaml",
        headers={"Content-Disposition": f'attachment; filename="{kind}.schema.yaml"'},
    )


class Preview(BaseModel):
    section: str
    title: str
    alias: str | None


@router.post("/imports/validate")
def preview_import(body: imports.Upload, db: Agent) -> list[Preview]:
    """Resolve references and validate in a rolled-back savepoint. No objects are retained."""
    savepoint = db.conn.begin_nested()
    try:
        preview = []
        imports.import_batch(body, db, preview)
        return preview
    finally:
        savepoint.rollback()


class Imported(BaseModel):
    created: list[UUID]
    links: dict[str, UUID]


@router.post("/imports")
@mutation
def import_yaml(body: imports.Upload, db: Write) -> Imported:
    """Import the entire YAML document atomically. Use links to resolve external aliases."""
    return imports.upload(body, db)
