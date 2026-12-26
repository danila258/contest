import {defaultPracticeDeadline} from '../src/semester.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {currentSemester, inCurrentSemester} from '../src/semester.js';

test('the overview switches from odd to even semesters at midnight on February 5', () => {
    const academicYear = '2026/2027';
    for (const [input, season] of [
        ['2027-02-01T00:00:00', 'autumn'],
        ['2027-02-04T23:59:59.999', 'autumn'],
        ['2027-02-05T00:00:00', 'spring'],
        ['2027-08-31T23:59:59.999', 'spring'],
    ]) {
        const current = currentSemester(new Date(input + '+03:00'));
        assert.deepEqual(current, {season, academicYear});
        assert.equal(
            inCurrentSemester({semesterNumber: 3, academicYear}, current),
            season === 'autumn',
        );
        assert.equal(
            inCurrentSemester({semesterNumber: 4, academicYear}, current),
            season === 'spring',
        );
    }
    assert.deepEqual(currentSemester(new Date('2027-09-01T00:00:00+03:00')), {
        season: 'autumn',
        academicYear: '2027/2028',
    });
});

test('new practice deadlines use fourteen calendar days within the subject year', () => {
    const range = {start: '2026-09-01', end: '2027-08-31'};
    assert.equal(defaultPracticeDeadline(range, new Date('2026-12-07T00:00+03:00')), '2026-12-21');
    assert.equal(defaultPracticeDeadline(range, new Date('2026-12-25T00:00+03:00')), '2027-01-08');
    assert.equal(defaultPracticeDeadline(range, new Date(2027, 7, 25)), range.end);
    assert.equal(defaultPracticeDeadline(range, new Date(2026, 5, 1)), range.start);
});
