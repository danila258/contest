import React, {useId, useState} from 'react';
import {Button, Card, Label, Select} from '@gravity-ui/uikit';
import {WorkspacePage} from './WorkspacePage';
import MarkdownContent from './MarkdownContent';
import {correctSelection} from './studentAttempt';
import {StatusLabel} from './StatusLabel';

const unknown = 'Нет данных';
const timestamp = (value) => (value == null ? NaN : new Date(value).getTime());
const dateLabel = (time) =>
    Number.isFinite(time) ? new Date(time).toLocaleString('ru-RU') : unknown;
function Fact({name, value}) {
    return (
        <Card className="reviewMetric">
            <span>{name}</span>
            <strong>{value}</strong>
        </Card>
    );
}
function ProgramEvidence({item, attempt}) {
    const codeId = useId();
    const [openFile, setOpenFile] = useState(null);
    const sources = attempt.draft?.sources ?? {};
    const files = Object.keys(sources);
    const cases = item.cases ?? [];
    const {results, compiled, builds, commands} = attempt;
    const passed = cases.filter(
        (c) => results?.[c.id] != null && results[c.id] === c.output,
    ).length;
    return (
        <section className="reviewSections">
            <details className="reviewPanel" open>
                <summary>Код студента · файлов: {files.length}</summary>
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
                        </div>
                        <pre id={codeId} hidden={openFile === null}>
                            {sources[openFile]}
                        </pre>
                    </>
                ) : (
                    <p>{unknown}</p>
                )}
            </details>
            <details className="reviewPanel">
                <summary>Проверка программы · тест-кейсов: {cases.length}</summary>
                <div className="reviewMetrics">
                    <Fact
                        name="Сданный код"
                        value={
                            compiled == null
                                ? unknown
                                : compiled
                                  ? 'Компилируется'
                                  : 'Ошибка компиляции'
                        }
                    />
                    <Fact
                        name="Успешные сборки за попытку"
                        value={
                            builds
                                ? `${builds.filter(Boolean).length} из ${builds.length}`
                                : unknown
                        }
                    />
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
                            <pre>{actual ?? (compiled === false ? 'Не запускался' : unknown)}</pre>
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
                        <details>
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

function ActivityEvidence({activity}) {
    const [selected, select] = useState(null);
    const {item, history} = activity;
    const n = selected ?? history.length;
    const attempt = history[n - 1];
    if (!attempt) return <p>Посылок пока нет</p>;
    const end = timestamp(attempt.time);
    return (
        <section>
            <h2>{item.title}</h2>
            {history.length > 1 && (
                <div className="reviewControls">
                    <Select
                        label="Версия решения"
                        value={[String(n)]}
                        options={history
                            .map((_, i) => ({
                                value: String(i + 1),
                                content: `№${i + 1}${i === history.length - 1 ? ' · последняя' : ''}`,
                            }))
                            .reverse()}
                        onUpdate={([v]) => select(Number(v))}
                    />
                </div>
            )}
            <div className="reviewMetrics">
                <Fact
                    name="Результат этой версии"
                    value={<StatusLabel status={attempt.status ?? unknown} />}
                />
                <Fact name="Отправлено" value={dateLabel(end)} />
            </div>
            {item.kind === 'quiz' ? (
                <QuizEvidence key={n} item={item} attempt={attempt} />
            ) : (
                <ProgramEvidence key={n} item={item} attempt={attempt} />
            )}
        </section>
    );
}

export function SubmissionReview({work, row, onBack}) {
    const [index, setIndex] = useState(
        Math.max(
            0,
            row.activities.findIndex((a) => a.history.length),
        ),
    );
    const histories = row.activities.flatMap((a) => a.history);
    const end = Math.max(...histories.map((a) => timestamp(a.time)));
    const allSubmitted =
        row.activities.length > 0 && row.activities.every((a) => a.history.length > 0);
    const activity = row.activities[index];
    return (
        <WorkspacePage title={work.title} returnAction={{label: 'К статистике', onClick: onBack}}>
            <article className="submissionReview">
                <header className="reviewHeading">
                    <h2>
                        {row.name} · {row.group}
                    </h2>
                </header>
                <div className="reviewMetrics">
                    {work.assessmentType ? (
                        <Fact
                            name="Время сдачи работы"
                            value={allSubmitted ? dateLabel(end) : 'Работа ещё не сдана'}
                        />
                    ) : (
                        <Fact name="Последняя отправка по работе" value={dateLabel(end)} />
                    )}
                    <Fact
                        name="Статус работы"
                        value={<StatusLabel status={row.status} textOnly />}
                    />
                </div>
                <section className="reviewPanel reviewTasks">
                    <h3>Список заданий</h3>
                    <p>
                        Каждая отправка — сохранённая версия решения одного задания. Для зачёта
                        учитывается последняя версия. Запуск программы не считается отправкой.
                    </p>
                    <ol className="reviewTaskList">
                        {row.activities.map(({item, history}, i) => (
                            <li key={item.id}>
                                <Button
                                    view="flat"
                                    selected={index === i}
                                    onClick={() => setIndex(i)}
                                >
                                    {item.kind === 'quiz' ? 'Тест' : 'Программа'}: {item.title}
                                </Button>
                                <StatusLabel status={history.at(-1)?.status ?? 'Не сдавалось'} />
                                <span>Отправок: {history.length}</span>
                            </li>
                        ))}
                    </ol>
                </section>
                {activity ? (
                    <ActivityEvidence key={activity.item.id} activity={activity} />
                ) : (
                    <p>Посылок пока нет</p>
                )}
            </article>
        </WorkspacePage>
    );
}
