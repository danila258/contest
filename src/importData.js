import {newId} from './newId.js';
import {assessmentEnd, assessmentTitle, numberRetakes} from './assessment.js';
import {z} from 'zod';
import {ru} from 'zod/locales';
import {
    academicYearOf,
    academicYearOptions,
    currentSemester,
    validAcademicYear,
} from './semester.js';
import {defaultChecks, programModes, savedActivity} from './activityData.js';
import {starter} from './data.js';
import {
    colors,
    iconNames,
    demoGroup,
    demoTeacher,
    groups,
    students,
    teachers,
} from './subjectOptions.js';

const object = z.strictObject;
const text = z.string();
const nonblank = text
    .refine((value) => value.trim().length > 0, 'Введите непустую строку.')
    .meta({pattern: '\\S'});
const title = text.trim().min(1).meta({pattern: '\\S'});
const id = title
    .refine((value) => !Object.hasOwn(Object.prototype, value), 'Недопустимый идентификатор.')
    .meta({
        not: {
            pattern: '^\\s*(?:' + Object.getOwnPropertyNames(Object.prototype).join('|') + ')\\s*$',
        },
    });
const key = id
    .optional()
    .transform((value) => value ?? newId())
    .describe(
        'Unique ID for this record. Omit to generate an ID, or supply a stable ID for other records to reference.',
    );
const comment = text
    .optional()
    .describe('Optional note for the author of the import file. The application ignores it.');
const positive = z
    .union([z.int().positive(), text.regex(/^[1-9]\d*$/).transform(Number)])
    .pipe(z.int().positive());
const minutes = positive.transform(String);
const flag = z.boolean().default(false);

function parse(schema, data) {
    const result = schema.safeParse(data, {error: ru().localeError});
    if (result.success) return result.data;
    const issue = result.error.issues[0];
    throw Error(`${issue.path.join('.') || 'JSON'} — ${issue.message}`);
}

function uniqueId(ids, value, path) {
    if (ids.has(value)) throw Error(`${path} — идентификатор «${value}» уже используется.`);
    ids.add(value);
}

function resolveSubject(row, fallback, subjects, path) {
    const subject = subjects.find((s) => s.id === (row.subject ?? fallback));
    if (!subject)
        throw Error(
            `${path}.subject — укажите ID доступного предмета или выберите предмет в фильтре.`,
        );
    return subject;
}

const subjectSchema = object({
    id: key,
    title: title.describe(
        'Subject name shown to teachers and students. Separate offerings may share a name.',
    ),
    semesterNumber: positive.pipe(z.number().max(12)).meta({
        description:
            'Semester number in the degree programme. Odd numbers are autumn semesters and even numbers are spring semesters.',
        anyOf: [
            {type: 'integer', minimum: 1, maximum: 12},
            {type: 'string', pattern: '^(?:[1-9]|1[0-2])$'},
        ],
    }),
    academicYear: title.refine(validAcademicYear).meta({
        pattern: '^\\s*[1-9]\\d{3}/[1-9]\\d{3}\\s*$',
        description:
            'Two consecutive years starting in the current academic year or one of the next three.',
    }),
    color: z.enum(Object.keys(colors)).default('blue').describe('Colour of the subject cover.'),
    icon: z.enum(iconNames).default('code').describe('Icon displayed on the subject cover.'),
    studentIds: z
        .array(z.enum(students.map((student) => student.id)))
        .default([])
        .describe('Student IDs granted individual access in addition to any groups.'),
    groups: z
        .array(z.enum(groups))
        .default([demoGroup])
        .describe(
            'Groups whose students can access this subject. Use an empty list for individual access only.',
        ),
    teachers: z
        .array(z.enum(teachers))
        .default([])
        .describe(
            'Names of teachers granted access. The importing teacher is included automatically.',
        ),
    description: text
        .default('')
        .describe('Subject overview and grading criteria shown to students, in Markdown.'),
    faq: text
        .default('')
        .describe('Frequently asked questions and answers for students, in Markdown.'),
    review: text.default('').describe('Criteria for teachers reviewing student work, in Markdown.'),
});

function collection(field, item, description, single = false) {
    const rows = z.array(item).min(1);
    return object({
        _comment: comment,
        [field]: (single ? rows.max(1) : rows).describe(description),
    });
}

const subjectsFile = collection(
    'subjects',
    subjectSchema,
    'Subject offerings to create, each with its own semester, academic year and access settings.',
);

export function readSubjects(data, existing) {
    const {subjects} = parse(subjectsFile, data);
    const ids = new Set(existing.map((s) => s.id));
    const years = academicYearOptions(currentSemester().academicYear).map((option) => option.value);
    return subjects.map((s, i) => {
        uniqueId(ids, s.id, `subjects.${i}.id`);
        if (!years.includes(s.academicYear))
            throw Error(`subjects.${i}.academicYear — доступные годы: ${years.join(', ')}.`);
        return {
            ...s,
            teacher: demoTeacher,
            studentIds: [...new Set(s.studentIds)],
            teachers: [...new Set([demoTeacher, ...s.teachers])],
            groups: [...new Set(s.groups)],
        };
    });
}

const severity = z.enum(['off', 'warn', 'block']);
const stdoutCase = object({
    input: text.describe('Standard input supplied to the student program for this test case.'),
    output: text.describe('Expected standard output for the given input, including line breaks.'),
});
const unitCase = object({
    code: nonblank.describe('C++ unit test source code that exercises the student implementation.'),
});
const programFields = {
    title: title.describe('Name of the programming task shown in the bank and in assignments.'),
    prompt: nonblank.describe(
        'Student-facing problem statement in Markdown. Specify what to implement, inputs, outputs and constraints.',
    ),
    mode: z
        .enum(Object.keys(programModes))
        .default('stdout')
        .describe(
            'How to check submissions: stdout compares program output, unit runs C++ unit tests, and none skips test cases.',
        ),
    sources: object({
        'main.cpp': text
            .default(starter)
            .describe('Initial main.cpp source code provided to the student.'),
        'task_name.cpp': text.optional().describe('Initial implementation file for the task.'),
        'task_name.h': text
            .optional()
            .describe(
                'Initial header file for declarations shared with the implementation and tests.',
            ),
    })
        .prefault({})
        .describe('Starter C++ files provided in the editor, keyed by file name.'),
    cases: z
        .array(z.union([stdoutCase, unitCase]))
        .optional()
        .describe(
            'Test cases for the chosen mode. Use input/output pairs for stdout, code for unit, and omit or leave empty for none.',
        ),
    reference: text
        .default('')
        .describe('Source code of the reference solution supplied by the teacher.'),
    minutes: z
        .union([minutes, z.literal('')])
        .default('')
        .describe(
            'Time allowed to solve this task in minutes. An empty string means no task-specific timer.',
        ),
    logs: flag.describe('Show test logs to the student.'),
    checks: object({
        format: severity
            .default(defaultChecks.format)
            .describe(
                'Formatting check severity: off disables it, warn reports issues, block prevents acceptance on failure.',
            ),
        static: severity
            .default(defaultChecks.static)
            .describe(
                'Static analysis severity: off disables it, warn reports issues, block prevents acceptance on failure.',
            ),
        dynamic: severity
            .default(defaultChecks.dynamic)
            .describe(
                'Runtime analysis severity: off disables it, warn reports issues, block prevents acceptance on failure.',
            ),
    })
        .prefault({})
        .describe('Severity settings for automated code quality checks.'),
};

function program(row, path) {
    const cases = row.cases ?? (row.mode === 'stdout' ? [{input: '', output: ''}] : []);
    if (row.mode === 'none') {
        if (cases.length)
            throw Error(`${path}.cases — для режима «Без тестов» оставьте список пустым.`);
        return savedActivity({...row, id: row.id ?? newId(), kind: 'program'});
    }
    if (
        !cases.length ||
        cases.some((c) => (row.mode === 'unit' ? !('code' in c) : !('output' in c)))
    ) {
        throw Error(`${path}.cases — проверки должны соответствовать режиму ${row.mode}.`);
    }
    return {
        ...row,
        id: row.id ?? newId(),
        kind: 'program',
        cases: cases.map((c) => ({id: newId(), input: '', output: '', code: '', ...c})),
    };
}

// The importer checks the case shape after applying the default mode (stdout).
const programRules = {
    allOf: [
        {
            if: {required: ['mode'], properties: {mode: {const: 'unit'}}},
            then: {
                required: ['cases'],
                properties: {cases: {minItems: 1, items: {required: ['code']}}},
            },
        },
        {
            if: {required: ['mode'], properties: {mode: {const: 'none'}}},
            then: {properties: {cases: {maxItems: 0}}},
        },
        {
            if: {properties: {mode: {const: 'stdout'}}},
            then: {properties: {cases: {minItems: 1, items: {required: ['input', 'output']}}}},
        },
    ],
};

const legacyBankSubject = id
    .optional()
    .describe(
        'Legacy field accepted for compatibility. Omit it when creating shared bank materials.',
    );
const bankSchema = object({
    _comment: comment,
    tasks: z
        .array(object({id: key, subject: legacyBankSubject, ...programFields}).meta(programRules))
        .default([])
        .describe('Programming tasks to add to the shared bank.'),
    questions: z
        .array(
            object({
                id: key,
                subject: legacyBankSubject,
                title: title.describe('Name of the theory question in the shared bank.'),
                prompt: nonblank.describe(
                    'Theory question that students are asked to explain, in Markdown.',
                ),
                taskIds: z
                    .array(id)
                    .default([])
                    .describe(
                        'IDs of bank programming tasks related to this theory question. May reference tasks imported in this file.',
                    ),
            }),
        )
        .default([])
        .describe(
            'Theory questions to add to the shared bank, optionally linked to programming tasks.',
        ),
});

function linkedTask(tasks, taskId, path) {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) throw Error(`${path} — задача «${taskId}» отсутствует в банке.`);
    return task;
}

export function readBank(data, current) {
    const rows = parse(bankSchema, data);
    if (!rows.tasks.length && !rows.questions.length)
        throw Error('Добавьте хотя бы одну задачу или теоретический вопрос.');
    const ids = new Set(current.tasks.map((t) => t.id));
    const tasks = rows.tasks.map(({subject, ...row}, i) => {
        const path = `tasks.${i}`;
        uniqueId(ids, row.id, path + '.id');
        return program(row, path);
    });
    const allTasks = [...current.tasks, ...tasks];
    const questionIds = new Set(current.questions.map((q) => q.id));
    const questions = rows.questions.map(({subject, ...q}, i) => {
        const path = `questions.${i}`;
        uniqueId(questionIds, q.id, path + '.id');
        for (const taskId of q.taskIds) linkedTask(allTasks, taskId, path + '.taskIds');
        return {...q, kind: 'theory', taskIds: [...new Set(q.taskIds)]};
    });
    return {tasks, questions};
}

const answer = object({
    text: nonblank.describe('Answer choice displayed to the student.'),
    correct: flag.describe(
        'Whether this choice belongs to the correct answer. Mark every correct choice.',
    ),
}).transform((a) => ({...a, id: newId()}));
const question = object({
    prompt: nonblank.describe('Question text presented to the student, in Markdown.'),
    minutes: minutes
        .default('5')
        .describe(
            'Time allowed for this question in minutes when the quiz uses a per-question timer.',
        ),
    answers: z
        .array(answer)
        .min(1)
        .refine(
            (answers) => answers.some((a) => a.correct),
            'Отметьте хотя бы один правильный ответ.',
        )
        .meta({contains: {required: ['correct'], properties: {correct: {const: true}}}})
        .describe('Answer choices for this question. At least one must be marked correct.'),
}).transform((q) => ({...q, id: newId()}));
const quiz = object({
    kind: z.literal('quiz').describe('Selects the quiz activity format.'),
    title: title.describe('Quiz name shown in the bank and in assignments.'),
    attempts: minutes.default('1').describe('Number of attempts a student may make at the quiz.'),
    threshold: minutes
        .default('1')
        .describe('Minimum number of correctly answered questions required to pass.'),
    shuffle: z.boolean().default(true).describe('Randomize the order of answer choices.'),
    back: flag.describe(
        'Allow students to return to earlier questions. Requires the whole-quiz timer.',
    ),
    timer: z
        .enum(['whole', 'question'])
        .default('whole')
        .describe(
            'Use whole for one time limit on the quiz or question for a separate timer per question.',
        ),
    minutes: minutes
        .default('30')
        .describe('Total time allowed in minutes when the whole-quiz timer is selected.'),
    questions: z
        .array(question)
        .min(1)
        .describe('Questions presented in this order during a quiz attempt.'),
}).meta({
    description: 'The passing threshold cannot exceed the number of questions.',
    if: {required: ['timer'], properties: {timer: {const: 'question'}}},
    then: {properties: {back: {const: false}}},
});
const localDate = text
    .regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/, 'Ожидается локальная дата ГГГГ-ММ-ДДTЧЧ:ММ.')
    .refine((value) => {
        const d = new Date(value);
        if (!Number.isFinite(d.getTime())) return false;
        return (
            new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) ===
            value
        );
    }, 'Несуществующая дата или время.');
const inlineProgram = object({
    kind: z.literal('program').describe('Selects the C++ programming task format.'),
    ...programFields,
}).meta(programRules);
const inlineActivity = z.discriminatedUnion('kind', [quiz, inlineProgram]);

const activitiesFile = collection(
    'activities',
    inlineActivity,
    'New quizzes and programming tasks to append to the draft in this order.',
);

function editableActivity(activity, path) {
    if (activity.kind === 'program') return program(activity, path);
    if (
        Number(activity.threshold) > activity.questions.length ||
        (activity.back && activity.timer === 'question')
    ) {
        throw Error(
            `${path} — проверьте порог зачёта и совместимость таймера с возвратом к вопросам.`,
        );
    }
    return {...activity, id: newId()};
}

export function readActivityDrafts(data, kind) {
    const {activities} = parse(activitiesFile, data);
    if (kind && (activities.length !== 1 || activities[0].kind !== kind)) {
        throw Error(
            kind === 'quiz'
                ? 'Выберите файл с одним тестом.'
                : 'Выберите файл с одной задачей на программирование.',
        );
    }
    return activities.map((activity, i) => editableActivity(activity, `activities.${i}`));
}

const deadline = localDate.describe(
    'Submission deadline as local YYYY-MM-DDTHH:mm. It must follow the start and fall within the subject academic year.',
);
const workSchema = object({
    assessmentType: z
        .enum(['credit', 'exam'])
        .optional()
        .describe(
            'Type of assessment. Use credit for a course credit or exam for an examination. Defaults to credit in the assessment catalogue.',
        ),
    id: key,
    subject: id
        .optional()
        .describe('Accessible subject ID. Omit only if a subject is already selected.'),
    title: title
        .optional()
        .describe(
            'Optional input title. For assessments the application generates the displayed title from the subject, type and retake status.',
        ),
    description: text
        .default('')
        .describe('Preparation topics and reading material for students, in Markdown.'),
    opensAt: localDate.describe(
        'Planned opening as local YYYY-MM-DDTHH:mm within the subject academic year. Assessments require the teacher to open access.',
    ),
    dueAt: deadline
        .optional()
        .describe(
            'Planned end as local YYYY-MM-DDTHH:mm. Supply an end or a duration; if both are present, they must agree.',
        ),
    durationMinutes: positive
        .optional()
        .describe(
            'Length of the assessment in minutes, counted from the moment the teacher opens access.',
        ),
    retake: z
        .boolean()
        .optional()
        .describe(
            'Mark this assessment as a retake. Its number is assigned automatically for this subject and assessment type.',
        ),
    sequential: z
        .boolean()
        .default(true)
        .describe('Require automated success on each activity before unlocking the next one.'),
    review: z
        .boolean()
        .default(true)
        .describe('Require teacher confirmation before the assignment as a whole receives credit.'),
    activities: z
        .array(
            z.union([
                inlineActivity,
                object({
                    taskId: id.describe(
                        'ID of an existing bank programming task to attach at this position.',
                    ),
                }),
                object({
                    quizId: id.describe('ID of an existing bank quiz to attach at this position.'),
                }),
            ]),
        )
        .default([])
        .describe(
            'Activities in solving order. Define a new activity inline or attach a bank activity by ID.',
        ),
});

const worksFile = collection(
    'works',
    workSchema,
    'Practical assignments or assessments to import.',
);
const practicalRow = workSchema
    .omit({assessmentType: true, durationMinutes: true, retake: true})
    .extend({
        title: title.describe('Practical assignment name shown in the catalogue and to students.'),
        dueAt: deadline,
    });
const assessmentRow = workSchema.meta({
    anyOf: [{required: ['durationMinutes']}, {required: ['dueAt']}],
    description:
        'Defaults to a credit. If duration and deadline are both supplied they must agree.',
});

export const importFileSchemas = {
    subjects: subjectsFile,
    tasks: bankSchema.meta({
        anyOf: ['tasks', 'questions'].map((field) => ({
            required: [field],
            properties: {[field]: {minItems: 1}},
        })),
    }),
    works: collection('works', practicalRow, 'Practical assignments to add to the catalogue.'),
    work: collection(
        'works',
        practicalRow,
        'One practical assignment to load into the creation form.',
        true,
    ),
    assessments: collection(
        'works',
        assessmentRow,
        'Credits and exams to add to the assessment catalogue.',
    ),
    assessment: collection(
        'works',
        assessmentRow,
        'One credit or exam to load into the creation form.',
        true,
    ),
    activities: activitiesFile,
    quiz: collection(
        'activities',
        quiz,
        'One quiz to replace the quiz currently being edited.',
        true,
    ),
    program: collection(
        'activities',
        inlineProgram,
        'One programming task to replace the task currently being edited.',
        true,
    ),
};

export function readWorks(data, subjects, fallback, current, demoWorks, assessments) {
    const rows = parse(worksFile, data).works;
    const ids = new Set([...demoWorks, ...current.works].map((w) => w.id));
    const tasks = [];
    const questions = [];
    const works = rows.map((w, i) => {
        const path = `works.${i}`;
        if (assessments === false && w.assessmentType)
            throw Error(path + ' — импортируйте аттестацию в разделе «Зачеты и экзамены».');
        if (assessments && !w.assessmentType) w.assessmentType = 'credit';
        uniqueId(ids, w.id, path + '.id');
        const subject = resolveSubject(w, fallback, subjects, path);
        const [first, last] = (academicYearOf(subject) ?? currentSemester().academicYear).split(
            '/',
        );
        const start = new Date(w.opensAt);
        const {durationMinutes, ...record} = w;
        if (
            !w.assessmentType &&
            (!w.title || !w.dueAt || durationMinutes !== undefined || w.retake !== undefined)
        ) {
            throw Error(path + ' — для практической работы укажите название и срок сдачи.');
        }
        const end = durationMinutes ? assessmentEnd(start, durationMinutes) : new Date(w.dueAt);
        if (durationMinutes && w.dueAt && end.getTime() !== Date.parse(w.dueAt))
            throw Error(path + ' — длительность не соответствует сроку.');
        if (
            !(end > start) ||
            start < new Date(first + '-09-01T00:00') ||
            end > new Date(last + '-08-31T23:59')
        ) {
            throw Error(
                `${path} — даты должны входить в учебный год предмета, а сдача должна быть позже открытия.`,
            );
        }
        const attached = new Set();
        const activities = w.activities.map((activity, j) => {
            const itemPath = path + '.activities.' + j;
            if ('quizId' in activity) {
                const quiz = current.questions.find(
                    (row) => row.kind === 'quiz' && row.id === activity.quizId,
                );
                if (!quiz) throw Error(`${itemPath} — тест отсутствует в банке.`);
                return {...quiz, id: newId(), quizId: quiz.id};
            }
            if ('taskId' in activity) {
                uniqueId(attached, activity.taskId, itemPath + '.taskId');
                const task = linkedTask(current.tasks, activity.taskId, itemPath);
                return {...task, id: newId(), taskId: task.id};
            }
            const item = editableActivity(activity, itemPath);
            if (item.kind === 'quiz') {
                questions.push({...item, taskIds: []});
                return {...item, quizId: item.id};
            }
            tasks.push(item);
            return {...item, taskId: item.id};
        });
        return {
            ...record,
            ...(w.assessmentType && {awaitingOpening: true}),
            title: w.assessmentType
                ? assessmentTitle(w.assessmentType, subject.title, w.retake)
                : w.title,
            subject: subject.id,
            opensAt: start.toISOString(),
            dueAt: end.toISOString(),
            activities,
        };
    });
    return {works: numberRetakes(works, numberRetakes(current.works)), tasks, questions};
}

export function readWorkDraft(data, subjects, fallback, current, demoWorks, assessments) {
    if (Array.isArray(data?.works) && data.works.length > 1) {
        throw Error(
            'Для этой формы выберите файл с одной работой. Несколько работ можно импортировать в списке работ.',
        );
    }
    const {
        works: [work],
        tasks,
        questions,
    } = readWorks(data, subjects, fallback, current, demoWorks, assessments);
    const inline = new Map([...tasks, ...questions].map((item) => [item.id, item]));
    return {
        ...work,
        activities: work.activities.map((item) => inline.get(item.taskId ?? item.quizId) ?? item),
    };
}
