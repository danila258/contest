import assert from 'node:assert/strict';
import test from 'node:test';
import {
    activityStatus,
    invalidReviewText,
    legacyAttempt,
    legacyItem,
    studentFeedback,
    matchesProgress,
    passedActivity,
    passedAllAutotests,
    programChecks,
    reviewRows,
    reviewVersion,
    summarize,
} from './fixtures/submissionReview.js';

test('student and teacher views reuse legacy snapshots without exposing hidden cases as examples', () => {
    const task = {id: 'custom', task: 'Print a number', cases: [{input: 'hidden'}]};
    assert.equal(legacyItem(task).example, undefined);
    const entry = {answer: 'int main() {}', time: 123};
    assert.deepEqual(legacyAttempt(task, entry).draft.sources, {'main.cpp': entry.answer});
    assert.equal(entry.draft, undefined);
    const quiz = {question: 'Choose', answers: ['0', '1'], correct: '0'};
    const item = legacyItem(quiz);
    const attempt = legacyAttempt(quiz, {answer: '0'});
    assert.deepEqual(attempt.draft.answers[item.questions[0].id], ['0']);
    assert.equal(attempt.score, 1);
    assert.equal(legacyAttempt(quiz, {answer: '1'}).score, 0);
});

test('optional feedback accepts empty and multiline text but not whitespace alone', () => {
    assert.equal(invalidReviewText(''), false);
    assert.equal(invalidReviewText(' \n\t'), true);
    assert.equal(invalidReviewText(' first\nsecond '), false);
});

test('student feedback excludes private notes and stale decisions', () => {
    const feedback = {approved: false, comment: 'Try again'};
    const legacy = {...feedback, version: 'v1'};
    const decision = {...legacy, teacherNote: 'Private'};
    assert.deepEqual(studentFeedback(legacy, 'v1'), feedback);
    assert.deepEqual(studentFeedback(decision, 'v1'), feedback);
    assert.equal(studentFeedback(decision, 'v2'), null);
});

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

test('only the latest successful quiz or compiled and passing program qualifies for review', () => {
    const pass = {status: 'Зачтено', compiled: true};
    assert.ok(passedActivity({item: quiz, history: [{status: 'Зачтено'}]}));
    assert.ok(passedActivity({item: program, history: [pass]}));
    for (const latest of [
        {compiled: false},
        {compiled: true, status: 'На доработке'},
        {status: 'Отправлено'},
    ]) {
        assert.equal(passedActivity({item: program, history: [pass, latest]}), false);
    }
    assert.equal(passedActivity({item: quiz, history: []}), false);
});

test('the example roster marks only the two students ready for review', () => {
    const currentWork = {...work, subject: 'cpp', review: true};
    const rows = reviewRows({...options, currentWork});
    const pending = rows.filter((row) => matchesProgress(currentWork, row, 'К проверке'));
    assert.deepEqual(pending.map((row) => row.id).sort(), ['student-elena', 'student-maxim']);
});

test('the roster distinguishes drafts from untouched activities without exposing draft content', () => {
    const [row, other] = reviewRows({
        ...options,
        activityAttempts: {p: {history: [], draft: {sources: {}}}},
    });
    assert.equal(activityStatus(work, row, row.activities[0]), '—');
    assert.equal(activityStatus(work, row, row.activities[1]), 'Не готово');
    assert.equal(activityStatus(work, other, other.activities[1]), '—');
    assert.equal(row.activities[1].draft, undefined);
    assert.equal(row.attempts, 0);
    const [legacy] = reviewRows({...options, studentWork: {id: 'arrays'}, legacyStarted: true});
    assert.equal(activityStatus(work, legacy, legacy.activities[0]), 'Не готово');
});

test('roster status uses the last automatic result and the current teacher decision', () => {
    const manual = {...work, review: true};
    const passed = {item: program, history: [{compiled: true, status: 'Зачтено'}]};
    assert.equal(activityStatus(manual, {}, passed), 'К проверке');
    assert.equal(activityStatus({review: false}, {}, passed), 'Зачтено');
    assert.equal(activityStatus(manual, {decision: {approved: true}}, passed), 'Зачтено');
    assert.equal(activityStatus(manual, {decision: {approved: false}}, passed), 'На доработке');
    for (const latest of [{compiled: false}, {status: 'На доработке'}, {status: 'Отправлено'}]) {
        const failed = {item: program, history: [...passed.history, latest]};
        assert.equal(activityStatus(manual, {}, failed), 'Не готово');
    }
});

test('the review filter requires pending work with no unfinished activities', () => {
    const manual = {...work, review: true};
    const passed = {item: quiz, history: [{status: 'Зачтено'}]};
    const programPass = {item: program, history: [{compiled: true, status: 'Зачтено'}]};
    const row = {activities: [passed, programPass]};
    assert.ok(matchesProgress(manual, row, 'К проверке'));
    assert.equal(matchesProgress(manual, row, 'Зачтено'), false);
    const approved = {...row, decision: {approved: true}};
    assert.ok(matchesProgress(manual, approved, 'Зачтено'));
    assert.equal(matchesProgress(manual, approved, 'К проверке'), false);
    assert.ok(matchesProgress({review: false}, row, 'Зачтено'));
    for (const history of [[], [{compiled: false}]]) {
        const mixed = {activities: [passed, {item: program, history}]};
        assert.equal(activityStatus(manual, mixed, passed), 'К проверке');
        assert.equal(matchesProgress(manual, mixed, 'К проверке'), false);
        assert.equal(matchesProgress(manual, mixed, 'Зачтено'), false);
    }
});

test('one activity can qualify a student for a filter even when other statuses differ', () => {
    const manual = {...work, review: true};
    const row = {
        activities: [
            {item: quiz, history: [{status: 'Зачтено'}]},
            {item: program, history: [{compiled: false}]},
            {item: quiz, history: []},
        ],
        decision: {approved: false},
    };
    for (const filter of ['', 'На доработке', 'Не готово', 'Нет решений']) {
        assert.ok(matchesProgress(manual, row, filter));
    }
    assert.equal(matchesProgress(manual, row, 'К проверке'), false);
    assert.equal(
        matchesProgress(manual, {...row, activities: row.activities.slice(0, 2)}, 'Нет решений'),
        false,
    );
    assert.equal(matchesProgress(manual, {activities: []}, 'Зачтено'), false);
});

test('automatic passes accumulate independently per activity despite retries and teacher decisions', () => {
    const manual = {...work, review: true};
    const programPass = {status: 'Зачтено', compiled: true};
    const quizPass = {status: 'Зачтено'};
    const row = {
        activities: [
            {item: program, history: [programPass]},
            {item: quiz, history: []},
        ],
    };
    assert.equal(passedAllAutotests(row), false);
    row.activities[0].history.push({status: 'На доработке', compiled: false});
    row.activities[1].history.push(quizPass);
    assert.ok(passedAllAutotests(row));
    assert.equal(matchesProgress(manual, row, 'Зачтено'), false);
    row.activities[0].history.push(programPass);
    assert.ok(passedAllAutotests(row));
    assert.equal(matchesProgress(manual, row, 'Зачтено'), false);
    for (const approved of [true, false]) {
        const reviewed = {...row, decision: {approved}};
        assert.ok(passedAllAutotests(reviewed));
        assert.equal(matchesProgress(manual, reviewed, 'Зачтено'), approved);
    }
    row.activities[1].history.push({status: 'На доработке'});
    assert.ok(passedAllAutotests(row));
    assert.equal(matchesProgress({review: false}, row, 'Зачтено'), false);
});

test('automatic passes require actual successful submissions for a nonempty work', () => {
    assert.equal(passedAllAutotests({activities: []}), false);
    for (const history of [[], [{compiled: true}], [{status: 'Зачтено', compiled: false}]]) {
        assert.equal(passedAllAutotests({activities: [{item: program, history}]}), false);
    }
});

test('the review opens the failing stage and ignores stale output after a compile error', () => {
    const item = {
        cases: [
            {id: 'a', output: '1'},
            {id: 'b', output: ''},
        ],
    };
    const failed = programChecks(item, {compiled: true, results: {a: '2', b: ''}});
    assert.equal(failed.initialStage.id, 'tests');
    assert.deepEqual(
        failed.cases.map((test) => test.passed),
        [false, true],
    );
    const broken = programChecks(item, {compiled: false, results: {a: '1'}});
    assert.equal(broken.initialStage.id, 'compile');
    assert.equal(broken.stages.at(-1).status, 'Пропущены');
    assert.equal(broken.cases[0].actual, undefined);
});

test('missing, disabled and successful checks remain distinct in a submission', () => {
    const item = {checks: {static: 'off'}, cases: [{id: 'a', output: '1'}]};
    const missing = programChecks(item, {compiled: true, results: {}});
    assert.deepEqual(
        missing.stages.map((s) => s.status),
        ['Успешно', 'Отключён', 'Нет данных', 'Нет данных'],
    );
    assert.equal(programChecks({...item, mode: 'none'}, {}).stages.at(-1).status, 'Не настроены');
    assert.equal(
        programChecks(item, {compiled: true, results: {a: '1'}}).stages.at(-1).status,
        'Успешно',
    );
});
