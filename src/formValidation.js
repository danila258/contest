export function integerError(value, {required = true, min = 1, max} = {}) {
    if (value === '') return required ? 'Заполните это поле.' : '';
    if (!/^[0-9]+$/.test(value) || !Number.isSafeInteger(Number(value)))
        return 'Введите целое число цифрами от 0 до 9.';
    if (Number(value) < min) return `Введите число не меньше ${min}.`;
    if (max !== undefined && Number(value) > max) return `Введите число не больше ${max}.`;
    return '';
}

export function contentError(items, {standalone = false} = {}) {
    for (const [index, item] of items.entries()) {
        const prefix = standalone ? '' : `Задание ${index + 1}. `;
        if (!item.title.trim()) return prefix + 'Укажите название.';
        if (item.kind === 'quiz') {
            if (integerError(item.attempts))
                return prefix + 'Укажите целое положительное количество попыток.';
            if (integerError(item.threshold, {max: item.questions.length}))
                return prefix + 'Порог зачёта должен быть от 1 до числа вопросов.';
            if (item.timer === 'whole' && integerError(item.minutes))
                return prefix + 'Укажите время на тест в целых минутах.';
            for (const [j, q] of item.questions.entries()) {
                if (item.timer === 'question' && integerError(q.minutes))
                    return prefix + `В вопросе ${j + 1} укажите время в целых минутах.`;
                if (
                    !q.prompt.trim() ||
                    q.answers.some((a) => !a.text.trim()) ||
                    !q.answers.some((a) => a.correct)
                ) {
                    return (
                        prefix +
                        `В вопросе ${j + 1} заполните условие и варианты, отметьте хотя бы один правильный ответ.`
                    );
                }
            }
        } else {
            if (integerError(item.minutes ?? '', {required: false}))
                return prefix + 'Введите лимит времени в целых минутах или оставьте поле пустым.';
            if (!item.prompt.trim()) return prefix + 'Заполните условие задачи.';
            if (item.mode === 'unit' && item.cases.some((c) => !c.code.trim()))
                return prefix + 'Заполните код каждого unit-теста.';
        }
    }
    return '';
}
