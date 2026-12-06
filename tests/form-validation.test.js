import assert from 'node:assert/strict';
import test from 'node:test';
import {contentError, integerError} from '../src/formValidation.js';

test('integer fields reject incomplete, unsafe and non-decimal input', () => {
    for (const value of ['', ' ', 'abc', '1e2', '1.5', '+1', '-1', '0', '9007199254740992']) {
        assert.ok(integerError(value), JSON.stringify(value));
    }
    assert.equal(integerError('42'), '');
    assert.equal(integerError('', {required: false}), '');
    assert.ok(integerError('abc', {required: false}));
    assert.ok(integerError('2', {max: 1}));
});

test('both authoring workflows reject invalid attempts, thresholds and active timers', () => {
    const question = {prompt: 'Вопрос', minutes: '2', answers: [{text: 'Ответ', correct: true}]};
    const quiz = {
        kind: 'quiz',
        title: 'Тест',
        attempts: '2',
        threshold: '1',
        minutes: '5',
        timer: 'whole',
        questions: [question],
    };
    assert.equal(contentError([quiz]), '');
    for (const patch of [
        {attempts: 'e'},
        {threshold: '2'},
        {minutes: '2.5'},
        {timer: 'question', questions: [{...question, minutes: '0'}]},
    ]) {
        assert.match(contentError([{...quiz, ...patch}]), /^Задание 1/);
        assert.ok(contentError([{...quiz, ...patch}], {standalone: true}));
    }
});
