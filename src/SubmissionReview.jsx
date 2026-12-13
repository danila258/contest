import React, {useId, useState} from 'react';
import {Button, Card, Icon, Label, Select, Text, TextArea} from '@gravity-ui/uikit';
import {
    ChevronDown,
    ChevronUp,
    CircleCheck,
    CircleXmark,
    Comment,
    ListCheck,
    Pencil,
    Terminal,
} from '@gravity-ui/icons';
import {ReviewHeader, ReviewPanel} from './ReviewLayout';
import {ProgramReview} from './ProgramReview';
import MarkdownContent from './MarkdownContent';
import {correctSelection} from './studentAttempt';
import {activityStatus} from './submissionReview';

function dateLabel(time) {
    const date = new Date(time);
    return time != null && Number.isFinite(date.getTime())
        ? date.toLocaleString('ru-RU', {dateStyle: 'short', timeStyle: 'short'})
        : 'Нет данных';
}

function QuizEvidence({item, attempt}) {
    const answers = attempt.draft?.answers;
    const score =
        attempt.score == null || !item.questions
            ? 'Нет данных'
            : attempt.score + ' из ' + item.questions.length;
    return (
        <ReviewPanel title={item.title} badge={<Label theme="unknown">Общий балл: {score}</Label>}>
            {item.questions?.map((q, i) => {
                const selected = answers?.[q.id] ?? [];
                const correct = answers ? correctSelection(q, selected) : null;
                const theme = correct === null ? 'unknown' : correct ? 'success' : 'danger';
                return (
                    <Card key={q.id} view="outlined" theme={theme} className="reviewQuestion">
                        <details open>
                            <summary>
                                <Text variant="subheader-1">Вопрос {i + 1}</Text>
                                <Label theme={theme}>
                                    {correct === null
                                        ? 'Нет данных'
                                        : correct
                                          ? 'Верно · 1 из 1'
                                          : 'Неверно · 0 из 1'}
                                </Label>
                                <Icon data={ChevronDown} />
                            </summary>
                            <MarkdownContent source={q.prompt} />
                            <dl className="reviewAnswers">
                                <dt>Ответ студента</dt>
                                <dd>
                                    {answers
                                        ? q.answers
                                              .filter((a) => selected.includes(a.id))
                                              .map((a) => a.text)
                                              .join('; ') || 'Ответ не выбран'
                                        : 'Нет данных'}
                                </dd>
                                <dt>Правильный ответ</dt>
                                <dd>
                                    <Text color="positive">
                                        {q.answers
                                            .filter((a) => a.correct)
                                            .map((a) => a.text)
                                            .join('; ')}
                                    </Text>
                                </dd>
                            </dl>
                        </details>
                    </Card>
                );
            })}
        </ReviewPanel>
    );
}

function ReviewComment({saved, comment, setComment, onSubmit}) {
    const commentId = useId();
    if (comment === null) {
        return (
            saved && (
                <Card view="outlined" className="reviewNote">
                    <div className="reviewNoteTitle">
                        <Icon data={Comment} />
                        <Text variant="subheader-1">Комментарий преподавателя</Text>
                        <Button
                            view="outlined"
                            title="Редактировать комментарий"
                            aria-label="Редактировать комментарий"
                            onClick={() => setComment(saved)}
                        >
                            <Button.Icon>
                                <Icon data={Pencil} />
                            </Button.Icon>
                        </Button>
                    </div>
                    <p>{saved}</p>
                </Card>
            )
        );
    }
    return (
        <Card view="outlined" className="reviewNote">
            <div className="reviewNoteTitle">
                <label htmlFor={commentId}>Причина доработки</label>
                <Text color="secondary">Студент увидит комментарий</Text>
            </div>
            <TextArea
                id={commentId}
                autoFocus
                value={comment}
                onUpdate={setComment}
                minRows={2}
                placeholder="Что студенту нужно исправить?"
            />
            <div className="reviewNoteActions">
                <Button view="outlined" onClick={() => setComment(null)}>
                    Отмена
                </Button>
                <Button view="action" disabled={!comment.trim()} onClick={onSubmit}>
                    Отправить на доработку
                </Button>
            </div>
        </Card>
    );
}

export function SubmissionReview({work, row, onBack, onDecision}) {
    const [index, setIndex] = useState(
        Math.max(
            0,
            row.activities.findIndex((a) => a.history.length),
        ),
    );
    const [version, setVersion] = useState(null);
    const [comment, setComment] = useState(null);
    const [error, setError] = useState('');
    const activity = row.activities[index];
    const n = version ?? activity?.history.length ?? 0;
    const attempt = activity?.history[n - 1];
    const approved = row.decision?.approved;
    function decide(approved, reason = '') {
        try {
            onDecision({approved, comment: reason.trim()});
            setComment(null);
            setError('');
        } catch {
            setError('Не удалось сохранить результат проверки.');
        }
    }
    const [surname, ...names] = row.name.trim().split(/\s+/);
    const initials = names.map((name) => name[0] + '.').join('');
    const Evidence = activity?.item.kind === 'quiz' ? QuizEvidence : ProgramReview;
    return (
        <>
            <ReviewHeader
                back={{label: 'К результатам', onClick: onBack}}
                title={
                    <span title={row.name}>{[surname, initials].filter(Boolean).join(' ')}</span>
                }
            >
                {n > 0 && (
                    <Select
                        className="reviewVersion"
                        aria-label="Посылка"
                        label="Посылка"
                        value={[String(n)]}
                        options={activity.history
                            .map((h, i) => ({
                                value: String(i + 1),
                                content: `№${i + 1} · ${dateLabel(h.time)} · ${h.status ?? 'Нет данных'}`,
                            }))
                            .reverse()}
                        onUpdate={([v]) => setVersion(Number(v))}
                    />
                )}
                <Button
                    view={approved ? 'outlined-success' : 'action'}
                    selected={approved === true}
                    disabled={!row.attempts}
                    onClick={() => decide(true)}
                >
                    <Button.Icon>
                        <Icon data={CircleCheck} />
                    </Button.Icon>
                    {approved ? 'Зачтено' : 'Зачесть'}
                </Button>
                <div className="reviewReturn" role="group" aria-label="Доработка">
                    <Button
                        view="outlined-danger"
                        pin="round-brick"
                        selected={approved === false}
                        disabled={!row.attempts}
                        onClick={() => decide(false, row.decision?.comment)}
                    >
                        <Button.Icon>
                            <Icon data={CircleXmark} />
                        </Button.Icon>
                        На доработку
                    </Button>
                    <Button
                        view="outlined-danger"
                        pin="clear-round"
                        disabled={!row.attempts}
                        aria-label="Комментарий к доработке"
                        title="Комментарий к доработке"
                        aria-expanded={comment !== null}
                        onClick={() =>
                            setComment(comment === null ? (row.decision?.comment ?? '') : null)
                        }
                    >
                        <Button.Icon>
                            <Icon data={comment === null ? ChevronDown : ChevronUp} />
                        </Button.Icon>
                    </Button>
                </div>
            </ReviewHeader>
            <article className="resultsBody submissionReview">
                {error && (
                    <Text role="alert" color="danger">
                        {error}
                    </Text>
                )}
                <ReviewComment
                    saved={row.decision?.comment}
                    comment={comment}
                    setComment={setComment}
                    onSubmit={() => decide(false, comment)}
                />
                <nav className="reviewTaskTabs" aria-label="Задания работы">
                    {row.activities.map((entry, i) => {
                        const {item, history} = entry;
                        const status = activityStatus(work, row, entry);
                        const description =
                            (status === '—' ? 'Нет решений' : status) +
                            ' · Отправок: ' +
                            history.length;
                        return (
                            <Button
                                key={item.id}
                                view="outlined"
                                selected={index === i}
                                title={item.title + ' · ' + description}
                                aria-description={description}
                                onClick={() => {
                                    setIndex(i);
                                    setVersion(null);
                                }}
                            >
                                <Button.Icon>
                                    <Icon
                                        className={
                                            status === 'Зачтено' ? 'reviewCredited' : undefined
                                        }
                                        data={item.kind === 'quiz' ? ListCheck : Terminal}
                                    />
                                </Button.Icon>
                                {item.title}
                            </Button>
                        );
                    })}
                </nav>
                {attempt ? (
                    <Evidence
                        key={activity.item.id + ':' + n}
                        item={activity.item}
                        attempt={attempt}
                    />
                ) : (
                    <Card view="outlined" className="reviewEmpty">
                        <Icon
                            data={activity?.item.kind === 'quiz' ? ListCheck : Terminal}
                            size={24}
                        />
                        Посылок пока нет
                    </Card>
                )}
            </article>
        </>
    );
}
