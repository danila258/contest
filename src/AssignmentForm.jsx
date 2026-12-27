import {SearchableSelect} from './SearchInput';
import {CreateButton} from './CreateButton';
import {contentError, integerError} from './formValidation';
import {ValidatedTextInput} from './ValidatedTextInput';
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
import React, {useState} from 'react';
import {Button, Checkbox, Disclosure, Link, Select} from '@gravity-ui/uikit';
import {DateField, DatePicker} from '@gravity-ui/date-components';
import {
    academicYearOf,
    subjectSelectLabel,
    currentSemester,
    defaultPracticeDeadline,
} from './semester';
import {dateTime} from '@gravity-ui/date-utils';
import {FormRow} from '@gravity-ui/components';
import {filterBankMaterials, savedActivity} from './activityData';
import {YamlImport} from './YamlImport';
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
    const today = dateTime({timeZone: 'Europe/Moscow'}).format('YYYY-MM-DD');
    return today >= range.start && today <= range.end ? today : range.start;
}

function ScheduleField({
    timeId,
    label,
    value,
    onUpdate,
    range,
    placeholderDate,
    pairs = false,
    children,
}) {
    const id = timeId + '-date';
    return (
        <fieldset className={pairs ? 'scheduleField scheduleWithPairs' : 'scheduleField'}>
            <legend>{label}</legend>
            <FormRow direction="column" label="Дата" fieldId={id} required>
                <DatePicker
                    className="scheduleInput"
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
                    <Select
                        width="max"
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
                        className="scheduleInput"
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
            {children}
        </fieldset>
    );
}

const controlTypes = [
    {value: '', content: 'Все типы контроля'},
    ...assessmentTypes,
    {value: 'practice', content: 'Практическая работа'},
];

function BankPicker({bankTasks, bankQuizzes, linkedWorks, items, onAdd}) {
    const [type, setType] = useState('');
    const sources = React.useMemo(
        () => [
            {
                kind: 'program',
                key: 'taskId',
                noun: 'задачу',
                options: filterBankMaterials(bankTasks, type, linkedWorks),
            },
            {
                kind: 'quiz',
                key: 'quizId',
                noun: 'тест',
                options: filterBankMaterials(bankQuizzes, type, linkedWorks),
            },
        ],
        [bankTasks, bankQuizzes, type, linkedWorks],
    );
    return (
        <fieldset className="assignmentBlock">
            <legend>Добавление заданий</legend>
            <FormRow direction="column" label="Тип контроля" fieldId="bank-control-type">
                <OptionWidthSelect
                    id="bank-control-type"
                    aria-label="Тип контроля"
                    size="l"
                    options={controlTypes}
                    value={[type]}
                    onUpdate={([value]) => setType(value)}
                />
                <FormRow.FieldDescription>
                    Выберите, в каких работах искать задачи и тесты.
                </FormRow.FieldDescription>
            </FormRow>
            <div className="assignmentPair">
                {sources.map(({kind, key, noun, options}) => {
                    const label = `Прикрепить ${noun} из банка`;
                    return (
                        <div className="bankPickerColumn" key={kind}>
                            <SearchableSelect
                                width="max"
                                size="l"
                                aria-label={label}
                                placeholder={label}
                                value={[]}
                                options={options.map((entry) => ({
                                    value: entry.id,
                                    content: entry.title,
                                    disabled: items.some((item) => item[key] === entry.id),
                                }))}
                                onUpdate={([id]) => {
                                    const entry = options.find((row) => row.id === id);
                                    if (entry) onAdd({...entry, [key]: id, id: newId()});
                                }}
                            />
                            <CreateButton size="l" onClick={() => onAdd(newActivity(kind))}>
                                Добавить {noun}
                            </CreateButton>
                        </div>
                    );
                })}
            </div>
        </fieldset>
    );
}

function localSchedule(instant) {
    const local = dateTime({input: instant, timeZone: 'Europe/Moscow'});
    return {date: local.format('YYYY-MM-DD'), time: local.format('HH:mm')};
}

export function AssignmentForm({
    lockError,
    assessments,
    linkedWorks,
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
        initialWork
            ? localSchedule(initialWork.dueAt)
            : {date: assessments ? '' : defaultPracticeDeadline(range), time: '23:59'},
    );
    const [sequential, setSequential] = useState(
        initialWork ? Boolean(initialWork.sequential) : true,
    );
    const [review, setReview] = useState(initialWork ? Boolean(initialWork.review) : true);
    const [items, setItems] = useState(initialWork?.activities ?? []);
    const [saveError, setSaveError] = useState('');
    const [segmentError, setSegmentError] = useState('');
    const [submitted, setSubmitted] = useState(false);
    const opensAt = new Date(`${opens.date}T${opens.time}+03:00`);
    const dueAt = assessments
        ? assessmentEnd(opensAt, duration)
        : new Date(`${due.date}T${due.time}+03:00`);
    function importDraft(data) {
        const draft = onImport(data, subjectId);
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
        setSegmentError('');
        setSaveError('');
        setSubmitted(false);
    }
    function changeSubject(id) {
        const nextRange = scheduleRange(subjects.find((s) => s.id === id));
        const inRange = (date) => date >= nextRange.start && date <= nextRange.end;
        if (!inRange(opens.date)) setOpens({...opens, date: openingDate(nextRange)});
        if (!inRange(due.date))
            setDue({
                ...due,
                date: assessments || initialWork ? '' : defaultPracticeDeadline(nextRange),
            });
        setSubjectId(id);
    }
    const invalidDate = [opens.date, due.date].some(
        (date) => !date || date < range.start || date > range.end,
    );
    const invalidAssessment = integerError(duration)
        ? 'Введите длительность в целых минутах.'
        : !chosenSubject ||
            !opens.date ||
            !opens.time ||
            !Number.isFinite(dueAt.getTime()) ||
            opens.date < range.start ||
            localSchedule(dueAt).date > range.end
          ? 'Начало и окончание должны входить в учебный год предмета.'
          : '';
    const scheduleError = assessments
        ? invalidAssessment
        : !title.trim()
          ? 'Введите название работы.'
          : invalidDate
            ? 'Выберите обе даты в пределах учебного года предмета.'
            : !(dueAt > opensAt)
              ? 'Срок сдачи должен быть позже открытия доступа.'
              : '';
    const error = scheduleError || contentError(items);
    function move(index, offset) {
        const next = [...items];
        [next[index], next[index + offset]] = [next[index + offset], next[index]];
        setItems(next);
    }
    const [saving, setSaving] = useState(false);
    async function submit(e) {
        e.preventDefault();
        setSubmitted(true);
        setSegmentError('');
        setSaveError('');
        // A segmented date field may retain the last complete model value during editing.
        for (const id of started
            ? []
            : assessments
              ? ['opens-time-date']
              : ['opens-time-date', 'due-time-date']) {
            const input = e.currentTarget.elements.namedItem(id);
            if (input && !/^\d{2}\.\d{2}\.\d{4}$/.test(input.value.replace(/\p{Cf}/gu, ''))) {
                setSegmentError('Заполните день, месяц и год.');
                input.focus();
                return;
            }
        }
        // DateField retains its last complete value while one segment is empty.
        for (const id of started ? [] : assessments ? ['opens-time'] : ['opens-time', 'due-time']) {
            const input = e.currentTarget.elements.namedItem(id);
            if (!input) continue; // Preset times have no editable time segments.
            const text = input.value.replace(/\p{Cf}/gu, '');
            if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) {
                setSegmentError('Заполните часы и минуты.');
                input.focus();
                return;
            }
        }
        if (error) {
            const form = e.currentTarget;
            requestAnimationFrame(() =>
                form.querySelector('[role="alert"]')?.scrollIntoView({block: 'center'}),
            );
            return;
        }
        try {
            if (saving) return;
            setSaving(true);
            await onSave({
                ...(assessments && {
                    assessmentType,
                    retake,
                    awaitingOpening:
                        copying || !initialWork || Boolean(initialWork.awaitingOpening),
                }),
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
        } catch (e) {
            setSaveError(e.message);
        } finally {
            setSaving(false);
        }
    }
    let formTitle = assessments
        ? 'Новый ' + assessmentLabel(assessmentType).toLowerCase()
        : 'Новая практическая работа';
    if (initialWork)
        formTitle = `${copying ? 'Копирование' : 'Редактирование'}: ${initialWork.title}`;
    return (
        <WorkspacePage
            title={formTitle}
            actions={
                <>
                    {(saveError || lockError) && <span role="alert">{saveError || lockError}</span>}
                    <Button size="xl" onClick={onClose}>
                        Отмена
                    </Button>
                    <CreateButton
                        creating={copying || !initialWork}
                        size="xl"
                        view="action"
                        type="submit"
                        extraProps={{form: 'assignment-form'}}
                    >
                        {copying ? 'Создать копию' : initialWork ? 'Сохранить' : 'Создать'}
                    </CreateButton>
                </>
            }
        >
            <form
                id="assignment-form"
                className="subjectForm"
                onInvalidCapture={() => setSubmitted(true)}
                onChange={() => {
                    setSegmentError('');
                    setSaveError('');
                }}
                onSubmit={submit}
            >
                {!initialWork && (
                    <YamlImport
                        schema={assessments ? 'assessment' : 'work'}
                        onImport={importDraft}
                    />
                )}
                {assessments && (
                    <fieldset>
                        <legend>Вид аттестации</legend>
                        <div className="assignmentControls">
                            <OptionWidthSelect
                                aria-label="Вид аттестации"
                                disabled={Boolean(initialWork && !copying)}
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
                            <SearchableSelect
                                width="max"
                                aria-label="Предмет работы"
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
                        <ValidatedTextInput
                            id="assignment-title"
                            size="l"
                            autoFocus={Boolean(initialWork)}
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
                {started ? (
                    <p>
                        Доступ открыт{' '}
                        {new Date(initialWork.opensAt).toLocaleString('ru-RU', {
                            timeZone: 'Europe/Moscow',
                        })}
                        . Сдать до{' '}
                        {new Date(initialWork.dueAt).toLocaleString('ru-RU', {
                            timeZone: 'Europe/Moscow',
                        })}
                        .
                    </p>
                ) : (
                    <div className={assessments ? undefined : 'assignmentPair'}>
                        <ScheduleField
                            timeId="opens-time"
                            pairs={assessments}
                            key={range.start + '-open' + importRevision}
                            range={range}
                            placeholderDate={openingDate(range)}
                            label={
                                assessments
                                    ? 'Плановое начало и длительность (мск)'
                                    : 'Открытие доступа'
                            }
                            value={opens}
                            onUpdate={setOpens}
                        >
                            {assessments && (
                                <FormRow
                                    direction="column"
                                    label="Длительность, мин"
                                    fieldId="assessment-duration"
                                    required
                                >
                                    <ValidatedTextInput
                                        id="assessment-duration"
                                        size="l"
                                        type="number"
                                        controlProps={{min: 1, step: 1, required: true}}
                                        value={duration}
                                        onUpdate={setDuration}
                                    />
                                </FormRow>
                            )}
                        </ScheduleField>
                        {!assessments && (
                            <ScheduleField
                                timeId="due-time"
                                key={range.start + '-due' + importRevision}
                                range={range}
                                placeholderDate={opens.date || openingDate(range)}
                                label="Срок сдачи"
                                value={due}
                                onUpdate={setDue}
                            />
                        )}
                    </div>
                )}
                {submitted && (segmentError || scheduleError) && (
                    <p role="alert">{segmentError || scheduleError}</p>
                )}
                <fieldset className="assignmentBlock">
                    <legend>Прохождение</legend>
                    <Checkbox checked={sequential} onUpdate={setSequential}>
                        Открывать следующее задание после успешной проверки предыдущего
                    </Checkbox>
                    <Checkbox checked={review} onUpdate={setReview}>
                        {assessments
                            ? 'Преподаватель подтверждает результат после выполнения всех заданий'
                            : 'Засчитывать работу только после подтверждения преподавателя'}
                    </Checkbox>
                </fieldset>
                <h2>Задания</h2>
                {copying ? (
                    <ol>
                        {items.map((item) => (
                            <li key={item.id}>
                                {item.title}
                                {submitted && contentError([item]) && (
                                    <p role="alert">{contentError([item], {standalone: true})}</p>
                                )}
                            </li>
                        ))}
                    </ol>
                ) : (
                    <>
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
                                {item.taskId || item.quizId ? (
                                    <>
                                        <Link
                                            className="attachedMaterial"
                                            href={
                                                '?material=' +
                                                encodeURIComponent(item.taskId ?? item.quizId)
                                            }
                                            target="_blank"
                                            rel="opener"
                                            title="Открыть в банке в новой вкладке"
                                            underline
                                        >
                                            {item.title}
                                        </Link>
                                        {submitted && contentError([item]) && (
                                            <p role="alert">
                                                {contentError([item], {standalone: true})}
                                            </p>
                                        )}
                                        <Disclosure
                                            summary={
                                                item.kind === 'quiz'
                                                    ? 'Обзор теста'
                                                    : 'Обзор задачи'
                                            }
                                            keepMounted={false}
                                        >
                                            <TeacherActivityPreview item={item} />
                                        </Disclosure>
                                    </>
                                ) : (
                                    <ActivityFields
                                        submitted={submitted}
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
                        <BankPicker
                            bankTasks={bankTasks}
                            bankQuizzes={bankQuizzes}
                            linkedWorks={linkedWorks}
                            items={items}
                            onAdd={(item) => setItems([...items, item])}
                        />
                    </>
                )}
            </form>
        </WorkspacePage>
    );
}
