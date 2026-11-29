import {OptionWidthSelect} from './OptionWidthSelect';
import {newId} from './newId.js';
import {
    classStarts,
    assessmentEnd,
    assessmentLabel,
    assessmentTitle,
    assessmentTypes,
    scheduledMinutes,
} from './assessment';
import React, {useId, useState} from 'react';
import {Button, Checkbox, Disclosure, Select, TextInput} from '@gravity-ui/uikit';
import {DateField, DatePicker} from '@gravity-ui/date-components';
import {academicYearOf, subjectSelectLabel, currentSemester} from './semester';
import {dateTime} from '@gravity-ui/date-utils';
import {FormRow} from '@gravity-ui/components';
import {readActivityDrafts} from './importData';
import {savedActivity} from './activityData';
import {JsonImport} from './JsonImport';
import {WorkspacePage} from './WorkspacePage';
import TeacherActivityPreview from './TeacherActivityPreview';
import {ActivityFields, newActivity} from './AssignmentActivities';

const MarkdownField = React.lazy(() => import('./MarkdownField'));

function scheduleRange(subject) {
    const year = academicYearOf(subject) ?? currentSemester().academicYear;
    const [start, end] = year.split('/');
    return {start: start + '-09-01', end: end + '-08-31'};
}

function openingDate(range) {
    const today = dateTime().format('YYYY-MM-DD');
    return today >= range.start && today <= range.end ? today : range.start;
}

function ScheduleField({timeId, label, value, onUpdate, range, placeholderDate, pairs = false}) {
    const id = useId();
    return (
        <fieldset className={pairs ? 'scheduleField scheduleWithPairs' : 'scheduleField'}>
            <legend>{label}</legend>
            <FormRow direction="column" label="Дата" fieldId={id} required>
                <DatePicker
                    id={id}
                    aria-label="Дата"
                    format="DD.MM.YYYY"
                    size="l"
                    minValue={dateTime({input: range.start})}
                    maxValue={dateTime({input: range.end}).endOf('day')}
                    placeholderValue={dateTime({input: placeholderDate})}
                    value={value.date ? dateTime({input: value.date}) : null}
                    onUpdate={(date) =>
                        onUpdate({...value, date: date?.format('YYYY-MM-DD') ?? ''})
                    }
                />
            </FormRow>
            <FormRow
                direction="column"
                label="Время"
                fieldId={pairs ? timeId + '-pair' : timeId}
                required
            >
                {pairs ? (
                    <OptionWidthSelect
                        id={timeId + '-pair'}
                        aria-label="Время"
                        size="l"
                        value={classStarts.includes(value.time) ? [value.time] : []}
                        placeholder={value.time}
                        options={classStarts.map((time, i) => ({
                            value: time,
                            content: `${i + 1} пара · ${time}`,
                        }))}
                        onUpdate={([time]) => onUpdate({...value, time})}
                    />
                ) : (
                    <DateField
                        id={timeId}
                        aria-label="Время"
                        size="l"
                        format="HH:mm"
                        value={
                            value.time
                                ? dateTime({input: `2000-01-01T${value.time}:00Z`, timeZone: 'UTC'})
                                : null
                        }
                        timeZone="UTC"
                        onUpdate={(time) => onUpdate({...value, time: time?.format('HH:mm') ?? ''})}
                    />
                )}
            </FormRow>
        </fieldset>
    );
}

export function contentError(items) {
    for (const [index, item] of items.entries()) {
        const prefix = `Задание ${index + 1}. `;
        if (!item.title.trim()) return prefix + 'Укажите название.';
        if (item.kind === 'quiz') {
            for (const [j, q] of item.questions.entries()) {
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
            if (!item.prompt.trim()) return prefix + 'Заполните условие задачи.';
            if (item.mode === 'unit' && item.cases.some((c) => !c.code.trim()))
                return prefix + 'Заполните код каждого unit-теста.';
        }
    }
    return '';
}

function localSchedule(instant) {
    const local = dateTime({input: instant});
    return {date: local.format('YYYY-MM-DD'), time: local.format('HH:mm')};
}

export function AssignmentForm({
    assessments,
    renderActivityWorks,
    copying,
    initialWork,
    subject,
    subjects,
    initialSubjectId,
    bankTasks,
    bankQuizzes,
    onImport,
    onClose,
    onSave,
}) {
    const started = !copying && Boolean(initialWork?.plannedStart);
    const [assessmentType, setAssessmentType] = useState(initialWork?.assessmentType ?? 'credit');
    const [retake, setRetake] = useState(Boolean(initialWork?.retake));
    const [duration, setDuration] = useState(() =>
        initialWork ? scheduledMinutes(initialWork) : '90',
    );
    const [importedId, setImportedId] = useState(null);
    const [subjectId, setSubjectId] = useState(subject?.id || initialSubjectId || subjects[0]?.id);
    const chosenSubject = subjects.find((s) => s.id === subjectId);
    const range = scheduleRange(chosenSubject);
    const [title, setTitle] = useState(
        copying ? initialWork.title + ' (копия)' : (initialWork?.title ?? ''),
    );
    const [description, setDescription] = useState(initialWork?.description ?? '');
    const [importRevision, setImportRevision] = useState(0);
    const [opens, setOpens] = useState(() =>
        initialWork
            ? localSchedule(initialWork.plannedStart ?? initialWork.opensAt)
            : {date: openingDate(range), time: assessments ? classStarts[0] : '00:01'},
    );
    const [due, setDue] = useState(() =>
        initialWork ? localSchedule(initialWork.dueAt) : {date: '', time: '23:59'},
    );
    const [sequential, setSequential] = useState(
        initialWork ? Boolean(initialWork.sequential) : true,
    );
    const [review, setReview] = useState(initialWork ? Boolean(initialWork.review) : true);
    const [items, setItems] = useState(initialWork?.activities ?? []);
    const [saveError, setSaveError] = useState('');
    const [submitted, setSubmitted] = useState(false);
    const opensAt = new Date(`${opens.date}T${opens.time}`);
    const dueAt = assessments
        ? assessmentEnd(opensAt, duration)
        : new Date(`${due.date}T${due.time}`);
    function importDraft(data) {
        const draft = onImport(data, subjectId);
        setImportedId(draft.id);
        if (draft.assessmentType) setAssessmentType(draft.assessmentType);
        setRetake(Boolean(draft.retake));
        setDuration(scheduledMinutes(draft));
        setSubjectId(draft.subject);
        setTitle(draft.title);
        setDescription(draft.description);
        setImportRevision((revision) => revision + 1);
        setOpens(localSchedule(draft.opensAt));
        setDue(localSchedule(draft.dueAt));
        setSequential(draft.sequential);
        setReview(draft.review);
        setItems(draft.activities);
        setSaveError('');
        setSubmitted(false);
    }
    function changeSubject(id) {
        const nextRange = scheduleRange(subjects.find((s) => s.id === id));
        const inRange = (date) => date >= nextRange.start && date <= nextRange.end;
        if (!inRange(opens.date)) setOpens({...opens, date: openingDate(nextRange)});
        if (!inRange(due.date)) setDue({...due, date: ''});
        setSubjectId(id);
    }
    const invalidDate = [opens.date, due.date].some(
        (date) => !date || date < range.start || date > range.end,
    );
    const invalidAssessment = !/^[1-9]\d*$/.test(duration)
        ? 'Введите длительность в целых минутах.'
        : !chosenSubject ||
            !Number.isFinite(dueAt.getTime()) ||
            opens.date < range.start ||
            localSchedule(dueAt).date > range.end
          ? 'Начало и окончание должны входить в учебный год предмета.'
          : '';
    const error = assessments
        ? invalidAssessment || contentError(items)
        : !title.trim()
          ? 'Введите название работы.'
          : invalidDate
            ? 'Выберите обе даты в пределах учебного года предмета.'
            : !(dueAt > opensAt)
              ? 'Срок сдачи должен быть позже открытия доступа.'
              : contentError(items);
    function move(index, offset) {
        const next = [...items];
        [next[index], next[index + offset]] = [next[index + offset], next[index]];
        setItems(next);
    }
    function submit(e) {
        e.preventDefault();
        setSubmitted(true);
        setSaveError('');
        // DateField retains its last complete value while one segment is empty.
        for (const id of started ? [] : assessments ? ['opens-time'] : ['opens-time', 'due-time']) {
            const input = e.currentTarget.elements.namedItem(id);
            if (!input) continue; // Preset times have no editable time segments.
            const text = input.value.replace(/\p{Cf}/gu, '');
            if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) {
                setSaveError('Заполните часы и минуты.');
                input.focus();
                return;
            }
        }
        if (error) return;
        try {
            onSave({
                ...(assessments && {
                    assessmentType,
                    retake,
                    awaitingOpening:
                        copying || !initialWork || Boolean(initialWork.awaitingOpening),
                }),
                id: initialWork?.id ?? importedId ?? newId(),
                subject: subjectId,
                title: assessments
                    ? assessmentTitle(assessmentType, chosenSubject.title, retake)
                    : title.trim(),
                description,
                opensAt: started ? initialWork.opensAt : opensAt.toISOString(),
                dueAt: started ? initialWork.dueAt : dueAt.toISOString(),
                sequential,
                review,
                activities: items.map(savedActivity),
            });
        } catch (failure) {
            setSaveError(
                failure instanceof DOMException
                    ? 'Браузер не смог сохранить работу. Проверьте свободное место и разрешение на хранение данных.'
                    : failure.message,
            );
        }
    }
    const name = assessments
        ? assessmentType === 'exam'
            ? 'экзамена'
            : 'зачёта'
        : 'практической работы';
    let formTitle = assessments
        ? 'Новый ' + assessmentLabel(assessmentType).toLowerCase()
        : 'Новая практическая работа';
    if (initialWork) formTitle = (copying ? 'Копирование ' : 'Редактирование ') + name;
    return (
        <WorkspacePage
            title={formTitle}
            actions={
                <>
                    {submitted && (saveError || error) && (
                        <span role="alert">{saveError || error}</span>
                    )}
                    <Button size="xl" onClick={onClose}>
                        Отмена
                    </Button>
                    <Button
                        size="xl"
                        view="action"
                        type="submit"
                        extraProps={{form: 'assignment-form'}}
                    >
                        {copying ? 'Создать копию' : initialWork ? 'Сохранить' : 'Создать'}
                    </Button>
                </>
            }
        >
            <form id="assignment-form" className="subjectForm" onSubmit={submit}>
                {!initialWork && (
                    <JsonImport
                        schema={assessments ? 'assessment' : 'work'}
                        onImport={importDraft}
                        successMessage="Форма заполнена из файла. Проверьте работу и нажмите «Создать»."
                    />
                )}
                {assessments && (
                    <fieldset>
                        <legend>Вид аттестации</legend>
                        <div className="assignmentControls">
                            <OptionWidthSelect
                                aria-label="Вид аттестации"
                                options={assessmentTypes}
                                value={[assessmentType]}
                                onUpdate={([value]) => setAssessmentType(value)}
                            />
                            <Checkbox checked={retake} onUpdate={setRetake}>
                                Пересдача
                            </Checkbox>
                        </div>
                    </fieldset>
                )}
                <fieldset>
                    <legend>Предмет</legend>
                    {subject ? (
                        <span>{subjectSelectLabel(subject)}</span>
                    ) : (
                        <>
                            <Select
                                width="max"
                                aria-label="Предмет работы"
                                filterable
                                value={[subjectId]}
                                options={subjects.map((s) => ({
                                    value: s.id,
                                    content: subjectSelectLabel(s),
                                }))}
                                onUpdate={([id]) => changeSubject(id)}
                            />
                        </>
                    )}
                </fieldset>
                {!assessments && (
                    <FormRow
                        className="subjectTitleRow"
                        direction="column"
                        label="Название работы"
                        fieldId="assignment-title"
                        required
                    >
                        <TextInput
                            id="assignment-title"
                            size="l"
                            autoFocus
                            controlProps={{required: true}}
                            value={title}
                            onUpdate={setTitle}
                            placeholder="Например, поиск в отсортированном массиве"
                        />
                    </FormRow>
                )}
                <React.Suspense fallback={<p role="status">Загрузка редактора…</p>}>
                    <MarkdownField
                        key={importRevision}
                        label="Темы для подготовки"
                        placeholder="Какие темы стоит повторить перед работой?"
                        value={description}
                        onChange={setDescription}
                    />
                </React.Suspense>
                <div>
                    Учебный год {range.start.slice(0, 4)}/{range.end.slice(0, 4)}
                </div>
                {started ? (
                    <p>
                        Доступ открыт {new Date(initialWork.opensAt).toLocaleString('ru-RU')}. Сдать
                        до {new Date(initialWork.dueAt).toLocaleString('ru-RU')}.
                    </p>
                ) : (
                    <div className="assignmentPair">
                        <ScheduleField
                            timeId="opens-time"
                            pairs={assessments}
                            key={range.start + '-open' + importRevision}
                            range={range}
                            placeholderDate={openingDate(range)}
                            label={assessments ? 'Плановое начало' : 'Открытие доступа'}
                            value={opens}
                            onUpdate={setOpens}
                        />
                        {assessments ? (
                            <FormRow
                                direction="column"
                                label="Длительность, мин"
                                fieldId="assessment-duration"
                                required
                            >
                                <TextInput
                                    id="assessment-duration"
                                    size="l"
                                    type="number"
                                    controlProps={{min: 1, step: 1, required: true}}
                                    value={duration}
                                    onUpdate={setDuration}
                                />
                            </FormRow>
                        ) : (
                            <ScheduleField
                                timeId="due-time"
                                key={range.start + '-due'}
                                range={range}
                                placeholderDate={opens.date || openingDate(range)}
                                label="Сдать до"
                                value={due}
                                onUpdate={setDue}
                            />
                        )}
                    </div>
                )}
                <fieldset className="assignmentBlock">
                    <legend>Прохождение</legend>
                    <Checkbox checked={sequential} onUpdate={setSequential}>
                        Открывать следующее задание после успешной проверки предыдущего
                    </Checkbox>
                    <Checkbox checked={review} onUpdate={setReview}>
                        Для зачёта требуется подтверждение преподавателя
                    </Checkbox>
                </fieldset>
                <h2>Задания</h2>
                {copying ? (
                    <ol>
                        {items.map((item) => (
                            <li key={item.id}>{item.title}</li>
                        ))}
                    </ol>
                ) : (
                    <>
                        <JsonImport
                            schema="activities"
                            importLabel="Добавить задания из JSON"
                            onImport={(data) => {
                                const added = readActivityDrafts(data);
                                setItems((previous) => [...previous, ...added]);
                                return added.length;
                            }}
                        />
                        {items.map((item, index) => (
                            <fieldset className="assignmentBlock" key={item.id}>
                                <legend>
                                    {index + 1}.{' '}
                                    {item.kind === 'quiz' ? 'Тест' : 'Задача на программирование'}
                                </legend>
                                <div className="assignmentControls">
                                    <Button disabled={!index} onClick={() => move(index, -1)}>
                                        Выше
                                    </Button>
                                    <Button
                                        disabled={index === items.length - 1}
                                        onClick={() => move(index, 1)}
                                    >
                                        Ниже
                                    </Button>
                                    <Button
                                        onClick={() =>
                                            setItems(items.filter((i) => i.id !== item.id))
                                        }
                                    >
                                        {item.kind === 'quiz' ? 'Удалить тест' : 'Удалить задание'}
                                    </Button>
                                </div>
                                {!item.taskId && !item.quizId && (
                                    <JsonImport
                                        schema={item.kind}
                                        importLabel={
                                            item.kind === 'quiz'
                                                ? 'Заполнить тест из JSON'
                                                : 'Заполнить задачу из JSON'
                                        }
                                        onImport={(data) => {
                                            const [replacement] = readActivityDrafts(
                                                data,
                                                item.kind,
                                            );
                                            setItems((previous) =>
                                                previous.map((entry) =>
                                                    entry.id === item.id ? replacement : entry,
                                                ),
                                            );
                                            return 1;
                                        }}
                                    />
                                )}
                                {item.taskId || item.quizId ? (
                                    <>
                                        <strong>{item.title}</strong>
                                        <Disclosure
                                            summary={
                                                item.kind === 'quiz'
                                                    ? 'Обзор теста'
                                                    : 'Обзор задачи'
                                            }
                                            keepMounted={false}
                                        >
                                            {renderActivityWorks(item)}
                                            <TeacherActivityPreview item={item} />
                                        </Disclosure>
                                    </>
                                ) : (
                                    <ActivityFields
                                        item={item}
                                        update={(patch) =>
                                            setItems((previous) =>
                                                previous.map((i) =>
                                                    i.id === item.id ? {...i, ...patch} : i,
                                                ),
                                            )
                                        }
                                    />
                                )}
                            </fieldset>
                        ))}
                        <div className="assignmentPair">
                            <Select
                                width="max"
                                aria-label="Прикрепить задачу из банка"
                                placeholder="Прикрепить задачу из банка"
                                filterable
                                value={[]}
                                options={bankTasks.map((task) => ({
                                    value: task.id,
                                    content: task.title,
                                    disabled: items.some((item) => item.taskId === task.id),
                                }))}
                                onUpdate={([id]) => {
                                    const task = bankTasks.find((entry) => entry.id === id);
                                    if (task)
                                        setItems([...items, {...task, taskId: id, id: newId()}]);
                                }}
                            />
                            <Select
                                width="max"
                                aria-label="Прикрепить тест из банка"
                                placeholder="Прикрепить тест из банка"
                                filterable
                                value={[]}
                                options={bankQuizzes
                                    .filter((quiz) => quiz.kind === 'quiz')
                                    .map((quiz) => ({
                                        value: quiz.id,
                                        content: quiz.title,
                                        disabled: items.some((item) => item.quizId === quiz.id),
                                    }))}
                                onUpdate={([id]) => {
                                    const quiz = bankQuizzes.find((row) => row.id === id);
                                    if (quiz)
                                        setItems([...items, {...quiz, quizId: id, id: newId()}]);
                                }}
                            />
                        </div>
                        <div className="assignmentControls">
                            {[
                                ['quiz', 'Добавить тест'],
                                ['program', 'Добавить задачу'],
                            ].map(([kind, label]) => (
                                <Button
                                    key={kind}
                                    size="l"
                                    onClick={() => setItems([...items, newActivity(kind)])}
                                >
                                    {label}
                                </Button>
                            ))}
                        </div>
                    </>
                )}
            </form>
        </WorkspacePage>
    );
}
