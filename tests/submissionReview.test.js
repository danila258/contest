import assert from 'node:assert/strict';
import test from 'node:test';
import {reviewRows, reviewVersion, summarize} from '../src/submissionReview.js';

const program = {id: 'p', kind: 'program'};
const quiz = {id: 'q', kind: 'quiz', questions: [{prompt: 'original'}]};
const work = {id: 'arrays', activities: [quiz, program]};
const options = {
    currentWork: work,
    studentWork: work,
    subject: {},
    status: 'В работе',
    submissions: [],
    activityAttempts: {},
};

test('local review uses the start snapshot and completed files, not current bank or draft', () => {
    const sources = {'main.cpp': 'main', 'task.h': 'submitted'};
    const [row] = reviewRows({
        ...options,
        currentWork: {...work, activities: [program]},
        activityAttempts: {p: {history: [{draft: {sources}}], draft: {sources: {}}}},
    });
    assert.equal(row.activities[0].item.questions[0].prompt, 'original');
    assert.deepEqual(row.activities[1].history[0].draft.sources, sources);
    assert.deepEqual([row.attempts, row.unknown, row.failed], [1, 1, 0]);
    const [legacy] = reviewRows({
        ...options,
        studentWork: {id: 'arrays'},
        submissions: [{answer: 'old'}, {}],
    });
    assert.equal(legacy.activities[0].history[0].draft.sources['main.cpp'], 'old');
    assert.equal(legacy.activities[0].history[1].draft, undefined);
});

test('rosters show only accessible students and never invent submissions', () => {
    assert.ok(reviewRows(options).every((row) => row.attempts === 0));
    assert.equal(reviewRows({...options, currentWork: {...work, id: 'copy'}})[1].attempts, 0);
    assert.deepEqual(
        reviewRows({...options, subject: {groups: ['ИВТ-24']}}).map((r) => r.id),
        ['student-anna'],
    );
});

test('compiled programs count only latest submissions; quizzes and drafts do not count', () => {
    const activities = [
        [program, [{compiled: true}]],
        [program, [{compiled: true}, {compiled: false}]],
        [quiz, [{status: 'Зачтено'}]],
    ].map(([item, history]) => ({item, history}));
    assert.deepEqual(summarize(activities), {
        attempts: 4,
        passed: 1,
        programs: 2,
        compiled: 1,
        missing: 0,
        unknown: 0,
        failed: 1,
    });
    assert.equal(summarize([{item: program, history: []}]).missing, 1);
    assert.equal(summarize([activities[2]]).programs, 0);
});

test('a review still applies while drafting and expires on a new submission', () => {
    const activities = [{item: program, history: [{time: 100}]}];
    const version = reviewVersion(activities);
    assert.equal(reviewVersion([{...activities[0], draft: {started: 101}}]), version);
    assert.notEqual(reviewVersion([{item: program, history: [{time: 100}, {time: 110}]}]), version);
    assert.notEqual(reviewVersion([{item: quiz, history: [{time: 100}]}]), version);
});

test('the example roster includes two passes, two failures and two empty histories', () => {
    const currentWork = {...work, subject: 'cpp'};
    const rows = reviewRows({...options, currentWork});
    assert.equal(rows.filter((row) => row.passed === 3).length, 2);
    assert.equal(rows.filter((row) => row.status === 'На доработке').length, 2);
    assert.equal(rows.filter((row) => !row.attempts).length, 2);
    const ivan = rows.find((row) => row.id === 'student-ivan');
    assert.deepEqual(
        ivan.activities.map(({item}) => item.kind),
        ['program', 'quiz', 'program'],
    );
    assert.equal(ivan.activities[1].history[0].score, 0);
    assert.equal(ivan.activities[2].history[0].results.spaces, 'o');
    const failed = rows.find((row) => row.failed).activities[0].history[0];
    assert.match(failed.commands[0].result, /error:/);
    assert.ok(
        reviewRows({...options, currentWork: {...currentWork, id: 'copy'}}).every(
            (row) => !row.attempts,
        ),
    );
});
