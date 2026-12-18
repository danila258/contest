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

export function invalidReviewText(value) {
    return value !== '' && !value.trim();
}

export function studentFeedback(decision, version) {
    if (!decision || decision.version !== version) return null;
    return {approved: decision.approved, comment: decision.comment};
}

// A decision belongs to the submitted versions the teacher actually reviewed.
export function reviewVersion(activities) {
    return JSON.stringify(
        activities.map(({item, history}) => [item.id, history.length, history.at(-1)?.time]),
    );
}

function passedAttempt(item, attempt) {
    return attempt?.status === 'Зачтено' && (item.kind === 'quiz' || attempt.compiled === true);
}

export function passedActivity(activity) {
    return passedAttempt(activity.item, activity.history.at(-1));
}

export function passedAllAutotests({activities}) {
    return (
        activities.length > 0 &&
        activities.every(({item, history}) =>
            history.some((attempt) => passedAttempt(item, attempt)),
        )
    );
}

export function activityStatus(work, row, activity) {
    if (!activity?.history.length) return activity?.started ? 'Не готово' : '—';
    if (!passedActivity(activity)) return 'Не готово';
    if (!work.review || row.decision?.approved) return 'Зачтено';
    return row.decision ? 'На доработке' : 'К проверке';
}

export function matchesProgress(work, row, filter) {
    if (!filter) return true;
    if (filter === 'Нет решений') {
        return row.activities.some((activity) => activity.history.length === 0);
    }
    const statuses = row.activities.map((activity) => activityStatus(work, row, activity));
    if (filter === 'К проверке') {
        return (
            statuses.includes('К проверке') &&
            statuses.every((status) => status === 'К проверке' || status === 'Зачтено')
        );
    }
    if (filter === 'Зачтено') {
        return statuses.length > 0 && statuses.every((status) => status === 'Зачтено');
    }
    return statuses.includes(filter);
}

export function summarize(activities) {
    const totals = {
        attempts: 0,
        passed: 0,
        programs: 0,
        compiled: 0,
        missing: 0,
        unknown: 0,
        failed: 0,
    };
    for (const {item, history} of activities) {
        const latest = history.at(-1);
        totals.attempts += history.length;
        totals.passed += Number(latest?.status === 'Зачтено');
        if (item.kind !== 'program') continue;
        totals.programs++;
        if (!latest) totals.missing++;
        else if (latest.compiled == null) totals.unknown++;
        else if (latest.compiled) totals.compiled++;
        else totals.failed++;
    }
    return totals;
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
