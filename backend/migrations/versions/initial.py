"""Initial academic schema. Material and start snapshots are append-only."""

from alembic import op

revision = "0001"
down_revision = None


def upgrade():
    op.execute("""
CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), login text UNIQUE NOT NULL,
 name text NOT NULL, password text NOT NULL, active boolean NOT NULL DEFAULT true,
 role text NOT NULL CHECK(role IN ('admin','teacher','student'))
);
CREATE TABLE sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), uid uuid NOT NULL REFERENCES users,
 digest text UNIQUE NOT NULL, expires timestamptz NOT NULL
);
CREATE TABLE audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor uuid NOT NULL REFERENCES users,
 action text NOT NULL, target uuid NOT NULL, details jsonb NOT NULL,
 created timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE groups (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text UNIQUE NOT NULL);
CREATE TABLE members (gid uuid REFERENCES groups, uid uuid REFERENCES users, PRIMARY KEY(gid,uid));
CREATE TABLE subjects (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES users,
 data jsonb NOT NULL, revision int NOT NULL DEFAULT 1
);
CREATE TABLE permissions (subject uuid REFERENCES subjects, uid uuid REFERENCES users,
 rights jsonb NOT NULL, PRIMARY KEY(subject,uid));
CREATE TABLE students (subject uuid REFERENCES subjects, uid uuid REFERENCES users, PRIMARY KEY(subject,uid));
CREATE TABLE cohorts (subject uuid REFERENCES subjects, gid uuid REFERENCES groups, PRIMARY KEY(subject,gid));
CREATE TABLE materials (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), creator uuid NOT NULL REFERENCES users,
 kind text NOT NULL CHECK(kind IN ('program','quiz','theory')), revision int NOT NULL DEFAULT 1
);
CREATE TABLE collaborators (material uuid REFERENCES materials, uid uuid REFERENCES users, PRIMARY KEY(material,uid));
CREATE TABLE versions (
 material uuid REFERENCES materials, revision int, data jsonb NOT NULL, PRIMARY KEY(material,revision)
);
CREATE TABLE question_tasks (question uuid, revision int, task uuid REFERENCES materials,
 FOREIGN KEY(question,revision) REFERENCES versions, PRIMARY KEY(question,revision,task));
CREATE TABLE works (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject uuid NOT NULL REFERENCES subjects,
 data jsonb NOT NULL, revision int NOT NULL DEFAULT 1, opened timestamptz,
 retake int
);
CREATE TABLE activities (
 work uuid REFERENCES works, pos int, material uuid NOT NULL REFERENCES materials,
 PRIMARY KEY(work,pos), UNIQUE(work,material)
);
CREATE TABLE locks (work uuid PRIMARY KEY REFERENCES works, uid uuid NOT NULL REFERENCES users,
 token uuid NOT NULL DEFAULT gen_random_uuid(), expires timestamptz NOT NULL);
CREATE TABLE starts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), work uuid NOT NULL REFERENCES works,
 uid uuid NOT NULL REFERENCES users, snapshot jsonb NOT NULL,
 created timestamptz NOT NULL DEFAULT clock_timestamp(), generation int NOT NULL DEFAULT 0,
 UNIQUE(work,uid)
);
CREATE TABLE grants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), start_id uuid NOT NULL REFERENCES starts,
 pos int NOT NULL, deadline timestamptz NOT NULL, used boolean NOT NULL DEFAULT false
);
CREATE TABLE attempts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), start_id uuid NOT NULL REFERENCES starts,
 pos int NOT NULL, created timestamptz NOT NULL DEFAULT clock_timestamp(),
 deadline timestamptz NOT NULL, ordering jsonb NOT NULL, cursor int NOT NULL DEFAULT 0,
 question_end timestamptz, closed boolean NOT NULL DEFAULT false, extra uuid UNIQUE REFERENCES grants
);
CREATE UNIQUE INDEX active_window ON attempts(start_id,pos) WHERE NOT closed;
CREATE TABLE drafts (attempt uuid PRIMARY KEY REFERENCES attempts, revision int NOT NULL DEFAULT 1,
 data jsonb NOT NULL);
CREATE TABLE submissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), attempt uuid REFERENCES attempts,
 author uuid NOT NULL REFERENCES users, mode text NOT NULL CHECK(mode IN ('grade','run','reference')),
 material uuid, revision int, FOREIGN KEY(material,revision) REFERENCES versions,
 created timestamptz NOT NULL DEFAULT clock_timestamp(), payload jsonb NOT NULL,
 passed boolean, score int, CHECK((mode='reference')=(attempt IS NULL))
);
CREATE INDEX history ON submissions(attempt,created);
CREATE TABLE sources (submission uuid REFERENCES submissions, name text, content text NOT NULL, PRIMARY KEY(submission,name));
CREATE TABLE jobs (
 submission uuid PRIMARY KEY REFERENCES submissions, status text NOT NULL DEFAULT 'queued'
 CHECK(status IN ('queued','compiling','checking','completed','infrastructure_error')),
 lease uuid, available timestamptz NOT NULL DEFAULT now(), retries int NOT NULL DEFAULT 0
);
CREATE INDEX queue ON jobs(available) WHERE status!='completed';
CREATE TABLE stages (
 submission uuid REFERENCES jobs, pos int, name text NOT NULL, verdict text NOT NULL,
 log jsonb NOT NULL, PRIMARY KEY(submission,pos)
);
CREATE TABLE reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), start_id uuid NOT NULL REFERENCES starts,
 generation int NOT NULL, reviewer uuid NOT NULL REFERENCES users,
 decision text NOT NULL, comment text NOT NULL, note text NOT NULL,
 created timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), attempt uuid NOT NULL REFERENCES attempts,
 kind text NOT NULL, created timestamptz NOT NULL DEFAULT clock_timestamp()
);
""")
