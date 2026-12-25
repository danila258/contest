import sys
from getpass import getpass

from backend.api.accounts import Account, create_account
from backend.db import DB, engine


def bootstrap(login, password):
    with engine.begin() as conn:
        db = DB(conn)
        db.query("lock table users in exclusive mode")
        if db.first("select 1 from users where role='admin'"):
            raise SystemExit("Administrator already exists")
        return create_account(
            Account(login=login, name=login, password=password, role="admin"), db
        )


if __name__ == "__main__":
    bootstrap(sys.argv[1], getpass())
