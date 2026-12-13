import assert from 'node:assert/strict';
import test from 'node:test';
import {formatWorkPeriod} from '../src/workPeriod.js';

test('a single-day practice shows the date once and both times', () => {
    assert.deepEqual(formatWorkPeriod({opensAt: '2026-12-10T09:00', dueAt: '2026-12-10T23:59'}), {
        dates: '10 декабря',
        times: '09:00 — 23:59',
    });
});

test('a short practice crossing midnight shows both dates without hours', () => {
    assert.deepEqual(formatWorkPeriod({opensAt: '2026-12-10T23:30', dueAt: '2026-12-11T00:30'}), {
        dates: '10–11 декабря',
    });
});

test('practice dates share a month and omit hours', () => {
    assert.deepEqual(formatWorkPeriod({opensAt: '2026-12-10T09:00', dueAt: '2026-12-20T23:59'}), {
        dates: '10–20 декабря',
    });
});

test('a practice period spanning months includes both month names', () => {
    const {dates} = formatWorkPeriod({opensAt: '2026-11-28T10:00', dueAt: '2026-12-03T11:00'});
    assert.match(dates, /^28 ноября\s*–\s*3 декабря$/);
});

test('periods spanning years identify both years', () => {
    const {dates} = formatWorkPeriod({opensAt: '2026-12-28T10:00', dueAt: '2027-01-03T11:00'});
    assert.match(dates, /28 декабря 2026.*3 января 2027/);
});

test('credits and exams show a single day with actual start and end times', () => {
    for (const assessmentType of ['credit', 'exam']) {
        const period = formatWorkPeriod({
            assessmentType,
            plannedStart: '2026-12-10T09:00',
            opensAt: '2026-12-10T09:10',
            dueAt: '2026-12-10T10:40',
        });
        assert.deepEqual(period, {dates: '10 декабря', times: '09:10 — 10:40'});
    }
});

test('older assignments without an opening date show the deadline', () => {
    assert.deepEqual(formatWorkPeriod({dueAt: '2026-12-20T23:59'}), {dates: 'До 20 декабря'});
});
