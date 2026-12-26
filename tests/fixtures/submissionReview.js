import {summarize} from '../../src/submissionReview.js';
export * from '../../src/submissionReview.js';
import {exampleActivities} from './submissionReviewFixtures.js';
import {works as demoWorks} from './data.js';
import {demoStudent, studentHasAccess, students} from './subjectOptions.js';

export function legacyItem(work) {
    return work.question
        ? {
              id: work.id,
              title: work.title,
              kind: 'quiz',
              questions: [
                  {
                      id: 'answer',
                      prompt: work.question,
                      answers: work.answers.map((text) => ({
                          id: text,
                          text,
                          correct: text === work.correct,
                      })),
                  },
              ],
          }
        : {
              id: work.id,
              title: work.title,
              kind: 'program',
              prompt: work.task,
              example:
                  work.example ??
                  demoWorks.find((demo) => demo.id === work.id && demo.task === work.task)?.example,
          };
}

export function legacyAttempt(work, attempt) {
    const {answer} = attempt;
    if (answer == null) return attempt;
    return work.question
        ? {...attempt, score: Number(answer === work.correct), draft: {answers: {answer: [answer]}}}
        : {...attempt, draft: {sources: {'main.cpp': answer}}};
}

export function reviewRows({
    subject,
    currentWork,
    studentWork,
    activityAttempts,
    submissions,
    legacyStarted = false,
    status,
}) {
    if (!subject) return [];
    return students
        .filter((s) => studentHasAccess(subject, s))
        .map((student) => {
            const own = student.id === demoStudent.id;
            const version = own ? studentWork : currentWork;
            const activities =
                exampleActivities(currentWork, student.id) ??
                (version.activities ?? [legacyItem(version)]).map((item) => ({
                    item,
                    started:
                        own &&
                        (version.activities
                            ? Boolean(activityAttempts[item.id]?.draft)
                            : legacyStarted),
                    history: !own
                        ? []
                        : version.activities
                          ? (activityAttempts[item.id]?.history ?? [])
                          : submissions.map((a) => legacyAttempt(version, a)),
                }));
            const totals = summarize(activities);
            return {
                ...student,
                activities,
                ...totals,
                status: own
                    ? status
                    : (activities.find((a) => a.history.length)?.history.at(-1)?.status ??
                      'Не приступал'),
            };
        });
}

// An incomplete report can establish a failure, but never a successful test run.
export function programChecks(item, attempt) {
    const {compiled, results} = attempt;
    const cases = (item.cases ?? []).map((test) => {
        const actual = compiled === false ? undefined : results?.[test.id];
        return {...test, actual, passed: actual == null ? null : actual === test.output};
    });
    function testStatus() {
        if (item.mode === 'none') return 'Не настроены';
        if (compiled === false) return 'Пропущены';
        if (cases.some((test) => test.passed === false)) return 'Ошибка';
        if (cases.length && cases.every((test) => test.passed)) return 'Успешно';
        return 'Нет данных';
    }
    function analysisStatus(check) {
        if (item.checks?.[check] === 'off') return 'Отключён';
        return compiled === false ? 'Пропущен' : 'Нет данных';
    }
    const stages = [
        {
            id: 'compile',
            title: 'Компиляция',
            status: compiled == null ? 'Нет данных' : compiled ? 'Успешно' : 'Ошибка',
        },
        {id: 'static', title: 'Статический анализ', status: analysisStatus('static')},
        {id: 'dynamic', title: 'Динамический анализ', status: analysisStatus('dynamic')},
        {id: 'tests', title: 'Тесты', status: testStatus()},
    ];
    return {
        cases,
        stages,
        initialStage: stages.find((stage) => stage.status === 'Ошибка') ?? stages[0],
    };
}
