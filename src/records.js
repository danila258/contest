import {api} from './api.js';
import {files} from './activityData.js';
import {scheduledMinutes} from './assessment.js';

export function activity(data, id) {
    const item = {...data, id};
    if (data.kind === 'quiz') {
        for (const field of ['attempts', 'minutes', 'threshold']) item[field] = String(data[field]);
        item.questions = (
            data.questions ??
            Array.from({length: data.questionCount}, (_, i) => ({
                minutes: data.questionMinutes?.[i],
            }))
        ).map((q, i) => ({
            ...q,
            id: String(i),
            minutes: String(q.minutes ?? 5),
            answers: q.answers?.map((a, j) => ({...a, id: String(j)})),
        }));
    } else if (data.kind === 'program') {
        item.minutes = String(data.minutes ?? '');
        item.cases = data.cases?.map((c, i) => ({
            input: '',
            output: '',
            code: '',
            ...c,
            id: String(i),
        }));
        if (typeof data.reference === 'object') {
            item.referenceFiles = data.reference;
            item.reference = data.reference[data.mode === 'unit' ? 'task_name.cpp' : 'main.cpp'];
        }
    }
    return item;
}

export function workRecord({data, ...row}) {
    const awaitingOpening = Boolean(data.assessmentType && !data.dueAt);
    return {
        ...row,
        ...data,
        awaitingOpening,
        dueAt:
            data.dueAt ??
            new Date(Date.parse(data.opensAt) + data.durationMinutes * 60000).toISOString(),
        activities: data.activities.map((a, i) => ({
            ...activity(a, (a.material ?? row.id) + '/' + i),
            ...(a.material && {[a.kind === 'quiz' ? 'quizId' : 'taskId']: a.material}),
        })),
    };
}

export function materialBody(item) {
    const {
        kind,
        title,
        prompt,
        mode,
        checks,
        logs,
        reference,
        referenceFiles,
        sources,
        back,
        shuffle,
        timer,
        taskIds,
    } = item;
    const minutes = Number(item.minutes) || '';
    if (kind === 'theory') return {kind, title, prompt, taskIds};
    if (kind === 'quiz')
        return {
            kind,
            title,
            back,
            shuffle,
            timer,
            minutes: minutes || 30,
            attempts: Number(item.attempts),
            threshold: Number(item.threshold),
            questions: item.questions.map((q) => ({
                prompt: q.prompt,
                minutes: Number(q.minutes) || 5,
                answers: q.answers.map(({text, correct}) => ({text, correct})),
            })),
        };
    const names = mode === 'unit' ? files : ['main.cpp'];
    const subset = (map) => Object.fromEntries(names.map((name) => [name, map[name] ?? '']));
    return {
        kind,
        title,
        prompt,
        minutes,
        mode,
        checks,
        logs,
        sources: subset(sources),
        reference: referenceFiles
            ? {
                  ...subset(referenceFiles),
                  [mode === 'unit' ? 'task_name.cpp' : 'main.cpp']: reference,
              }
            : reference,
        cases:
            mode === 'none'
                ? []
                : item.cases.map(({input, output, code}) =>
                      mode === 'unit' ? {code} : {input, output},
                  ),
    };
}

export function workBody(work) {
    const {
        subject,
        title,
        description,
        sequential,
        review,
        assessmentType,
        retake,
        opensAt,
        dueAt,
        activities,
    } = work;
    return {
        subject,
        description,
        sequential,
        review,
        opensAt,
        ...(assessmentType
            ? {assessmentType, retake, durationMinutes: Number(scheduledMinutes(work))}
            : {title, dueAt}),
        activities: activities.map((a) =>
            a.taskId ? {taskId: a.taskId} : a.quizId ? {quizId: a.quizId} : materialBody(a),
        ),
    };
}

export function subjectBody(form, original, copy) {
    const {
        title,
        academicYear,
        semesterNumber,
        description,
        faq,
        review,
        color,
        icon,
        groups,
        studentIds,
        teachers,
        grants,
    } = form;
    const creating = copy || !original;
    return {
        revision: original?.revision,
        source: copy ? original.id : undefined,
        data:
            creating || original.rights.includes('edit')
                ? {title, academicYear, semesterNumber, description, faq, review, color, icon}
                : undefined,
        ...(creating || original.roster
            ? {
                  roster: {groups, students: studentIds},
                  previous: creating ? undefined : original.roster,
                  previousPermissions: creating ? [] : original.permissions,
                  permissions: teachers
                      .filter((uid) => uid !== form.owner)
                      .map((uid) => ({uid, rights: grants[uid] ?? ['view']})),
              }
            : {}),
    };
}

export const workPath = (w) => (w.assessmentType ? '/assessments' : '/assignments');
export async function catalogue(teacher) {
    const [view, users = [], groups = [], tasks = [], quizzes = [], theory = []] =
        await Promise.all(
            (teacher
                ? ['/workspace', '/users', '/groups', '/tasks', '/quizzes', '/questions']
                : ['/workspace']
            ).map((path) => api(path)),
        );
    const material = ({data, id, revision, editable}) => ({
        ...activity(data, id),
        revision,
        editable,
    });
    return {
        subjects: view.subjects.map(({data, ...s}) => ({...s, ...data})),
        works: view.works.map(workRecord),
        offset: Date.parse(view.serverTime) - Date.now(),
        users,
        groups,
        tasks: tasks.map(material),
        questions: quizzes.map(material),
        theory: theory.map(material),
    };
}
