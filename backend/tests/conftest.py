import os
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient

from backend.api.main import app
from backend.api.subjects import MOSCOW
from backend.bootstrap import bootstrap
from backend.db import DB, engine, now


@pytest.fixture(scope="session")
def schema():
    # Keep tests isolated even when the database already contains records.
    name = "test_" + uuid4().hex
    with engine.begin() as conn:
        conn.exec_driver_sql("create schema " + name)
    engine.dispose()
    old = os.environ.get("PGOPTIONS", "")
    os.environ["PGOPTIONS"] = "-c search_path=" + name
    try:
        with engine.connect() as conn:
            assert conn.exec_driver_sql("select current_schema()").scalar() == name
        command.upgrade(Config("alembic.ini"), "head")
        yield
    finally:
        engine.dispose()
        os.environ["PGOPTIONS"] = old
        with engine.begin() as conn:
            conn.exec_driver_sql("drop schema " + name + " cascade")


class Client:
    def __init__(self):
        self.http = TestClient(app)
        self.tokens = {}
        self.ids = {}

    def call(self, user, method, path, data=None, status=200):
        response = self.http.request(
            method,
            "/api/v1/" + path,
            json=data,
            headers={"Authorization": "Bearer " + self.tokens.get(user, "")},
        )
        assert response.status_code == status, (path, response.text)
        return response.json()

    def login(self, name):
        self.tokens[name] = self.call(
            None, "POST", "auth/login", {"login": name, "password": "test-password"}
        )["token"]
        self.ids[name] = self.call(name, "GET", "auth/me")["id"]

    def sql(self, sql, **params):
        with engine.begin() as conn:
            DB(conn).query(sql, **params)


@pytest.fixture(scope="module")
def api(schema):
    c = Client()
    bootstrap("admin", "test-password")
    c.login("admin")
    for name in ["teacher", "other", "student", "second"]:
        c.call(
            "admin",
            "POST",
            "admin/users",
            {
                "login": name,
                "password": "test-password",
                "name": name,
                "role": "student" if name in ["student", "second"] else "teacher",
            },
        )
        c.login(name)
    return c


@pytest.fixture
def course(api):
    t = now().astimezone(MOSCOW)
    y = t.year - int(t.month < 9)
    api.year = y
    body = {"academicYear": f"{y}/{y + 1}", "title": "C++", "semesterNumber": 1}
    sid = api.call("teacher", "POST", "subjects", body)["id"]
    api.call(
        "teacher",
        "PUT",
        f"subjects/{sid}/access",
        {"students": [api.ids["student"], api.ids["second"]]},
    )
    return sid
