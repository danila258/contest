import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import Ajv from 'ajv';
import {importSchemaDownload} from '../src/importSchemaDownload.js';

function fixture(name) {
    return JSON.parse(readFileSync(new URL(`./fixtures/imports/${name}.json`, import.meta.url)));
}

const assignment = fixture('works').works[0];
const exam = {opensAt: assignment.opensAt, assessmentType: 'exam', durationMinutes: 90};
const quiz = fixture('quiz').activities[0];
const program = fixture('program').activities[0];
const file = (work) => ({works: [work]});
const activity = (row) => ({activities: [row]});

const scenarios = {
    subjects: {
        valid: [fixture('subjects')],
        invalid: [
            {subjects: []},
            {subjects: [{...fixture('subjects').subjects[0], semesterNumber: '13'}]},
        ],
    },
    tasks: {
        valid: [fixture('tasks'), {questions: [{title: 'Question', prompt: 'Explain.'}]}],
        invalid: [{tasks: [], questions: []}, {tasks: [{title: 'Missing prompt'}]}],
    },
    works: {
        valid: [{works: [assignment, {...assignment, id: 'second-work'}]}],
        invalid: [
            file(exam),
            file({...assignment, retake: true}),
            file({...assignment, activities: [{taskId: 'x', quizId: 'y'}]}),
        ],
    },
    work: {
        valid: [file(assignment)],
        invalid: [{works: [assignment, assignment]}, file(exam)],
    },
    assessments: {
        valid: [{works: [exam, {opensAt: exam.opensAt, dueAt: assignment.dueAt}]}],
        invalid: [file({opensAt: exam.opensAt}), file({...exam, durationMinutes: -1})],
    },
    assessment: {
        valid: [file({...exam, retake: true})],
        invalid: [{works: [exam, exam]}, file({...exam, assessmentType: 'other'})],
    },
    activities: {
        valid: [fixture('activities'), {activities: [program, quiz]}],
        invalid: [{activities: []}, activity({taskId: 'bank-id'})],
    },
    quiz: {
        valid: [activity(quiz)],
        invalid: [
            activity(program),
            {activities: [quiz, quiz]},
            activity({...quiz, back: true, timer: 'question'}),
            activity({...quiz, questions: [{prompt: 'Choose', answers: [{text: 'No'}]}]}),
        ],
    },
    program: {
        valid: [
            activity(program),
            activity({kind: 'program', title: 'Task', prompt: 'Write code.'}),
        ],
        invalid: [
            activity(quiz),
            {activities: [program, program]},
            activity({...program, mode: 'unit', cases: [{input: '', output: ''}]}),
            activity({...program, mode: 'none', cases: [{code: 'test();'}]}),
        ],
    },
};

function checkFieldDescriptions(node, path) {
    if (!node || typeof node !== 'object') return;
    // Conditional subschemas narrow fields already documented on the object definition.
    if (node.type === 'object') {
        for (const [field, definition] of Object.entries(node.properties ?? {})) {
            assert.match(definition.description ?? '', /[A-Za-z]/, path + '.' + field);
        }
    }
    for (const [key, child] of Object.entries(node)) {
        checkFieldDescriptions(child, path + '.' + key);
    }
}

for (const [name, {valid, invalid}] of Object.entries(scenarios)) {
    test(`downloaded ${name} schema validates import files without external references`, () => {
        const {filename, href} = importSchemaDownload(name);
        assert.equal(filename, name + '.schema.json');
        const prefix = 'data:application/schema+json;charset=utf-8,';
        assert.ok(href.startsWith(prefix));
        const schema = JSON.parse(decodeURIComponent(href.slice(prefix.length)));
        assert.equal(schema.$schema, 'http://json-schema.org/draft-07/schema#');
        checkFieldDescriptions(schema, name);
        const validate = new Ajv({strictTypes: false, strictRequired: false}).compile(schema);
        for (const data of valid) assert.ok(validate(data), JSON.stringify(validate.errors));
        for (const data of [...invalid, schema]) assert.equal(validate(data), false);
    });
}
