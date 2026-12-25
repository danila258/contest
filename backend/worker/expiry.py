import logging
import time

from backend.api.attempts import expire
from backend.db import DB, engine


def tick():
    with engine.begin() as conn:
        db = DB(conn)
        rows = db.all("""select a.id,a.start_id from attempts a join starts s on s.id=a.start_id
        where not closed and least(deadline,question_end)<=clock_timestamp()
        and not exists(select 1 from submissions x where x.attempt=a.id and mode='grade' and passed is null)
        limit 100 for update of s skip locked""")
        for r in rows:
            start = db.one("select * from starts where id=:s", s=r["start_id"])
            expire(db, start, db.one("select * from attempts where id=:a", a=r["id"]))


if __name__ == "__main__":
    while True:
        try:
            tick()
        except Exception:
            logging.exception("Expiry sweep failed")
        time.sleep(1)
