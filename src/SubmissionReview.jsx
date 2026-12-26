import React, {useId, useRef, useState} from 'react';
import {Button, Card, Dialog, Icon, Label, Select, Text, TextArea} from '@gravity-ui/uikit';
import {ChevronDown, CircleCheck, Comment, ListCheck, Pencil, Terminal} from '@gravity-ui/icons';
import {ActivityTab, ReviewHeader, ReviewPanel} from './ReviewLayout';
import {ProgramStatement, SourceViewer} from './ProgramReview';
import {ReviewTools} from './ReviewTools';
import {JudgeResult} from './JudgeResult';
import MarkdownContent from './MarkdownContent';

import {activityStatus, invalidReviewText} from './submissionReview';

function dateLabel(time) {
    const date = new Date(time);
    return time != null && Number.isFinite(date.getTime())
        ? date.toLocaleString('ru-RU', {
              timeZone: 'Europe/Moscow',
              dateStyle: 'short',
              timeStyle: 'short',
          })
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
                const correct = attempt.marks[i];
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

function ReviewField({label, value, onUpdate, input, privateNote = false}) {
    const id = useId();
    const invalid = invalidReviewText(value);
    return (
        <div className="reviewField">
            <div className="reviewFieldHeading">
                <label htmlFor={id}>
                    <Text variant="subheader-2">{label}</Text>
                </label>
                {privateNote && <Text color="secondary">Необязательно</Text>}
            </div>
            <TextArea
                id={id}
                controlRef={input}
                controlProps={privateNote ? {'aria-describedby': id + '-hint'} : undefined}
                autoFocus={!privateNote}
                size="l"
                value={value}
                onUpdate={onUpdate}
                minRows={privateNote ? 3 : 4}
                maxRows={10}
                placeholder={
                    privateNote
                        ? 'На что обратить внимание при повторной проверке?'
                        : 'Что студенту нужно исправить?'
                }
                validationState={invalid ? 'invalid' : undefined}
                errorMessage={invalid ? 'Введите текст или очистите поле.' : undefined}
            />
            {privateNote && (
                <Text id={id + '-hint'} color="secondary">
                    Студент не увидит эту заметку.
                </Text>
            )}
        </div>
    );
}

function ReturnDialog({
    commentOnly,
    context,
    initialComment,
    initialNote,
    onClose,
    onSubmit,
    error,
}) {
    const [comment, setComment] = useState(initialComment);
    const [teacherNote, setTeacherNote] = useState(initialNote);
    const commentInput = useRef(null);
    const noteInput = useRef(null);
    const title = commentOnly ? 'Оставить комментарий' : 'Вернуть на доработку';
    function submit() {
        if (invalidReviewText(comment)) return commentInput.current?.focus();
        if (invalidReviewText(teacherNote)) return noteInput.current?.focus();
        onSubmit({
            commentOnly,
            approved: false,
            comment: comment.trim(),
            teacherNote: teacherNote.trim(),
        });
    }
    return (
        <Dialog
            open
            onClose={onClose}
            aria-label={title}
            maxWidth="s"
            fullWidth
            hasCloseButton={false}
        >
            <Dialog.Header caption={title} />
            <Dialog.Body>
                <div className="reviewFeedback">
                    <Text color="secondary">{context}</Text>
                    <ReviewField
                        label="Комментарий студенту"
                        input={commentInput}
                        value={comment}
                        onUpdate={setComment}
                    />
                    <ReviewField
                        privateNote
                        label="Заметка преподавателя"
                        input={noteInput}
                        value={teacherNote}
                        onUpdate={setTeacherNote}
                    />
                    {error && (
                        <Text role="alert" color="danger">
                            {error}
                        </Text>
                    )}
                </div>
            </Dialog.Body>
            <Dialog.Footer
                textButtonCancel="Отмена"
                propsButtonCancel={{view: 'normal'}}
                textButtonApply={commentOnly ? 'Сохранить' : 'На доработку'}
                onClickButtonCancel={onClose}
                onClickButtonApply={submit}
            />
        </Dialog>
    );
}

export function SubmissionReview({work, row, onBack, onDecision, events, reload}) {
    const [index, setIndex] = useState(
        Math.max(
            0,
            row.activities.findIndex((a) => a.history.length),
        ),
    );
    const [version, setVersion] = useState(null);
    const [returning, setReturning] = useState(false);
    const [error, setError] = useState('');
    function toggleDialog(open) {
        setError('');
        setReturning(open ? {generation: row.generation, commentOnly: open === 'comment'} : false);
    }
    const comment = row.decision?.comment ?? '';
    const teacherNote = row.teacherNote ?? '';
    const activity = row.activities[index];
    const n = version ?? activity?.history.length ?? 0;
    const attempt = activity?.history[n - 1];
    const approved = row.decision?.approved;
    async function decide(decision) {
        try {
            await onDecision({...decision, generation: returning?.generation});
            toggleDialog(false);
        } catch (e) {
            setError(e.message);
        }
    }
    const [surname, ...names] = row.name.trim().split(/\s+/);
    const initials = names.map((name) => name[0] + '.').join('');
    const student = [surname, initials].filter(Boolean).join(' ');

    return (
        <>
            <ReviewHeader
                back={{label: 'К результатам', onClick: onBack}}
                title={<span title={row.name}>{student}</span>}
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
                    className="reviewReturn"
                    view="normal"
                    selected={approved === false}
                    disabled={!row.start || row.state === 'checking'}
                    aria-haspopup="dialog"
                    onClick={() => toggleDialog(true)}
                >
                    <Button.Icon>
                        <Icon data={Comment} />
                    </Button.Icon>
                    На доработку
                </Button>
                <Button
                    view={approved ? 'outlined-success' : 'action'}
                    selected={approved === true}
                    disabled={
                        !row.start ||
                        row.state === 'checking' ||
                        !row.activities.every((a) => a.passed)
                    }
                    onClick={() => decide({approved: true, comment: '', teacherNote})}
                >
                    <Button.Icon>
                        <Icon data={CircleCheck} />
                    </Button.Icon>
                    {approved ? 'Зачтено' : 'Зачесть'}
                </Button>
            </ReviewHeader>
            <article className="resultsBody submissionReview">
                <ReviewTools
                    row={row}
                    index={index}
                    events={events}
                    reload={reload}
                    onComment={() => toggleDialog('comment')}
                />
                {row.reviews?.length > 1 && (
                    <details>
                        <summary>
                            <Text variant="subheader-1">История проверки</Text>
                            <Icon data={ChevronDown} />
                        </summary>
                        {row.reviews.map((r, i) => (
                            <p key={i}>
                                {dateLabel(r.created)} ·{' '}
                                {
                                    {
                                        approve: 'Зачтено',
                                        revise: 'На доработку',
                                        comment: 'Комментарий',
                                    }[r.decision]
                                }{' '}
                                · {r.comment} {r.note && ' · Личная заметка: ' + r.note}
                            </p>
                        ))}
                    </details>
                )}
                {error && !returning && (
                    <Text role="alert" color="danger">
                        {error}
                    </Text>
                )}
                {returning && (
                    <ReturnDialog
                        commentOnly={returning.commentOnly}
                        context={[student, work.title, n > 0 && 'Попытка №' + n]
                            .filter(Boolean)
                            .join(' · ')}
                        initialComment={comment}
                        initialNote={teacherNote}
                        onClose={() => toggleDialog(false)}
                        onSubmit={decide}
                        error={error}
                    />
                )}
                {(comment || teacherNote) && (
                    <Card view="outlined" className="reviewNote">
                        <div className="reviewNoteTitle">
                            <Icon data={Comment} />
                            <Text variant="subheader-1">
                                {comment ? 'Комментарий студенту' : 'Заметка преподавателя'}
                            </Text>
                            {approved === false && (
                                <Button
                                    view="outlined"
                                    aria-label="Редактировать комментарий и заметку"
                                    onClick={() => toggleDialog(true)}
                                >
                                    <Button.Icon>
                                        <Icon data={Pencil} />
                                    </Button.Icon>
                                </Button>
                            )}
                        </div>
                        {comment && <p>{comment}</p>}
                        {teacherNote && comment && (
                            <Text variant="subheader-1">Заметка преподавателя</Text>
                        )}
                        {teacherNote && <p>{teacherNote}</p>}
                    </Card>
                )}
                <nav className="reviewTaskTabs" aria-label="Задания работы">
                    {row.activities.map((entry, i) => {
                        const {item, history} = entry;
                        const status = activityStatus(work, row, entry);
                        const description =
                            (status === '—' ? 'Нет решений' : status) +
                            ' · Отправок: ' +
                            history.length;
                        return (
                            <ActivityTab
                                key={item.id}
                                item={item}
                                selected={index === i}
                                credited={status === 'Зачтено'}
                                description={description}
                                onClick={() => {
                                    setIndex(i);
                                    setVersion(null);
                                }}
                            />
                        );
                    })}
                </nav>
                {attempt ? (
                    <JudgeResult key={attempt.id} id={attempt.id}>
                        {(result) => {
                            if (activity.item.kind === 'program')
                                return (
                                    <>
                                        <ProgramStatement item={activity.item} />
                                        <SourceViewer sources={result.payload.files} />
                                    </>
                                );
                            const {answers, ordering, marks} = result.payload;
                            const mapped = Object.fromEntries(
                                Object.entries(answers).map(([q, values]) => [
                                    q,
                                    values.map((v) => String(ordering[q][v])),
                                ]),
                            );
                            return (
                                <QuizEvidence
                                    item={activity.item}
                                    attempt={{...attempt, marks, draft: {answers: mapped}}}
                                />
                            );
                        }}
                    </JudgeResult>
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
