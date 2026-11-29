export const assessmentPage = 'Зачеты и экзамены';
export const assessmentTypes = [
    {value: 'credit', content: 'Зачёт'},
    {value: 'exam', content: 'Экзамен'},
];

export function assessmentLabel(type) {
    return assessmentTypes.find((option) => option.value === type)?.content;
}

export function assessmentTitle(type, subjectTitle, retake) {
    return [assessmentLabel(type), subjectTitle, ...(retake ? ['Пересдача'] : [])].join(' · ');
}

export function assessmentEnd(start, minutes) {
    return new Date(start.getTime() + Number(minutes) * 60_000);
}

export function scheduledMinutes(work) {
    return String((Date.parse(work.dueAt) - Date.parse(work.opensAt)) / 60_000);
}

// Reserve existing numbers first so migrating older records cannot renumber saved assessments.
export function numberRetakes(works, existing = []) {
    const highest = new Map();
    const group = (work) => JSON.stringify([work.subject, work.assessmentType]);
    for (const work of [...existing, ...works]) {
        if (work.retake && Number.isSafeInteger(work.retakeNumber)) {
            const key = group(work);
            highest.set(key, Math.max(highest.get(key) ?? 0, work.retakeNumber));
        }
    }
    return works.map((work) => {
        if (!work.assessmentType || !work.retake) return work;
        const key = group(work);
        const retakeNumber = work.retakeNumber ?? (highest.get(key) ?? 0) + 1;
        highest.set(key, Math.max(highest.get(key) ?? 0, retakeNumber));
        const base = work.title.replace(/ · Пересдача(?: №\d+)?$/u, '');
        return {...work, retakeNumber, title: base + ' · Пересдача №' + retakeNumber};
    });
}

export const classStarts = ['09:00', '10:40', '12:40', '14:20', '16:20', '18:00', '19:40'];

export function openAssessment(work, now) {
    if (!work.assessmentType || !work.awaitingOpening) return work;
    return {
        ...work,
        awaitingOpening: false,
        plannedStart: work.opensAt,
        opensAt: now.toISOString(),
        dueAt: assessmentEnd(now, scheduledMinutes(work)).toISOString(),
    };
}
