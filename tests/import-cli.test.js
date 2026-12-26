import assert from 'node:assert/strict';
import test from 'node:test';
import {importFiles} from '../scripts/import-yaml.js';

test('CLI submits one authenticated batch, preserving aliases and reporting server errors', async () => {
    const paths = ['subjects', 'tasks', 'works'].map(
        (section) => 'tests/fixtures/imports/' + section + '.yaml',
    );
    let calls = 0;
    const env = {CONTEST_TOKEN: 'session'};
    await assert.rejects(
        importFiles(paths, {}, () => assert.fail()),
        /CONTEST_TOKEN/,
    );
    const request = async (url, {method, headers, body}) => {
        calls++;
        assert.equal(url, 'http://127.0.0.1:8000/api/v1/imports');
        assert.equal(method, 'POST');
        assert.equal(headers.Authorization, 'Bearer session');
        const data = JSON.parse(JSON.parse(body).yaml);
        assert.equal(data.works[0].activities[1].taskId, 'arrays');
        assert.ok(data.tasks.length && data.subjects.length);
        return calls === 1
            ? Response.json({detail: 'Ошибка'}, {status: 422})
            : Response.json({created: ['uuid']});
    };
    await assert.rejects(importFiles(paths, env, request), /Ошибка/);
    assert.deepEqual(await importFiles(paths, env, request), {created: ['uuid']});
    assert.equal(calls, 2);
});
