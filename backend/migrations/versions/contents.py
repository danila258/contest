"""Split ordered question, option and test data out of material metadata."""

from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade():
    op.execute("""
ALTER TABLE versions RENAME TO material_versions;
CREATE TABLE quiz_questions (
 material uuid, revision int, pos int, prompt text NOT NULL, minutes int NOT NULL CHECK(minutes>0),
 PRIMARY KEY(material,revision,pos), FOREIGN KEY(material,revision) REFERENCES material_versions
);
CREATE TABLE answer_options (
 material uuid, revision int, question int, pos int, answer text NOT NULL, correct boolean NOT NULL,
 PRIMARY KEY(material,revision,question,pos), FOREIGN KEY(material,revision,question) REFERENCES quiz_questions
);
CREATE TABLE test_cases (
 material uuid, revision int, pos int, data jsonb NOT NULL,
 PRIMARY KEY(material,revision,pos), FOREIGN KEY(material,revision) REFERENCES material_versions
);
INSERT INTO quiz_questions
 SELECT material,revision,i-1,q->>'prompt',cast(q->>'minutes' as int)
 FROM material_versions, jsonb_array_elements(data->'questions') WITH ORDINALITY AS qs(q,i);
INSERT INTO answer_options
 SELECT material,revision,i-1,j-1,a->>'text',cast(a->>'correct' as boolean)
 FROM material_versions, jsonb_array_elements(data->'questions') WITH ORDINALITY AS qs(q,i),
 jsonb_array_elements(q->'answers') WITH ORDINALITY AS opts(a,j);
INSERT INTO test_cases SELECT material,revision,i-1,c FROM material_versions,
 jsonb_array_elements(data->'cases') WITH ORDINALITY AS cases(c,i);
UPDATE material_versions SET data=data-'questions'-'cases';
CREATE VIEW versions AS
 SELECT v.material,v.revision,v.data || CASE v.data->>'kind'
 WHEN 'program' THEN jsonb_build_object('cases',coalesce((
    SELECT jsonb_agg(t.data ORDER BY t.pos) FROM test_cases t
    WHERE (t.material,t.revision)=(v.material,v.revision)), cast('[]' as jsonb)))
 WHEN 'quiz' THEN jsonb_build_object('questions',(
    SELECT jsonb_agg(jsonb_build_object('prompt',q.prompt,'minutes',q.minutes,'answers',(
        SELECT jsonb_agg(jsonb_build_object('text',a.answer,'correct',a.correct) ORDER BY a.pos)
        FROM answer_options a WHERE (a.material,a.revision,a.question)=(q.material,q.revision,q.pos)
    )) ORDER BY q.pos) FROM quiz_questions q WHERE (q.material,q.revision)=(v.material,v.revision)))
 ELSE cast('{}' as jsonb) END AS data FROM material_versions v;
CREATE UNIQUE INDEX one_pending ON submissions(attempt) WHERE mode='grade' AND passed IS NULL;
CREATE UNIQUE INDEX retake_number ON works(subject,(data->>'assessmentType'),retake);
CREATE INDEX due_attempts ON attempts((least(deadline,question_end))) WHERE NOT closed;
CREATE INDEX case_links ON activities(material);
CREATE INDEX review_history ON reviews(start_id,created);
CREATE FUNCTION immutable_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Immutable academic record';
END $$;
CREATE TRIGGER freeze_start BEFORE UPDATE OF snapshot,work,uid,created ON starts
 FOR EACH ROW EXECUTE FUNCTION immutable_record();
CREATE TRIGGER freeze_submission BEFORE UPDATE OF payload,attempt,author,created,mode,material,revision ON submissions
 FOR EACH ROW EXECUTE FUNCTION immutable_record();
""")
    for table in (
        "sources",
        "material_versions",
        "quiz_questions",
        "answer_options",
        "test_cases",
        "audit",
        "reviews",
        "stages",
    ):
        op.execute(
            f"CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON {table} FOR EACH ROW EXECUTE FUNCTION immutable_record()"
        )
