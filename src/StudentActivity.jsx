import React, {useEffect, useState} from 'react';
import {Button, Card, Checkbox, Icon, Label, RadioGroup, Text} from '@gravity-ui/uikit';
import {ArrowLeft, ArrowRight, Eye, EyeSlash, Stopwatch} from '@gravity-ui/icons';
import MarkdownContent from './MarkdownContent';
import {StudentProgram} from './StudentProgram';
import {attemptDeadline, beginAttempt, expireAttempt, finishAttempt} from './studentAttempt';

function countdown(milliseconds) {
    const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map((value) => String(value).padStart(2, '0'))
        .join(':');
}

export default function StudentActivity({item, state, due, update, legacy, position, navigation}) {
    const [error, setError] = useState('');
    const [now, setNow] = useState(Date.now);
    const [showTimer, setShowTimer] = useState(true);
    const isQuiz = item.kind === 'quiz';
    const draft = legacy && Date.now() >= due ? null : state?.draft;
    const history = state?.history ?? [];
    const latest = history.at(-1);
    function change(transform) {
        try {
            update((previous) => {
                const now = Date.now();
                const current = expireAttempt(item, previous, due, now);
                return current !== previous || now >= due ? current : transform(current, now);
            });
            setError('');
        } catch {
            setError('Не удалось сохранить изменения в браузере.');
        }
    }
    const deadline = draft && !legacy ? attemptDeadline(item, draft, due) : null;
    const hasTimer = Boolean(draft && (item.minutes || (isQuiz && item.timer === 'question')));
    useEffect(() => {
        if (!state)
            change((current, time) =>
                current.draft || current.history.length
                    ? current
                    : {...current, draft: beginAttempt(item, time)},
            );
    }, [item.id, state == null, due]);
    useEffect(() => {
        if (deadline == null) return;
        function tick() {
            const time = Date.now();
            if (time >= deadline) change((current) => current);
            if (hasTimer && showTimer) setNow(time);
        }
        tick();
        const timer = setInterval(tick, 1000);
        return () => clearInterval(timer);
    }, [item.id, deadline, hasTimer, showTimer]);

    function edit(transform) {
        if (legacy) {
            if (Date.now() >= due) return;
            const next = transform(draft);
            if (isQuiz && !next.answers.answer) return;
            try {
                legacy.save(isQuiz ? next.answers.answer[0] : next.sources['main.cpp']);
                setError('');
            } catch {
                setError('Не удалось сохранить изменения в браузере.');
            }
            return;
        }
        change((current, now) =>
            current.draft ? {...current, draft: transform(current.draft, now)} : current,
        );
    }
    const question = isQuiz && draft ? item.questions[draft.index] : null;
    const selected = question ? (draft.answers[question.id] ?? []) : [];
    const choices = question
        ? draft.order[draft.index].map((id) => question.answers.find((a) => a.id === id))
        : [];
    const multiple = question?.answers.filter((a) => a.correct).length > 1;
    function answer(values) {
        edit((d) =>
            d.index === draft.index ? {...d, answers: {...d.answers, [question.id]: values}} : d,
        );
    }
    const canRetry = !isQuiz || history.length < Number(item.attempts);
    function submit() {
        if (legacy) {
            try {
                legacy.submit();
                setError('');
            } catch {
                setError('Не удалось сохранить попытку в браузере.');
            }
        } else change((s, time) => (s.draft ? finishAttempt(item, s, time) : s));
    }
    const last = question && draft.index === item.questions.length - 1;
    return (
        <>
            <div className="attemptContext">
                <Text variant="subheader-1">{position}</Text>
                {draft && (
                    <Text color="secondary">
                        {isQuiz ? item.title : 'Демо · запуск и проверка C++ недоступны'}
                    </Text>
                )}
                {hasTimer && (
                    <div className="quizTimer">
                        {showTimer && (
                            <>
                                <Icon data={Stopwatch} />
                                <Text variant="subheader-2">{countdown(deadline - now)}</Text>
                            </>
                        )}
                        <Button view="flat" onClick={() => setShowTimer(!showTimer)}>
                            <Button.Icon>
                                <Icon data={showTimer ? EyeSlash : Eye} />
                            </Button.Icon>
                            {showTimer ? 'Скрыть таймер' : 'Показать таймер'}
                        </Button>
                    </div>
                )}
            </div>
            {question ? (
                <nav className="reviewTaskTabs questionNumbers" aria-label="Вопросы теста">
                    {item.questions.map((entry, index) => (
                        <Button
                            key={entry.id}
                            view="outlined"
                            selected={index === draft.index}
                            aria-current={index === draft.index ? 'step' : undefined}
                            aria-label={'Вопрос ' + (index + 1)}
                            disabled={
                                index !== draft.index &&
                                !(item.back && draft.answers[entry.id]?.length)
                            }
                            onClick={() => index !== draft.index && edit((d) => ({...d, index}))}
                        >
                            {index + 1}
                        </Button>
                    ))}
                </nav>
            ) : (
                navigation
            )}
            {error && (
                <Text role="alert" color="danger">
                    {error}
                </Text>
            )}
            {question && (
                <Card view="outlined" className="reviewPanel">
                    <div className="studentQuestionHeading">
                        <Text variant="subheader-3">
                            Вопрос {draft.index + 1} из {item.questions.length}
                        </Text>
                        <Label theme="unknown">
                            {multiple ? 'Несколько ответов' : 'Один ответ'}
                        </Label>
                    </div>
                    <div className="reviewPanelBody studentQuestion">
                        <MarkdownContent source={question.prompt} />
                        <Text color="secondary">
                            {multiple ? 'Выберите все правильные ответы' : 'Выберите один ответ'}
                        </Text>
                        {multiple ? (
                            <div className="quizChoices" role="group" aria-label="Ответы">
                                {choices.map((a) => (
                                    <Checkbox
                                        size="l"
                                        key={a.id}
                                        checked={selected.includes(a.id)}
                                        onUpdate={(checked) =>
                                            answer(
                                                checked
                                                    ? [...selected, a.id]
                                                    : selected.filter((id) => id !== a.id),
                                            )
                                        }
                                    >
                                        {a.text}
                                    </Checkbox>
                                ))}
                            </div>
                        ) : (
                            <RadioGroup
                                size="l"
                                aria-label="Ответ"
                                direction="vertical"
                                value={selected[0] ?? ''}
                                options={choices.map((a) => ({value: a.id, content: a.text}))}
                                onUpdate={(value) => answer([value])}
                            />
                        )}
                    </div>
                    <div className="studentQuestionFooter">
                        {item.back && (
                            <Button
                                disabled={!draft.index}
                                onClick={() => edit((d) => ({...d, index: d.index - 1}))}
                            >
                                <Button.Icon>
                                    <Icon data={ArrowLeft} />
                                </Button.Icon>
                                Назад
                            </Button>
                        )}
                        {!last && (
                            <Button
                                disabled={!selected.length}
                                onClick={() =>
                                    edit((d, time) => ({
                                        ...d,
                                        index: d.index + 1,
                                        questionStarted: time,
                                    }))
                                }
                            >
                                Следующий вопрос
                                <Button.Icon>
                                    <Icon data={ArrowRight} />
                                </Button.Icon>
                            </Button>
                        )}
                        <Button view="action" disabled={!last || !selected.length} onClick={submit}>
                            Завершить тест
                        </Button>
                    </div>
                </Card>
            )}
            {!isQuiz && (
                <StudentProgram
                    item={item}
                    draft={draft}
                    history={history}
                    edit={edit}
                    submit={submit}
                />
            )}
            {(!draft || (legacy && isQuiz && latest?.answer === legacy.answer)) && latest && (
                <Text role="status">
                    Последняя попытка — {latest.status}
                    {isQuiz && ' · ' + latest.score + ' из ' + item.questions.length}
                </Text>
            )}
            {!draft && Date.now() >= due && <Text>Срок сдачи истёк.</Text>}
            {!draft && latest && canRetry && Date.now() < due && (
                <div>
                    <Button
                        view="action"
                        onClick={() =>
                            change((s, time) =>
                                s.draft || (isQuiz && s.history.length >= Number(item.attempts))
                                    ? s
                                    : {...s, draft: beginAttempt(item, time)},
                            )
                        }
                    >
                        Начать новую попытку
                    </Button>
                </div>
            )}
        </>
    );
}
