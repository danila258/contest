import {newActivity} from '../src/activityData.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseImportYaml} from '../src/importYaml.js';
import test from 'node:test';
import {
    readBank,
    readSubjects,
    readWorks,
    readWorkDraft,
    readActivityDrafts,
} from '../src/importData.js';
import {currentSemester} from '../src/semester.js';
import {demoStudent, studentHasAccess} from './fixtures/subjectOptions.js';
import {subjects, works as demos} from './fixtures/data.js';
import {collectTasks, registerWorkMaterials} from './fixtures/activityData.js';

function fixture(name) {
    return parseImportYaml(
        readFileSync(new URL(`./fixtures/imports/${name}.yaml`, import.meta.url), 'utf8'),
    );
}

function library() {
    return {tasks: collectTasks([]), questions: [], works: []};
}

function readWork(work, bank = library()) {
    return readWorks({works: [work]}, subjects, null, bank, demos);
}

test('subjects retain cover, access and Markdown fields, and leave owner selection to the server', () => {
    const data = fixture('subjects');
    const row = data.subjects[0];
    // Test fixtures specify an illustrative year; the creation window moves annually.
    row.academicYear = currentSemester().academicYear;
    assert.deepEqual(readSubjects(data, subjects), [
        {
            ...row,
            teachers: [],
            groups: [],
            studentIds: [],
        },
    ]);
    assert.throws(() => readSubjects(data, [row]), /subjects\.0\.id/);
    for (const value of [1, '9', 9]) {
        row.semesterNumber = value;
        assert.equal(readSubjects(data, [])[0].semesterNumber, Number(value));
    }
    for (const value of [0, 1.5, 10, '10', 12, 13]) {
        row.semesterNumber = value;
        assert.throws(() => readSubjects(data, []), /subjects\.0\.semesterNumber/);
    }
});

test('bank fixture preserves both check modes, sources, reference and theory links', () => {
    const data = fixture('tasks');
    const {tasks, questions} = readBank(data, library());
    for (const [index, task] of tasks.entries()) {
        const row = data.tasks[index];
        assert.deepEqual(task.sources, row.sources);
        assert.equal(task.mode, row.mode);
        for (const [i, check] of row.cases.entries()) {
            for (const [key, value] of Object.entries(check))
                assert.equal(task.cases[i][key], value);
            assert.ok(task.cases[i].id);
        }
    }
    const [task] = tasks;
    assert.equal(task.reference, data.tasks[0].reference);
    assert.equal(task.minutes, String(data.tasks[0].minutes));
    assert.equal(task.logs, data.tasks[0].logs);
    assert.deepEqual(task.checks, data.tasks[0].checks);
    assert.deepEqual(questions[0], {...data.questions[0], kind: 'theory'});
});

test('materials are global, including older JSON with a subject', () => {
    const bank = library();
    const row = {title: 'Задача', prompt: 'Условие'};
    const {tasks, questions} = readBank(
        {tasks: [row], questions: [{...row, subject: 'alg', taskIds: ['arrays']}]},
        bank,
    );
    assert.ok(tasks[0].id);
    assert.ok(!Object.hasOwn(tasks[0], 'subject'));
    assert.ok(!Object.hasOwn(questions[0], 'subject'));
    assert.deepEqual(questions[0].taskIds, ['arrays']);
    assert.throws(
        () => readBank({questions: [{...row, taskIds: ['missing']}]}, bank),
        /questions\.0\.taskIds/,
    );
});

test('existing works contribute reusable bank entries and keep their activity IDs on reload', () => {
    const quiz = newActivity('quiz');
    const task = {...newActivity('program'), subject: 'cpp'};
    const works = [{id: 'w', subject: 'cpp', activities: [task, quiz]}];
    const migrated = registerWorkMaterials({works, tasks: [], questions: []});
    assert.deepEqual(registerWorkMaterials(migrated), migrated);
    const [program, test] = migrated.works[0].activities;
    assert.equal(program.id, task.id);
    assert.equal(test.id, quiz.id);
    assert.equal(program.taskId, migrated.tasks[0].id);
    assert.equal(test.quizId, migrated.questions[0].id);
    assert.ok(!Object.hasOwn(migrated.tasks[0], 'subject'));
    const [work] = fixture('works').works;
    const other = {...subjects.find((s) => s.id === work.subject), id: 'another'};
    const imported = readWorks(
        {
            works: [
                {
                    ...work,
                    subject: other.id,
                    activities: [{taskId: program.taskId}, {quizId: test.quizId}],
                },
            ],
        },
        [other],
        null,
        migrated,
        [],
    );
    assert.deepEqual(imported.tasks, []);
    assert.deepEqual(imported.questions, []);
    assert.equal(imported.works[0].activities[1].quizId, test.quizId);
});

test('work fixture imports ordered quiz, bank snapshot and inline task with local deadlines', () => {
    const [row] = fixture('works').works;
    const {
        works: [work],
        tasks: [inlineTask],
    } = readWork(row);
    assert.equal(work.opensAt, new Date(row.opensAt + '+03:00').toISOString());
    assert.equal(work.dueAt, new Date(row.dueAt + '+03:00').toISOString());
    assert.equal(work.sequential, row.sequential);
    assert.equal(work.review, row.review);
    const [quiz, linked, inline] = work.activities;
    const [source] = row.activities;
    for (const key of ['title', 'back', 'shuffle', 'timer']) assert.equal(quiz[key], source[key]);
    for (const key of ['attempts', 'minutes', 'threshold'])
        assert.equal(quiz[key], String(source[key]));
    assert.equal(quiz.questions[0].minutes, String(source.questions[0].minutes));
    assert.equal(quiz.questions[0].prompt, source.questions[0].prompt);
    assert.deepEqual(
        quiz.questions[0].answers.map(({text, correct}) => ({text, correct})),
        source.questions[0].answers,
    );
    assert.equal(linked.taskId, row.activities[1].taskId);
    assert.notEqual(linked.id, linked.taskId);
    assert.equal(inline.taskId, inlineTask.id);
    assert.ok(!Object.hasOwn(inline, 'subject'));
});

for (const [name, change] of [
    [
        'opening before academic year',
        (w) => {
            w.opensAt = '2026-08-31T23:59';
        },
    ],
    [
        'deadline after academic year',
        (w) => {
            w.dueAt = '2027-09-01T00:00';
        },
    ],
    [
        'deadline equals opening',
        (w) => {
            w.dueAt = w.opensAt;
        },
    ],
    [
        'impossible calendar date',
        (w) => {
            w.dueAt = '2027-02-30T12:00';
        },
    ],
    [
        'question timer with backtracking',
        (w) => {
            w.activities[0].back = true;
        },
    ],
    [
        'unreachable threshold',
        (w) => {
            w.activities[0].threshold = 2;
        },
    ],
    [
        'no correct answer',
        (w) => {
            w.activities[0].questions[0].answers.forEach((a) => {
                a.correct = false;
            });
        },
    ],
    [
        'duplicate attachment',
        (w) => {
            w.activities.push(w.activities[1]);
        },
    ],
    [
        'unknown bank task',
        (w) => {
            w.activities[1].taskId = 'missing';
        },
    ],
    [
        'unknown field',
        (w) => {
            w.deadline = w.dueAt;
        },
    ],
]) {
    test(`work import rejects ${name}`, () => {
        const [work] = fixture('works').works;
        change(work);
        assert.throws(() => readWork(work), /works\.0/);
    });
}

const recordsWithoutId = [
    {
        path: 'subjects.0.id',
        importRow: (fields) =>
            readSubjects(
                {
                    subjects: [
                        {
                            title: 'Курс',
                            academicYear: currentSemester().academicYear,
                            semesterNumber: 1,
                            ...fields,
                        },
                    ],
                },
                subjects,
            )[0],
    },
    {
        path: 'tasks.0.id',
        importRow: (fields) =>
            readBank({tasks: [{title: 'Задача', prompt: 'Условие', ...fields}]}, library())
                .tasks[0],
    },
    {
        path: 'questions.0.id',
        importRow: (fields) =>
            readBank({questions: [{title: 'Вопрос', prompt: 'Почему?', ...fields}]}, library())
                .questions[0],
    },
    {
        path: 'works.0.id',
        importRow: (fields) =>
            readWork({
                title: 'Работа',
                subject: 'cpp',
                opensAt: '2026-09-01T00:01',
                dueAt: '2027-08-31T23:59',
                ...fields,
            }).works[0],
    },
];

for (const {path, importRow} of recordsWithoutId) {
    test(`${path}: an omitted id generates a UUID; empty and whitespace-only ids are rejected`, () => {
        assert.match(
            importRow({}).id,
            /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i,
        );
        for (const id of ['', '   ']) {
            assert.throws(
                () => importRow({id}),
                (error) => error.message.startsWith('Поле ' + path + ': '),
            );
        }
    });
}

test('new and imported quizzes shuffle answers and disable backtracking by default', () => {
    const created = newActivity('quiz');
    assert.equal(created.shuffle, true);
    assert.equal(created.back, false);

    const [work] = fixture('works').works;
    const quiz = work.activities[0];
    quiz.timer = 'whole';
    delete quiz.shuffle;
    delete quiz.back;
    const imported = () => readWork(work).works[0].activities[0];
    const defaults = imported();
    assert.equal(defaults.shuffle, true);
    assert.equal(defaults.back, false);

    quiz.shuffle = false;
    quiz.back = true;
    const configured = imported();
    assert.equal(configured.shuffle, false);
    assert.equal(configured.back, true);
});

test('a YAML draft preserves the work ID, editable inline tasks and attached bank tasks', () => {
    const data = fixture('works');
    const [row] = data.works;
    const bank = library();
    const before = structuredClone(bank);
    const draft = readWorkDraft(data, subjects, null, bank, demos);
    assert.equal(draft.id, row.id);
    assert.equal(draft.activities[0].kind, 'quiz');
    assert.equal(draft.activities[1].taskId, row.activities[1].taskId);
    assert.equal(draft.activities[2].taskId, undefined);
    assert.equal(draft.activities[2].reference, row.activities[2].reference);
    assert.deepEqual(bank, before);
    assert.throws(
        () => readWorkDraft({works: [row, row]}, subjects, null, bank, demos),
        /Поле works: ожидалась одна работа, получено записей: 2/,
    );
});

test('activity import appends editable quizzes and tasks in file order using fresh IDs', () => {
    const data = fixture('activities');
    const items = readActivityDrafts(data);
    assert.deepEqual(
        items.map((item) => item.kind),
        ['quiz', 'program'],
    );
    assert.ok(!Object.hasOwn(items[1], 'subject'));
    assert.equal(items[1].reference, data.activities[1].reference);
    for (const kind of ['quiz', 'program']) {
        const [item] = readActivityDrafts(fixture(kind), kind);
        assert.equal(item.kind, kind);
        assert.notEqual(item.id, items.find((entry) => entry.kind === kind).id);
    }
    assert.throws(() => readActivityDrafts(data, 'quiz'), /одним тестом/);
    assert.throws(() => readActivityDrafts(fixture('quiz'), 'program'), /одной задачей/);
    data.activities[1].cases = [{code: 'invalid for stdout'}];
    assert.throws(() => readActivityDrafts(data), /activities\.1\.cases/);
});

test('programs without tests accept omitted or empty cases and reject supplied tests', () => {
    const task = {title: 'Практика', prompt: 'Напишите программу', mode: 'none'};
    const bank = readBank({tasks: [task]}, library());
    assert.deepEqual(bank.tasks[0].cases, []);
    const [item] = readActivityDrafts({activities: [{kind: 'program', ...task, cases: []}]});
    assert.equal(item.mode, 'none');
    assert.deepEqual(item.cases, []);
    for (const [mode, cases] of [
        ['none', [{input: '', output: ''}]],
        ['unit', []],
        ['stdout', []],
    ]) {
        assert.throws(
            () => readBank({tasks: [{...task, mode, cases}]}, library()),
            /tasks\.0\.cases/,
        );
    }
});

test('new work and program defaults respect explicit overrides', () => {
    const checks = {format: 'block', static: 'warn', dynamic: 'warn'};
    const created = newActivity('program');
    assert.match(created.sources['main.cpp'], /int main\(int argc, char\* argv\[\]\)/);
    assert.deepEqual(created.checks, checks);
    assert.equal(created.logs, false);
    const [row] = fixture('works').works;
    const program = {kind: 'program', title: 'Задача', prompt: 'Условие'};
    delete row.sequential;
    delete row.review;
    row.activities = [program];
    const [work] = readWork(row).works;
    assert.equal(work.sequential, true);
    assert.equal(work.review, true);
    assert.equal(work.activities[0].sources['main.cpp'], created.sources['main.cpp']);
    assert.deepEqual(work.activities[0].checks, checks);
    assert.equal(work.activities[0].logs, false);
    program.checks = {format: 'off'};
    program.logs = true;
    const [override] = readWork({...row, sequential: false, review: false}).works;
    assert.equal(override.sequential, false);
    assert.equal(override.review, false);
    assert.deepEqual(override.activities[0].checks, {...checks, format: 'off'});
    assert.equal(override.activities[0].logs, true);
});

test('subject access accepts group or individual grants and validates student IDs', () => {
    const row = {
        ...fixture('subjects').subjects[0],
        academicYear: currentSemester().academicYear,
    };
    const imported = (studentIds) => readSubjects({subjects: [{...row, studentIds}]}, [])[0];
    const base = readSubjects({subjects: [row]}, [])[0];
    assert.equal(studentHasAccess(base, demoStudent), false);
    const direct = {...base, studentIds: [demoStudent.id]};
    assert.deepEqual(direct.studentIds, [demoStudent.id]);
    assert.equal(studentHasAccess(direct, demoStudent), true);
    assert.equal(studentHasAccess({...base, studentIds: ['student-ivan']}, demoStudent), false);
    assert.equal(studentHasAccess({...row, groups: [demoStudent.group]}, demoStudent), true);
    assert.equal(studentHasAccess({}, demoStudent), true);
    assert.throws(() => imported([demoStudent.id]), /studentIds/);
    for (const field of ['groups', 'teachers', 'teacher'])
        assert.throws(
            () => readSubjects({subjects: [{...row, [field]: ['placeholder']}]}, []),
            new RegExp(field),
        );
});

test('work import names the field, expected type and received type', () => {
    const draft = (data) => readWorkDraft(data, subjects, null, library(), demos);
    assert.throws(() => draft({works: {}}), /Поле works: .*массив.*object/);
    assert.throws(
        () => draft({}),
        (error) => {
            assert.equal(error.field, 'works');
            assert.match(error.detail, /^Неверный ввод: .*массив.*undefined/);
            return true;
        },
    );
});
