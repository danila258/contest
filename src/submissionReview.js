import {demoStudent, studentHasAccess, students} from './subjectOptions.js';
import {fixtureActivities} from './submissionReviewFixtures.js';

function legacyItem(work) {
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
        : {id: work.id, title: work.title, kind: 'program'};
}

function legacyAttempt(work, attempt) {
    const {answer} = attempt;
    if (answer == null) return attempt;
    return work.question
        ? {...attempt, score: Number(answer === work.correct), draft: {answers: {answer: [answer]}}}
        : {...attempt, draft: {sources: {'main.cpp': answer}}};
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
    status,
    demo = false,
}) {
    if (!subject) return [];
    return students
        .filter((s) => studentHasAccess(subject, s))
        .map((student) => {
            const own = student.id === demoStudent.id;
            const fixture = demo && fixtureActivities(student.id);
            const version = own ? studentWork : currentWork;
            const activities =
                fixture ||
                (version.activities ?? [legacyItem(version)]).map((item) => ({
                    item,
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
                fixture: Boolean(fixture),
                progress: `${totals.passed} из ${activities.length}`,
                status:
                    own && !demo
                        ? status
                        : activities.some((a) => a.history.length)
                          ? activities.every((a) => a.history.at(-1)?.status === 'Зачтено')
                              ? 'Зачтено'
                              : 'На доработке'
                          : 'Не приступал',
            };
        });
}
