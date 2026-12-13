const time = new Intl.DateTimeFormat('ru-RU', {hour: '2-digit', minute: '2-digit'});

export function formatWorkPeriod({opensAt, dueAt, assessmentType}) {
    const start = opensAt ? new Date(opensAt) : null;
    const end = new Date(dueAt);
    const date = new Intl.DateTimeFormat('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: start && start.getFullYear() !== end.getFullYear() ? 'numeric' : undefined,
    });
    const dates = start ? date.formatRange(start, end) : `До ${date.format(end)}`;
    const sameDay = start?.toDateString() === end.toDateString();
    if (!assessmentType && !sameDay) return {dates};

    const times = start ? `${time.format(start)} — ${time.format(end)}` : `До ${time.format(end)}`;
    return {dates, times};
}
