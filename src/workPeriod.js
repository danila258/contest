const time = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow',
    hour: '2-digit',
    minute: '2-digit',
});

function moscowDate(date) {
    return new Date(date.getTime() + 3 * 3600000).toISOString().slice(0, 10);
}
function instant(value) {
    return new Date(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value) ? value + '+03:00' : value);
}
export function formatWorkPeriod({opensAt, dueAt, assessmentType}) {
    const start = opensAt ? instant(opensAt) : null;
    const end = instant(dueAt);
    const date = new Intl.DateTimeFormat('ru-RU', {
        timeZone: 'Europe/Moscow',
        day: 'numeric',
        month: 'long',
        year:
            start && moscowDate(start).slice(0, 4) !== moscowDate(end).slice(0, 4)
                ? 'numeric'
                : undefined,
    });
    const dates = start ? date.formatRange(start, end) : `До ${date.format(end)}`;
    const sameDay = start && moscowDate(start) === moscowDate(end);
    if (!assessmentType && !sameDay) return {dates};

    const times = start ? `${time.format(start)} — ${time.format(end)}` : `До ${time.format(end)}`;
    return {dates, times};
}
