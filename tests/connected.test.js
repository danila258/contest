import test from 'node:test';
import assert from 'node:assert/strict';
import {draftQueue} from '../src/draftQueue.js';
import {activity, workRecord, workBody, materialBody} from '../src/records.js';

test('a failed save remains pending and retry sends the latest complete draft', async () => {
    const writes = [];
    let fail = true;
    const queue = draftQueue(3, async (body) => {
        writes.push(body);
        if (fail) throw Error('offline');
        return {revision: body.revision + 1};
    });
    const first = queue.update({files: {a: '1'}});
    queue.update({files: {a: '2'}});
    await assert.rejects(first, /offline/);
    assert.equal(queue.dirty(), true);
    fail = false;
    await queue.flush();
    assert.equal(queue.dirty(), false);
    queue.update({files: {a: '3'}});
    queue.update({files: {a: '4'}});
    await queue.flush();
    assert.deepEqual(
        writes.map((r) => [r.revision, r.files.a]),
        [
            [3, '1'],
            [3, '2'],
            [4, '3'],
            [5, '4'],
        ],
    );
});

test('server activities keep links and inline authoring strips transient keys', () => {
    const quiz = {
        kind: 'quiz',
        material: 'q',
        title: 'Quiz',
        minutes: 5,
        threshold: 1,
        attempts: 2,
        questions: [{prompt: '?', answers: [{text: 'Yes', correct: true}]}],
    };
    const work = workRecord({
        id: 'w',
        subject: 's',
        data: {activities: [quiz, quiz], dueAt: '2026-10-12T10:00:00+03:00'},
    });
    assert.notEqual(work.activities[0].id, work.activities[1].id);
    assert.deepEqual(workBody(work).activities, [{quizId: 'q'}, {quizId: 'q'}]);
    const body = materialBody(activity(quiz, 'temporary'));
    assert.equal(body.attempts, 2);
    assert.deepEqual(body.questions[0].answers, quiz.questions[0].answers);
    assert.ok(!('id' in body));
});
