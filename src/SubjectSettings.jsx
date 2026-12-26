import {SearchableSelect} from './SearchInput';
import {CreateButton} from './CreateButton';
import {ValidatedTextInput} from './ValidatedTextInput';
import {integerError} from './formValidation';
import React, {useState} from 'react';
import {Select, Button} from '@gravity-ui/uikit';

import {FormRow} from '@gravity-ui/components';

import {
    academicYearOptions,
    academicYearOf,
    currentSemester,
    semesterNumberOf,
    validAcademicYear,
} from './semester';
import {CoverPicker, coverSettings} from './SubjectCover';
import {YamlImport} from './YamlImport';
import {readSubjects} from './importData';
import {WorkspacePage} from './WorkspacePage';

const MarkdownField = React.lazy(() => import('./MarkdownField'));

const rights = {edit: 'Редактирование', review: 'Проверка', manage_access: 'Управление доступом'};
const semesterLimits = {required: true, min: 1, max: 12};

export function SubjectSettings({
    existingSubjects,
    user,
    users,
    groups,
    subject,
    copying = false,
    onSave,
    onClose,
}) {
    const current = currentSemester();
    const creating = copying || !subject;
    const owner = creating ? user.id : subject.owner;
    const students = users.filter((u) => u.role === 'student'),
        teachers = users.filter((u) => u.role === 'teacher');
    const edit = creating || subject.rights.includes('edit');
    const manage = creating || subject.rights.includes('manage_access');
    const allowed = Object.keys(rights).filter((key) => creating || subject.rights.includes(key));
    const initial = creating ? [] : (subject.permissions ?? []);
    const locked = (uid) =>
        uid === owner ||
        initial
            .find((p) => p.uid === uid)
            ?.rights.some((r) => r !== 'view' && !allowed.includes(r));
    const sourceYear = academicYearOf(subject) ?? current.academicYear;
    const years = academicYearOptions(current.academicYear);
    const copyYear = years.find((option) => option.value > sourceYear)?.value ?? years.at(-1).value;
    const [importRevision, setImportRevision] = useState(0);
    const [error, setError] = useState('');
    const [form, setForm] = useState(() => ({
        ...coverSettings(subject),
        semesterNumber: semesterNumberOf(subject) ?? (current.season === 'spring' ? 2 : 1),
        academicYear: copying ? copyYear : sourceYear,
        title: subject?.title ?? '',
        owner,
        groups: subject?.roster?.groups ?? [],
        studentIds: subject?.roster?.students ?? [],
        teachers: [owner, ...initial.map((p) => p.uid)],
        grants: Object.fromEntries(initial.map((p) => [p.uid, p.rights])),
        description: subject?.description ?? '',
        faq: subject?.faq ?? '',
        review: subject?.review ?? '',
    }));
    function update(key, value) {
        setError('');
        setForm((previous) => ({...previous, [key]: value}));
    }
    const yearValid = validAcademicYear(form.academicYear);
    const problem = !form.title.trim()
        ? 'Введите название предмета.'
        : !yearValid
          ? 'Выберите учебный год.'
          : '';
    const [saving, setSaving] = useState(false);
    async function submit(event) {
        event.preventDefault();
        if (problem || integerError(form.semesterNumber, semesterLimits)) return;
        try {
            if (saving) return;
            setSaving(true);
            await onSave({
                ...form,
                semesterNumber: Number(form.semesterNumber),
                title: form.title.trim(),
            });
        } catch (e) {
            setError(e.message);
        } finally {
            setSaving(false);
        }
    }
    const caption = copying
        ? `Копирование: ${subject.title}`
        : subject
          ? `Настройки: ${subject.title}`
          : 'Новый предмет';
    return (
        <WorkspacePage
            title={caption}
            actions={
                <>
                    {error && <span role="alert">{error}</span>}
                    <Button size="xl" onClick={onClose}>
                        Отмена
                    </Button>
                    <CreateButton
                        creating={copying || !subject}
                        size="xl"
                        view="action"
                        type="submit"
                        extraProps={{form: 'subject-settings'}}
                    >
                        {copying ? 'Создать копию' : subject ? 'Сохранить' : 'Создать'}
                    </CreateButton>
                </>
            }
        >
            <form className="subjectForm" id="subject-settings" onSubmit={submit}>
                {!subject && (
                    <YamlImport
                        schema="subject"
                        onImport={(data) => {
                            const [draft] = readSubjects(data, existingSubjects, true);
                            setForm({...form, ...draft, teachers: [owner]});
                            setImportRevision((revision) => revision + 1);
                            setError('');
                        }}
                    />
                )}
                {copying && (
                    <p>
                        Практические работы будут скопированы со сдвигом сроков на выбранный учебный
                        год. Задачи останутся в общем банке.
                    </p>
                )}
                {edit && (
                    <>
                        <FormRow
                            className="subjectTitleRow"
                            direction="column"
                            label="Название предмета"
                            fieldId="subject-title"
                            required
                        >
                            <ValidatedTextInput
                                id="subject-title"
                                controlProps={{required: true}}
                                className="subjectTitleInput"
                                size="l"
                                placeholder="Например, алгоритмы и структуры данных"
                                autoFocus
                                value={form.title}
                                onUpdate={(v) => update('title', v)}
                            />
                        </FormRow>
                        <fieldset className="semesterFields">
                            <legend>Семестр</legend>
                            <FormRow
                                direction="column"
                                label="Номер семестра"
                                fieldId="semester-number"
                            >
                                <ValidatedTextInput
                                    id="semester-number"
                                    size="l"
                                    type="number"
                                    controlProps={semesterLimits}
                                    value={String(form.semesterNumber)}
                                    onUpdate={(value) => update('semesterNumber', value)}
                                />
                            </FormRow>
                            <FormRow direction="column" label="Учебный год" fieldId="semester-year">
                                <Select
                                    validationState={yearValid ? undefined : 'invalid'}
                                    errorMessage={yearValid ? undefined : 'Выберите учебный год.'}
                                    id="semester-year"
                                    aria-label="Учебный год"
                                    size="l"
                                    width="max"
                                    options={academicYearOptions(
                                        current.academicYear,
                                        form.academicYear,
                                    )}
                                    value={[form.academicYear]}
                                    onUpdate={([value]) => update('academicYear', value)}
                                />
                            </FormRow>
                        </fieldset>
                        <CoverPicker color={form.color} icon={form.icon} onChange={update} />
                    </>
                )}
                {manage && (
                    <div className="subjectAccess">
                        <fieldset>
                            <legend>Доступ для групп</legend>
                            <SearchableSelect
                                aria-label="Доступ для групп"
                                size="l"
                                width="max"
                                multiple
                                hasCounter
                                placeholder="Выберите группы"
                                filterPlaceholder="Введите название группы"
                                renderEmptyOptions={() => <span>Группы не найдены</span>}
                                value={form.groups}
                                options={groups.map((g) => ({value: g.id, content: g.name}))}
                                onUpdate={(values) => update('groups', values)}
                            />
                        </fieldset>
                        <fieldset>
                            <legend>Студенты с доступом</legend>
                            <SearchableSelect
                                aria-label="Студенты с доступом"
                                size="l"
                                width="max"
                                multiple
                                hasCounter
                                placeholder="Выберите студентов"
                                filterPlaceholder="Введите ФИО"
                                renderEmptyOptions={() => <span>Студенты не найдены</span>}
                                options={students.map((student) => ({
                                    value: student.id,
                                    content: [
                                        student.name,
                                        student.login,
                                        ...groups
                                            .filter((g) => g.students.includes(student.id))
                                            .map((g) => g.name),
                                    ].join(' · '),
                                }))}
                                filterOption={(option, query) => {
                                    const normalize = (text) =>
                                        text.toLowerCase().replaceAll('ё', 'е');
                                    const name = normalize(option.content);
                                    return normalize(query)
                                        .trim()
                                        .split(/\s+/)
                                        .every((word) => name.includes(word));
                                }}
                                value={form.studentIds}
                                onUpdate={(values) => update('studentIds', values)}
                            />
                        </fieldset>
                        <fieldset className="teacherAccess">
                            <legend>Преподаватели с доступом</legend>
                            <SearchableSelect
                                aria-label="Преподаватели с доступом"
                                size="l"
                                width="max"
                                multiple
                                hasCounter
                                filterPlaceholder="Введите имя или фамилию"
                                renderEmptyOptions={() => <span>Преподаватели не найдены</span>}
                                value={form.teachers}
                                options={teachers.map(({name, id, login}) => ({
                                    value: id,
                                    content:
                                        name + ' · ' + login + (id === owner ? ' (автор)' : ''),
                                    disabled: !!locked(id),
                                }))}
                                onUpdate={(values) =>
                                    update('teachers', [
                                        ...new Set([...form.teachers.filter(locked), ...values]),
                                    ])
                                }
                            />
                            {form.teachers
                                .filter((id) => id !== owner)
                                .map((id) => (
                                    <FormRow
                                        key={id}
                                        direction="column"
                                        label={
                                            (teachers.find((t) => t.id === id)?.name ?? id) +
                                            ' · Просмотр'
                                        }
                                    >
                                        <Select
                                            width="max"
                                            multiple
                                            disabled={!!locked(id)}
                                            placeholder="Только просмотр"
                                            value={(form.grants[id] ?? []).filter(
                                                (r) => r !== 'view',
                                            )}
                                            options={Object.entries(rights)
                                                .filter(([r]) => allowed.includes(r) || locked(id))
                                                .map(([value, content]) => ({value, content}))}
                                            onUpdate={(values) =>
                                                update('grants', {
                                                    ...form.grants,
                                                    [id]: ['view', ...values],
                                                })
                                            }
                                        />
                                    </FormRow>
                                ))}
                        </fieldset>
                    </div>
                )}
                {edit &&
                    [
                        [
                            'description',
                            'Описание и критерии оценивания для студентов',
                            'Чему научатся студенты и как вы будете оценивать их работы?',
                        ],
                        [
                            'faq',
                            'Частые вопросы и ответы для студентов',
                            'О чём чаще всего спрашивают студенты? Запишите вопрос и ответ на него.',
                        ],
                        [
                            'review',
                            'Критерии приёма работ для преподавателей',
                            'Что нужно проверить, прежде чем зачесть работу?',
                        ],
                    ].map(([key, label, placeholder]) => (
                        <React.Suspense key={key + importRevision} fallback={<span>{label}…</span>}>
                            <MarkdownField
                                label={label}
                                placeholder={placeholder}
                                value={form[key]}
                                onChange={(value) => update(key, value)}
                            />
                        </React.Suspense>
                    ))}
            </form>
        </WorkspacePage>
    );
}
