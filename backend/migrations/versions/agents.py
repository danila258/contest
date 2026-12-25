"""Delegated teacher credentials, stable pseudonyms and mutation receipts."""

from alembic import op

revision = "0003"
down_revision = "0002"


def upgrade():
    op.execute("""
    CREATE TABLE agent_keys (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        teacher uuid NOT NULL REFERENCES users, name text NOT NULL,
        digest text UNIQUE NOT NULL, created timestamptz NOT NULL DEFAULT now(),
        expires timestamptz NOT NULL, revoked timestamptz
    );
    CREATE INDEX teacher_keys ON agent_keys(teacher);
    ALTER TABLE audit ADD COLUMN agent uuid REFERENCES agent_keys;
    CREATE TABLE agent_requests (
        agent uuid REFERENCES agent_keys, request_key text,
        fingerprint text NOT NULL, receipt jsonb NOT NULL,
        PRIMARY KEY(agent,request_key)
    );
    CREATE TABLE agent_request_rights (
        agent uuid, request_key text, subject uuid REFERENCES subjects,
        permission text, PRIMARY KEY(agent,request_key,subject,permission),
        FOREIGN KEY(agent,request_key) REFERENCES agent_requests
    );
    CREATE TABLE student_aliases (
        student uuid PRIMARY KEY REFERENCES users,
        alias uuid UNIQUE NOT NULL DEFAULT gen_random_uuid()
    );
    INSERT INTO student_aliases(student) SELECT id FROM users WHERE role='student';
    """)
