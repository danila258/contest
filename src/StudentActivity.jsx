import React, {useEffect, useState} from 'react';
import {Button, Card, Checkbox, Icon, Label, RadioGroup, Text} from '@gravity-ui/uikit';
import {ArrowLeft, ArrowRight, Eye, EyeSlash, Stopwatch} from '@gravity-ui/icons';
import MarkdownContent from './MarkdownContent';
import {StudentProgram} from './StudentProgram';
import {api} from './api';
import {draftQueue} from './draftQueue';
import {formatWorkDate} from './WorkSummary';
function countdown(milliseconds) {
    const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map((value) => String(value).padStart(2, '0'))
        .join(':');
}

export default function StudentActivity({item, position, navigation, work, index, flush, refresh}) {
    const {start, progress} = work;
    const access = progress.availability[index];
    const latest = progress.latest[index];
    const [retry, reload] = useState(0);
    const [draft, setDraft] = useState(null),
        [error, setError] = useState(''),
        [busy, setBusy] = useState(false);
    const [history, setHistory] = useState([]),
        [run, setRun] = useState(null);
    const [now, setNow] = useState(Date.now),
        [showTimer, setShowTimer] = useState(true);
    const queue = React.useRef(null);
    const isQuiz = item.kind === 'quiz';
    function apply(row) {
        if (row.closed) {
            queue.current = null;
            setDraft(null);
            return;
        }
        const path = '/attempts/' + row.id;
        queue.current = draftQueue(row.revision, (body) => api(path + '/draft', 'PUT', body));
        setDraft({
            ...row,
            index: row.cursor,
            sources: row.files,
            offset: Date.parse(row.serverTime) - Date.now(),
        });
    }
    useEffect(() => {
        flush.current = () => queue.current?.flush();
        function leave(e) {
            if (queue.current?.dirty()) {
                e.preventDefault();
                e.returnValue = true;
            }
        }
        window.addEventListener('beforeunload', leave);
        return () => {
            flush.current = null;
            window.removeEventListener('beforeunload', leave);
        };
    }, []);
    useEffect(() => {
        let stopped = false;
        if (access.active && draft?.id === access.active) return;
        if (access.active) {
            api('/attempts/' + access.active)
                .then((row) => {
                    if (!stopped) {
                        apply(row);
                        if (row.closed) refresh();
                    }
                })
                .catch((e) => setError(e.message));
        } else {
            setDraft(null);
            queue.current = null;
        }
        return () => {
            stopped = true;
        };
    }, [access.active, retry]);
    useEffect(() => {
        if (isQuiz) return;
        let stopped = false;
        api('/submissions?sid=' + start)
            .then((rows) => {
                if (stopped) return;
                const own = rows.filter((r) => r.pos === index);
                setHistory(own.filter((r) => r.mode === 'grade').reverse());
                setRun(own.find((r) => r.mode === 'run')?.id);
            })
            .catch((e) => setError(e.message));
        return () => {
            stopped = true;
        };
    }, [progress]);
    const deadline = draft ? Date.parse(draft.question_end ?? draft.deadline) - draft.offset : null;
    const expired = draft && now >= deadline;
    useEffect(() => {
        if (!draft) return;
        const path = '/attempts/' + draft.id;
        let stopped = false,
            loading = false;
        async function tick() {
            setNow(Date.now());
            if (Date.now() < deadline || loading) return;
            loading = true;
            try {
                const row = await api(path);
                if (!stopped) {
                    apply(row);
                    refresh();
                }
            } catch (e) {
                if (!stopped) setError(e.message);
            } finally {
                loading = false;
            }
        }
        const timer = setInterval(tick, 1000);
        const event = (kind) => () =>
            api('/events?attempt=' + draft.id + '&kind=' + kind, 'POST', undefined, {
                keepalive: true,
            }).catch((e) => setError(e.message));
        const tab = event('tab'),
            blur = event('window'),
            paste = event('paste');
        document.addEventListener('visibilitychange', tab);
        window.addEventListener('blur', blur);
        document.addEventListener('paste', paste, true);
        return () => {
            stopped = true;
            clearInterval(timer);
            document.removeEventListener('visibilitychange', tab);
            window.removeEventListener('blur', blur);
            document.removeEventListener('paste', paste, true);
        };
    }, [draft?.id, deadline]);
    async function perform(action) {
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            await queue.current?.flush();
            await action();
        } catch (e) {
            setError(e.message);
        } finally {
            setBusy(false);
        }
    }
    function begin() {
        perform(async () => {
            const attempt = await api('/attempts/' + start + '/activities/' + index, 'POST');
            await refresh();
            apply(attempt);
        });
    }
    function edit(transform) {
        if (expired || !draft || (isQuiz && busy)) return;
        const next = transform(draft);
        setDraft(next);
        const body = isQuiz
            ? {question: draft.cursor, selected: next.selected.map(Number)}
            : {files: next.sources};
        queue.current
            .update(body)
            .then(() => setError(''))
            .catch((e) => setError('Черновик не сохранён. ' + e.message));
    }
    const move = (i) =>
        perform(async () => apply(await api('/attempts/' + draft.id + '/questions/' + i, 'POST')));
    const submit = () =>
        perform(async () => {
            await api(
                '/submissions?attempt=' + draft.id + '&revision=' + queue.current.revision(),
                'POST',
            );
            if (isQuiz) {
                setDraft(null);
                queue.current = null;
            }
            await refresh();
        });
    const execute = (stdin) =>
        perform(async () =>
            setRun(
                (
                    await api(
                        '/runs?attempt=' + draft.id + '&revision=' + queue.current.revision(),
                        'POST',
                        {stdin},
                    )
                ).id,
            ),
        );
    const question = isQuiz && draft;
    const choices = draft?.answers?.map((text, i) => ({id: String(i), text})) ?? [];
    const selected = draft?.selected?.map(String) ?? [];
    const multiple = draft?.multiple;
    const answer = (values) => edit((d) => ({...d, selected: values}));
    const last = draft && isQuiz && draft.index === item.questions.length - 1;
    const hasTimer = Boolean(
        draft &&
        (draft.question_end ||
            item.minutes ||
            access.extensions.length ||
            Date.parse(draft.deadline) !== Date.parse(work.dueAt)),
    );
    return (
        <>
            <div className="attemptContext">
                <Text variant="subheader-1">{position}</Text>
                {draft && <Text color="secondary">{item.title}</Text>}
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
                            disabled={index !== draft.index && !item.back}
                            onClick={() => index !== draft.index && move(index)}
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
            {error && access.active && !draft && (
                <Button onClick={() => reload(retry + 1)}>Загрузить попытку</Button>
            )}
            {error && draft && (
                <Button onClick={() => perform(async () => {})}>Повторить сохранение</Button>
            )}
            {question && !expired && (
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
                            <Button disabled={!draft.index} onClick={() => move(draft.index - 1)}>
                                <Button.Icon>
                                    <Icon data={ArrowLeft} />
                                </Button.Icon>
                                Назад
                            </Button>
                        )}
                        {!last && (
                            <Button
                                disabled={!selected.length}
                                onClick={() => move(draft.index + 1)}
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
            {!isQuiz && (draft || history.length > 0) && (
                <StudentProgram
                    key={draft?.id ?? 'history'}
                    item={{...item, prompt: draft?.prompt}}
                    draft={expired ? null : draft}
                    history={history}
                    edit={edit}
                    submit={submit}
                    run={run}
                    execute={execute}
                    busy={busy || access.checking || history.some((h) => h.passed == null)}
                />
            )}
            {!draft && latest && (
                <Text role="status">
                    Последняя попытка — {latest.passed ? 'Зачтено' : 'Не зачтено'}
                    {isQuiz && ' · ' + latest.score + ' из ' + item.questionCount}
                </Text>
            )}
            {!draft && !access.active && (
                <div>
                    <p>
                        {isQuiz ? 'Осталось попыток' : 'Доступно окон решения'} · {access.remaining}
                    </p>
                    {access.extensions.length > 0 && (
                        <p>Индивидуальный срок — {formatWorkDate(access.extensions[0])}</p>
                    )}
                    {access.canBegin && (
                        <Button view="action" disabled={busy} onClick={begin}>
                            {latest
                                ? 'Начать новую попытку'
                                : isQuiz
                                  ? 'Начать тест'
                                  : 'Начать решение'}
                        </Button>
                    )}
                </div>
            )}
        </>
    );
}
