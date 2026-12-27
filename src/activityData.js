import {starter} from './data.js';

import {newId as id} from './newId.js';
export const answer = () => ({id: id(), text: '', correct: false});
export const question = () => ({id: id(), prompt: '', minutes: '5', answers: [answer(), answer()]});
export const testCase = () => ({id: id(), input: '', output: '', code: ''});
export const defaultChecks = {format: 'block', static: 'warn', dynamic: 'warn'};
export const checkModes = {off: 'Отключено', warn: 'Только замечание', block: 'Обязательно'};
export const programModes = {stdout: 'Сравнение STDOUT', unit: 'Unit-тесты', none: 'Без тестов'};

export function savedActivity(item) {
    return item.kind === 'program' && item.mode === 'none'
        ? {...item, cases: [], logs: false}
        : item;
}

export const files = ['main.cpp', 'task_name.cpp', 'task_name.h'];
export function newActivity(kind) {
    const common = {id: id(), kind, title: ''};
    if (kind === 'quiz')
        return {
            ...common,
            attempts: '1',
            threshold: '1',
            back: false,
            shuffle: true,
            timer: 'whole',
            minutes: '30',
            questions: [question()],
        };
    return {
        ...common,
        prompt: '',
        mode: 'stdout',
        sources: {'main.cpp': starter},
        cases: [testCase()],
        reference: '',
        minutes: '',
        logs: false,
        checks: {...defaultChecks},
    };
}

export function filterBankMaterials(materials, type, linkedWorks) {
    if (!type) return materials;
    return materials.filter((material) =>
        linkedWorks(material).some((work) => (work.assessmentType || 'practice') === type),
    );
}

// Older snapshots can identify a quiz by its original work and activity IDs.
export function worksUsingActivity(works, item, ownerId, bankQuizzes) {
    const isQuiz = item.kind === 'quiz';
    const promotedQuiz =
        isQuiz &&
        ownerId &&
        bankQuizzes.find(
            (quiz) => quiz.sourceWorkId === ownerId && quiz.sourceActivityId === item.id,
        );
    const quizId = item.quizId ?? promotedQuiz?.id ?? (ownerId ? undefined : item.id);
    const quiz = isQuiz && bankQuizzes.find((row) => row.id === quizId && row.kind === 'quiz');
    const taskId = item.taskId ?? item.id;
    return works.filter((work) => {
        if (ownerId && work.id === ownerId) return true;
        if (!work.activities) {
            return isQuiz
                ? Boolean(
                      work.question &&
                      quiz?.sourceWorkId === work.id &&
                      quiz.sourceActivityId === work.id,
                  )
                : Boolean(work.task && work.id === taskId);
        }
        return work.activities.some((activity) => {
            if (activity.kind !== item.kind) return false;
            if (!isQuiz) return (activity.taskId ?? activity.id) === taskId;
            return (
                Boolean(quizId && activity.quizId === quizId) ||
                (quiz?.sourceWorkId === work.id && quiz.sourceActivityId === activity.id)
            );
        });
    });
}
