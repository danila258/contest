import React, {lazy, Suspense, useId, useState} from 'react';
import {Button, Card, Icon, Label, Select, Text, TextArea, Dialog} from '@gravity-ui/uikit';
import {ReviewHeader, ReviewMetric as Fact} from './ReviewLayout';
import {ArrowsExpand, Code, ListUl} from '@gravity-ui/icons';
import MarkdownContent from './MarkdownContent';
import {correctSelection} from './studentAttempt';
import {StatusLabel} from './StatusLabel';

const CodeEditor = lazy(() => import('./CodeEditor'));
const unknown = 'Нет данных';
const timestamp = (value) => (value == null ? NaN : new Date(value).getTime());
const dateLabel = (time) =>
    Number.isFinite(time) ? new Date(time).toLocaleString('ru-RU') : unknown;
function ProgramEvidence({item, attempt}) {
    const codeId = useId();
    const [expanded, setExpanded] = useState(false);
    const sources = attempt.draft?.sources ?? {};
    const files = Object.keys(sources);
    const [openFile, setOpenFile] = useState(
        files.includes('main.cpp') ? 'main.cpp' : (files[0] ?? null),
    );
    const viewer = openFile && (
        <Suspense fallback={<p role="status">Загрузка кода…</p>}>
            <CodeEditor
                key={openFile}
                initialValue={sources[openFile]}
                filename={openFile}
                readOnly
            />
        </Suspense>
    );
    const [stage, setStage] = useState(0);
    const cases = item.cases ?? [];
    const {results, compiled, builds, commands} = attempt;
    const passed = cases.filter(
        (c) => results?.[c.id] != null && results[c.id] === c.output,
    ).length;
    return (
        <section className="reviewSections">
            <Card view="outlined" className="reviewSource">
                {files.length ? (
                    <>
                        <div
                            className="reviewControls reviewFiles"
                            role="group"
                            aria-label="Исходные файлы"
                        >
                            {files.map((name) => (
                                <Button
                                    key={name}
                                    view="flat"
                                    selected={name === openFile}
                                    aria-controls={codeId}
                                    onClick={() =>
                                        setOpenFile((current) => (current === name ? null : name))
                                    }
                                >
                                    {name}
                                </Button>
                            ))}
                            <Button
                                className="resultsEdit"
                                view="flat"
                                disabled={!openFile}
                                aria-label="Развернуть код"
                                title="Развернуть код"
                                onClick={() => setExpanded(true)}
                            >
                                <Button.Icon>
                                    <Icon data={ArrowsExpand} />
                                </Button.Icon>
                            </Button>
                        </div>
                        <div id={codeId}>{!expanded && viewer}</div>
                        <Dialog
                            open={expanded}
                            onClose={() => setExpanded(false)}
                            hasCloseButton
                            aria-label="Исходный код"
                        >
                            <Dialog.Header caption={openFile} />
                            <Dialog.Body>
                                <div className="reviewExpandedCode">{expanded && viewer}</div>
                            </Dialog.Body>
                        </Dialog>
                    </>
                ) : (
                    <p>{unknown}</p>
                )}
            </Card>
            <details className="reviewPanel" open>
                <summary>Цепочка проверки</summary>
                <div className="reviewStages">
                    {[
                        [
                            'Компиляция',
                            compiled == null ? unknown : compiled ? 'Успешно' : 'Ошибка',
                        ],
                        ['Статический анализ', compiled === false ? 'Пропущен' : unknown],
                        ['Динамический анализ', compiled === false ? 'Пропущен' : unknown],
                        [
                            'Тесты',
                            compiled === false
                                ? 'Пропущены'
                                : results && cases.length
                                  ? passed + ' из ' + cases.length
                                  : unknown,
                        ],
                    ].map(([label, status], i) => (
                        <Button
                            key={label}
                            size="xl"
                            view="outlined"
                            selected={stage === i}
                            onClick={() => setStage(i)}
                        >
                            <span className="reviewStageContent">
                                <Text variant="subheader-1">
                                    {i + 1}. {label}
                                </Text>
                                <Text
                                    color={
                                        status === 'Ошибка'
                                            ? 'danger'
                                            : status === 'Успешно'
                                              ? 'positive'
                                              : 'secondary'
                                    }
                                >
                                    {status}
                                </Text>
                            </span>
                        </Button>
                    ))}
                </div>
                {stage === 0 && (
                    <div className="reviewCompile">
                        <Fact
                            name="Успешные сборки за попытку"
                            value={
                                builds
                                    ? `${builds.filter(Boolean).length} из ${builds.length}`
                                    : unknown
                            }
                        />
                        {commands
                            ?.filter((c) => /^(g\+\+|clang\+\+|cmake|make)(\s|$)/.test(c.command))
                            .map((c, i) => (
                                <pre key={i}>{'$ ' + c.command + '\n' + c.result}</pre>
                            ))}
                    </div>
                )}
                {(stage === 1 || stage === 2) && (
                    <p className="reviewNote">
                        {compiled === false
                            ? 'Проверка пропущена из-за ошибки компиляции.'
                            : 'Отчёт анализа для этой посылки не сохранён.'}
                    </p>
                )}
                {stage === 3 && (
                    <>
                        <div className="reviewMetrics">
                            <Fact
                                name="Пройдено тест-кейсов"
                                value={
                                    item.mode === 'none'
                                        ? 'Не настроены'
                                        : compiled === false
                                          ? 'Не запускались'
                                          : results
                                            ? `${passed} из ${cases.length}`
                                            : unknown
                                }
                            />
                        </div>
                        {cases.map((c, i) => {
                            const actual = results?.[c.id];
                            const state =
                                actual == null
                                    ? compiled === false
                                        ? 'Не запускался'
                                        : unknown
                                    : actual === c.output
                                      ? 'Пройден'
                                      : 'Не пройден';
                            return (
                                <details key={c.id} className="reviewCase">
                                    <summary>
                                        Тест-кейс {i + 1} ·{' '}
                                        <Label
                                            theme={
                                                actual == null
                                                    ? 'normal'
                                                    : actual === c.output
                                                      ? 'success'
                                                      : 'danger'
                                            }
                                        >
                                            {state}
                                        </Label>
                                    </summary>
                                    {item.mode === 'unit' ? (
                                        <>
                                            <b>Код проверки</b>
                                            <pre>{c.code}</pre>
                                        </>
                                    ) : (
                                        <>
                                            <b>Входные данные</b>
                                            <pre>{c.input}</pre>
                                            <b>Ожидаемый вывод</b>
                                            <pre>{c.output}</pre>
                                        </>
                                    )}
                                    <b>Фактический результат</b>
                                    <pre>
                                        {actual ?? (compiled === false ? 'Не запускался' : unknown)}
                                    </pre>
                                </details>
                            );
                        })}
                        {!cases.length && (
                            <p>
                                {item.mode === 'none'
                                    ? 'Проверочные тесты не настроены.'
                                    : 'Список тест-кейсов не сохранён.'}
                            </p>
                        )}
                    </>
                )}
            </details>
            <details className="reviewPanel">
                <summary>Журнал терминальных команд</summary>
                {commands?.length ? (
                    <pre aria-label="Журнал терминальных команд">
                        {commands
                            .map(
                                ({command, result}) => `$ ${command}${result ? `\n${result}` : ''}`,
                            )
                            .join('\n')}
                    </pre>
                ) : (
                    <p>{commands ? 'Команд не было' : 'Журнал не записывался для этой посылки.'}</p>
                )}
            </details>
        </section>
    );
}
function QuizEvidence({item, attempt}) {
    const answers = attempt.draft?.answers;
    return (
        <details className="reviewPanel" open>
            <summary>Результат теста</summary>
            <Fact
                name="Общий балл"
                value={
                    attempt.score == null || !item.questions
                        ? unknown
                        : `${attempt.score} из ${item.questions.length}`
                }
            />
            {item.questions?.map((q, i) => {
                const selected = answers?.[q.id] ?? [];
                const correct = answers ? correctSelection(q, selected) : null;
                return (
                    <Card
                        key={q.id}
                        className={`reviewQuestion ${correct === null ? '' : correct ? 'reviewCorrect' : 'reviewIncorrect'}`}
                    >
                        <details open>
                            <summary>
                                Вопрос {i + 1}{' '}
                                <Label
                                    theme={
                                        correct === null ? 'normal' : correct ? 'success' : 'danger'
                                    }
                                >
                                    {correct === null
                                        ? unknown
                                        : correct
                                          ? 'Верно · 1 из 1'
                                          : 'Неверно · 0 из 1'}
                                </Label>
                            </summary>
                            <MarkdownContent source={q.prompt} />
                            <p>
                                Ответ студента:{' '}
                                {answers
                                    ? q.answers
                                          .filter((a) => selected.includes(a.id))
                                          .map((a) => a.text)
                                          .join('; ') || 'Ответ не выбран'
                                    : unknown}
                            </p>
                            <p>
                                Правильный ответ:{' '}
                                {q.answers
                                    .filter((a) => a.correct)
                                    .map((a) => a.text)
                                    .join('; ')}
                            </p>
                        </details>
                    </Card>
                );
            })}
        </details>
    );
}

function ActivityEvidence({activity, n}) {
    const {item, history} = activity;
    const attempt = history[n - 1];
    if (!attempt) return <p>Посылок пока нет</p>;
    return (
        <section>
            {item.kind === 'program' && (
                <details open className="reviewPanel">
                    <summary>{item.title}</summary>
                    <MarkdownContent source={item.prompt || 'Условие не сохранено.'} />
                    {item.mode !== 'unit' && item.cases?.[0] && (
                        <div className="reviewExample">
                            <div>
                                Пример ввода<pre>{item.cases[0].input}</pre>
                            </div>
                            <div>
                                Ожидаемый вывод<pre>{item.cases[0].output}</pre>
                            </div>
                        </div>
                    )}
                </details>
            )}
            {item.kind === 'quiz' ? (
                <QuizEvidence key={n} item={item} attempt={attempt} />
            ) : (
                <ProgramEvidence key={n} item={item} attempt={attempt} />
            )}
        </section>
    );
}

export function SubmissionReview({work, row, onBack, onDecision}) {
    const [index, setIndex] = useState(
        Math.max(
            0,
            row.activities.findIndex((a) => a.history.length),
        ),
    );
    const commentId = useId();
    const [version, setVersion] = useState(null);
    const [comment, setComment] = useState(null);
    const [error, setError] = useState('');
    const activity = row.activities[index];
    const n = version ?? activity?.history.length ?? 0;
    const complete = row.activities.length > 0 && row.activities.every((a) => a.history.length);
    const end = Math.max(...row.activities.flatMap((a) => a.history.map((h) => timestamp(h.time))));
    function decide(approved) {
        try {
            onDecision({approved, comment: approved ? '' : comment.trim()});
            setComment(null);
            setError('');
        } catch {
            setError('Не удалось сохранить результат проверки.');
        }
    }
    return (
        <>
            <ReviewHeader
                back={{label: 'К результатам', onClick: onBack}}
                context={row.name + ' · ' + row.group}
                title={work.title}
            >
                <Button view="action" disabled={!row.attempts} onClick={() => decide(true)}>
                    Зачесть
                </Button>
                <Button
                    view="outlined"
                    disabled={!row.attempts}
                    onClick={() => setComment(row.decision?.comment ?? '')}
                >
                    На доработку
                </Button>
            </ReviewHeader>
            <article className="resultsBody submissionReview">
                <div className="resultsSource">
                    <div className="reviewHeading">
                        <StatusLabel
                            status={
                                row.decision
                                    ? row.decision.approved
                                        ? 'Зачтено'
                                        : 'На доработке'
                                    : row.status
                            }
                        />
                        <Text color="secondary">
                            {work.assessmentType ? 'Сдача работы' : 'Последняя отправка'} ·{' '}
                            {work.assessmentType && !complete
                                ? 'Работа ещё не сдана'
                                : dateLabel(end)}
                        </Text>
                    </div>
                </div>
                {error && (
                    <Text role="alert" color="danger">
                        {error}
                    </Text>
                )}
                {comment !== null ? (
                    <Card view="outlined" className="reviewNote">
                        <label htmlFor={commentId}>Причина доработки</label>
                        <TextArea
                            id={commentId}
                            value={comment}
                            onUpdate={setComment}
                            minRows={2}
                            placeholder="Что студенту нужно исправить?"
                        />
                        <div className="reviewControls">
                            <Button onClick={() => setComment(null)}>Отмена</Button>
                            <Button
                                view="action"
                                disabled={!comment.trim()}
                                onClick={() => decide(false)}
                            >
                                Отправить на доработку
                            </Button>
                        </div>
                    </Card>
                ) : (
                    row.decision?.comment && (
                        <Card view="outlined" className="reviewNote">
                            <Text variant="subheader-1">Комментарий преподавателя</Text>
                            <p>{row.decision.comment}</p>
                        </Card>
                    )
                )}
                <div className="resultsToolbar">
                    <nav className="reviewTaskTabs" aria-label="Задания работы">
                        {row.activities.map(({item, history}, i) => (
                            <Button
                                key={item.id}
                                view={index === i ? 'action' : 'outlined'}
                                selected={index === i}
                                title={
                                    (history.at(-1)?.status ?? 'Не сдавалось') +
                                    ' · Отправок: ' +
                                    history.length
                                }
                                onClick={() => {
                                    setIndex(i);
                                    setVersion(null);
                                }}
                            >
                                <Button.Icon>
                                    <Icon data={item.kind === 'quiz' ? ListUl : Code} />
                                </Button.Icon>
                                {item.title}
                            </Button>
                        ))}
                    </nav>
                    {n > 0 && (
                        <Select
                            className="reviewVersion"
                            aria-label="Посылка"
                            label="Посылка"
                            value={[String(n)]}
                            options={activity.history
                                .map((h, i) => ({
                                    value: String(i + 1),
                                    content: `№${i + 1} · ${dateLabel(timestamp(h.time))} · ${h.status ?? unknown}`,
                                }))
                                .reverse()}
                            onUpdate={([v]) => setVersion(Number(v))}
                        />
                    )}
                </div>
                {activity ? (
                    <ActivityEvidence key={activity.item.id} activity={activity} n={n} />
                ) : (
                    <p>Посылок пока нет</p>
                )}
            </article>
        </>
    );
}
