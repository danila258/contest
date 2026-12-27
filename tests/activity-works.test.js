import assert from 'node:assert/strict';
import test from 'node:test';
import {filterBankMaterials, worksUsingActivity} from '../src/activityData.js';

test('the control type filter matches any linked work and keeps unused materials in the full list', () => {
    const task = {kind: 'program', id: 'one'};
    const quiz = {kind: 'quiz', id: 'two'};
    const unused = {kind: 'program', id: 'three'};
    const bank = [task, quiz, unused];
    const program = {kind: 'program', taskId: task.id};
    const testItem = {kind: 'quiz', quizId: quiz.id};
    const works = [
        {assessmentType: 'exam', activities: [program, testItem]},
        {assessmentType: 'credit', retake: true, activities: [testItem]},
        {assessmentType: null, activities: [program]},
        {activities: [program]},
    ];
    const linked = (item) => worksUsingActivity(works, item, undefined, [quiz]);
    assert.deepEqual(filterBankMaterials(bank, '', linked), bank);
    assert.deepEqual(filterBankMaterials(bank, 'exam', linked), [task, quiz]);
    assert.deepEqual(filterBankMaterials(bank, 'credit', linked), [quiz]);
    assert.deepEqual(filterBankMaterials(bank, 'practice', linked), [task]);
});

test('bank references distinguish tasks and quizzes with the same ID and include the source of a promoted quiz', () => {
    const quiz = {kind: 'quiz', id: 'shared', sourceWorkId: 'original', sourceActivityId: 'inline'};
    const inline = {kind: 'quiz', id: 'inline'};
    const works = [
        {id: 'original', activities: [inline]},
        {id: 'copy', activities: [{kind: 'quiz', id: 'new', quizId: 'shared'}]},
        {id: 'other', activities: [inline]},
        {id: 'program', activities: [{kind: 'program', id: 'instance', taskId: 'shared'}]},
        {id: 'shared', task: 'Старинная задача'},
    ];
    const ids = (item, owner) => worksUsingActivity(works, item, owner, [quiz]).map((w) => w.id);
    assert.deepEqual(ids(quiz), ['original', 'copy']);
    assert.deepEqual(ids(inline, 'original'), ['original', 'copy']);
    assert.deepEqual(ids(inline, 'other'), ['other']);
    assert.deepEqual(ids({kind: 'program', id: 'shared'}), ['program', 'shared']);
    assert.deepEqual(ids({kind: 'quiz', id: 'unused'}), []);
});
