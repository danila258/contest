import {openAssessment} from '../src/assessment.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {copySubjectLibrary, copyWorkLibrary, resolveWorkTasks} from './fixtures/subjectCopy.js';
import {readWorks, readBank} from '../src/importData.js';

const source = {id: 'original', academicYear: '2027/2028'};
const target = {id: 'copy', academicYear: '2028/2029', bankId: source.id};
const task = {id: 'p', kind: 'program', subject: source.id, title: 'Задача', prompt: 'Из банка'};
const work = {
    id: 'w',
    title: 'Работа',
    subject: source.id,
    opensAt: '2028-02-29T10:00',
    dueAt: '2028-03-01T12:30',
    sequential: true,
    review: true,
    activities: [
        {...task, taskId: 'p', prompt: 'Снимок'},
        {id: 'quiz', kind: 'quiz', questions: []},
    ],
};
const original = {tasks: [task], works: [work], questions: []};

test('copy a course and copy it again without creating bank tasks or inheriting attempts', () => {
    const copied = copySubjectLibrary(original, source, target, []);
    assert.equal(original.works.length, 1);
    assert.equal(copied.tasks, original.tasks);
    const newWork = copied.works[1];
    assert.notEqual(newWork.id, work.id);
    assert.equal(newWork.subject, target.id);
    assert.equal(newWork.opensAt, new Date('2029-02-28T10:00').toISOString());
    assert.equal(newWork.dueAt, new Date('2029-03-01T12:30').toISOString());
    assert.equal(newWork.sequential, true);
    assert.deepEqual(Object.keys(newWork.activities[0]).sort(), ['id', 'taskId']);
    assert.notEqual(newWork.activities[1].id, 'quiz');
    assert.equal(
        resolveWorkTasks(newWork, [{...task, prompt: 'Новое условие'}]).activities[0].prompt,
        'Новое условие',
    );
    const start = {activities: resolveWorkTasks(newWork, copied.tasks).activities};
    assert.equal(
        resolveWorkTasks(newWork, [{...task, prompt: 'Новое условие'}], start).activities[0].prompt,
        'Из банка',
    );
    const again = copySubjectLibrary(
        copied,
        target,
        {...target, id: 'third', academicYear: '2029/2030'},
        [],
    );
    assert.equal(again.copiedSubjects[1].bankId, source.id);
    assert.equal(again.works[2].activities[0].taskId, task.id);
    assert.equal(again.tasks.length, 1);
});

test('shared bank links work in JSON import across independent courses', () => {
    const data = {
        works: [
            {
                title: 'Импорт',
                subject: target.id,
                opensAt: '2028-09-01T09:00',
                dueAt: '2029-05-01T10:00',
                activities: [{taskId: task.id}],
            },
        ],
    };
    assert.equal(
        readWorks(data, [target], target.id, original, []).works[0].activities[0].taskId,
        task.id,
    );
    assert.equal(
        readWorks(data, [{...target, bankId: 'other'}], target.id, original, []).works[0]
            .activities[0].taskId,
        task.id,
    );
    const added = readBank({tasks: [{title: 'Новая', prompt: 'Условие'}]}, original);
    assert.ok(!Object.hasOwn(added.tasks[0], 'subject'));
});

test('assignment copies reuse both bank materials across repeated and nested copies', () => {
    const settings = {
        title: 'Копия',
        description: 'Темы',
        opensAt: work.opensAt,
        dueAt: work.dueAt,
    };
    const first = copyWorkLibrary(original, work, settings, source.id);
    const copy = first.works.at(-1);
    const quizId = first.questions[0].id;
    assert.equal(first.questions.length, 1);
    assert.equal(first.works[0].activities[1].quizId, quizId);
    assert.deepEqual(
        copy.activities.map((item) => item.taskId ?? item.quizId),
        ['p', quizId],
    );
    assert.notEqual(copy.id, work.id);
    assert.notEqual(copy.activities[0].id, work.activities[0].id);
    const repeated = copyWorkLibrary(first, first.works[0], settings, source.id);
    const updated = [{...first.questions[0], title: 'Обновлённый тест'}];
    const resolved = resolveWorkTasks(copy, first.tasks, null, updated);
    assert.equal(resolved.activities[1].title, 'Обновлённый тест');
    const nested = copyWorkLibrary(repeated, resolved, settings, source.id);
    assert.equal(nested.questions.length, 1);
    assert.equal(nested.works.at(-1).activities[1].quizId, quizId);
    assert.equal(nested.tasks, original.tasks);
    assert.equal(original.questions.length, 0);
});

test('assessment type survives import and course copying without reclassifying practical assignments', () => {
    const row = {
        subject: source.id,
        title: 'Exam',
        opensAt: '2027-09-10T10:00',
        dueAt: '2027-09-10T12:00',
    };
    const load = (fields, assessmentCatalogue) =>
        readWorks({works: [{...row, ...fields}]}, [source], null, original, [], assessmentCatalogue)
            .works[0];
    assert.equal(load({}, false).assessmentType, undefined);
    assert.equal(load({}, true).assessmentType, 'credit');
    assert.throws(() => load({assessmentType: 'exam'}, false), /аттестацию/);
    const exam = load({assessmentType: 'exam', description: 'Preparation'}, true);
    const library = copySubjectLibrary({...original, works: [exam]}, source, target, []);
    assert.equal(library.works[1].assessmentType, 'exam');
    assert.equal(library.works[1].description, 'Preparation');
});

test('retake imports derive a subject title and deadline across midnight', () => {
    const row = {
        assessmentType: 'exam',
        retake: true,
        subject: source.id,
        opensAt: '2027-11-10T23:30',
        durationMinutes: 90,
    };
    const load = (changes) =>
        readWorks(
            {works: [{...row, ...changes}]},
            [{...source, title: 'Алгоритмы'}],
            null,
            original,
            [],
            true,
        ).works[0];
    const exam = load({});
    assert.equal(exam.title, 'Экзамен · Алгоритмы · Пересдача №1');
    assert.equal(exam.dueAt, new Date('2027-11-11T01:00+03:00').toISOString());
    assert.throws(() => load({durationMinutes: 0}));
    assert.throws(() => load({opensAt: '2028-08-31T23:30'}));
});

test('retake numbers follow creation order within a subject and assessment type', () => {
    const row = {
        assessmentType: 'exam',
        retake: true,
        subject: source.id,
        opensAt: '2027-11-10T10:00',
        durationMinutes: 90,
    };
    const rows = [
        row,
        {...row, retake: false},
        row,
        {...row, assessmentType: 'credit'},
        {...row, subject: target.id},
    ];
    const courses = [source, {...target, academicYear: source.academicYear}];
    const imported = readWorks({works: rows}, courses, null, original, [], true);
    assert.deepEqual(
        imported.works.map((w) => w.retakeNumber),
        [1, undefined, 2, 1, 1],
    );
    const first = imported.works[0];
    const copied = copyWorkLibrary(imported, first, first);
    assert.equal(copied.works.at(-1).retakeNumber, 3);
    assert.match(copied.works.at(-1).title, /Пересдача №3$/);
});

test('a delayed teacher release gives everyone the full interval once; a copy waits again', () => {
    const exam = {
        ...work,
        assessmentType: 'exam',
        awaitingOpening: true,
        activities: [],
        opensAt: '2028-02-29T09:00:00Z',
        dueAt: '2028-02-29T10:30:00Z',
    };
    const opened = openAssessment(exam, new Date('2028-02-29T09:17:35Z'));
    assert.equal(opened.plannedStart, exam.opensAt);
    assert.equal(opened.dueAt, '2028-02-29T10:47:35.000Z');
    assert.equal(openAssessment(opened, new Date()), opened);
    const copy = copyWorkLibrary({...original, works: [opened]}, opened, opened).works.at(-1);
    assert.equal(copy.awaitingOpening, true);
    assert.equal(copy.plannedStart, undefined);
});
