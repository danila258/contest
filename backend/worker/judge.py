import logging
import os
import time
from concurrent.futures import ThreadPoolExecutor

from backend.api.attempts import close, expire
from backend.db import DB, engine, now
from backend.sandbox.judge import judge


def claim():
    with engine.begin() as conn:
        db = DB(conn)
        return db.first("""update jobs set lease=gen_random_uuid(),available=clock_timestamp()+interval '2 minutes',
        status='compiling' where submission=(select submission from jobs where status!='completed'
        and available<=clock_timestamp() order by available limit 1 for update skip locked)
        returning submission,lease""")


def heartbeat(job, state):
    with engine.begin() as conn:
        DB(conn).one(
            """update jobs set status=:state,available=clock_timestamp()+interval '2 minutes'
        where submission=:submission and lease=:lease returning submission""",
            **job,
            state=state,
        )


def finish(job, passed, stages):
    with engine.begin() as conn:
        db = DB(conn)
        row = db.one(
            "select * from submissions where id=:submission",
            submission=job["submission"],
        )
        if row["mode"] == "grade":
            start = db.one(
                """select s.* from starts s join attempts a on a.start_id=s.id
            where a.id=:a for update of s""",
                a=row["attempt"],
            )
        if not db.first(
            """update jobs set status='completed',lease=null where submission=:submission
        and lease=:lease returning submission""",
            **job,
        ):
            return
        for i, stage in enumerate(stages):
            db.query(
                "insert into stages values(:s,:i,:name,:verdict,:log)",
                s=row["id"],
                i=i,
                **stage,
            )
        db.query("update submissions set passed=:p where id=:s", s=row["id"], p=passed)
        if row["mode"] == "grade":
            a = db.one("select * from attempts where id=:a", a=row["attempt"])
            if now() >= a["deadline"]:
                expire(db, start, a)
            elif passed:
                close(db, a)


def once():
    job = claim()
    if not job:
        return False
    try:
        with engine.begin() as conn:
            row = DB(conn).one(
                """select v.data,x.payload,x.mode from submissions x join versions v
            on v.material=x.material and v.revision=x.revision where x.id=:s""",
                s=job["submission"],
            )
        result = judge(
            row["data"],
            row["payload"],
            row["mode"],
            lambda state: heartbeat(job, state),
        )
        finish(job, *result)
    except Exception:
        logging.exception("Judge unavailable")
        with engine.begin() as conn:
            DB(conn).query(
                """update jobs set status='infrastructure_error',lease=null,retries=retries+1,
            available=clock_timestamp()+interval '30 seconds' where submission=:submission and lease=:lease""",
                **job,
            )
    return True


def loop():
    while True:
        try:
            if not once():
                time.sleep(1)
        except Exception:
            logging.exception("Queue unavailable")
            time.sleep(5)


if __name__ == "__main__":
    count = int(os.getenv("JUDGE_CONCURRENCY", "2"))
    with ThreadPoolExecutor(count) as pool:
        list(pool.map(lambda _: loop(), range(count)))
