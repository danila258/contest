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
    return activity.passed ?? passedAttempt(activity.item, activity.history.at(-1));
}

export function passedAllAutotests({activities}) {
    return (
        activities.length > 0 &&
        activities.every(
            ({item, history, successful}) =>
                successful ?? history.some((attempt) => passedAttempt(item, attempt)),
        )
    );
}

export function activityStatus(work, row, activity) {
    if (!activity?.history.length) return activity?.started ? 'Не готово' : '—';
    if (activity.history.at(-1)?.passed === null) return 'Проверяется';
    if (!passedActivity(activity)) return 'Не готово';
    if (row.state) {
        if (row.state === 'approved') return 'Зачтено';
        if (row.state === 'revise') return 'На доработке';

        return (row.snapshot?.review ?? work.review) ? 'К проверке' : 'Зачтено';
    }
    if (!work.review || row.decision?.approved) return 'Зачтено';
    return row.decision ? 'На доработке' : 'К проверке';
}

export function matchesProgress(work, row, filter) {
    if (!filter) return true;
    if (row.state && filter === 'Зачтено') return row.state === 'approved';
    if (row.state && filter === 'К проверке') return row.state === 'waiting';
    if (row.state && filter === 'На доработке') return row.state === 'revise';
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
