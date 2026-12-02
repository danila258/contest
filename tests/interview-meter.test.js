import assert from 'node:assert/strict';
import test from 'node:test';
import {elapsedTime, idleMeter, updateMeter} from '../src/interviewMeterState.js';

test('only running intervals and their clicks contribute to the transcribed reading', () => {
    let meter = idleMeter;
    const act = (type, now) => (meter = updateMeter(meter, {type, now}));
    act('click');
    act('run', 100);
    act('click');
    act('click');
    act('pause', 12100);
    act('click');
    assert.equal(elapsedTime(meter, 32100), 12000);
    assert.equal(meter.clicks, 2);
    act('run', 32100);
    act('click');
    act('pause', 35100);
    assert.equal(elapsedTime(meter, 40000), 15000);
    assert.equal(meter.clicks, 3);
    act('reset');
    assert.deepEqual(meter, idleMeter);
    act('run', 50000);
    assert.equal(elapsedTime(meter, 50100), 100);
});
