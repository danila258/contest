import {SearchInput, SearchableSelect} from './SearchInput';
import {CreateButton} from './CreateButton';
import {OptionWidthSelect} from './OptionWidthSelect';
import {ListCheck, Plus, Terminal} from '@gravity-ui/icons';
import {CatalogueTable} from './CatalogueTable';
import {SubjectFilter} from './SubjectFilter';
import {subjectSelectLabel} from './semester';
import {WorkLabels} from './WorkLabels';
import {savedActivity} from './activityData';
import {YamlImport} from './YamlImport';
import {ReferenceCheck} from './JudgeResult';
import {readBank, readActivityDrafts} from './importData';
import React, {lazy, Suspense, useState} from 'react';
import {Button, DropdownMenu, Icon} from '@gravity-ui/uikit';
import {ActivityFields, Input, newActivity} from './AssignmentActivities';
import {contentError} from './formValidation';
import MarkdownContent from './MarkdownContent';
import TeacherActivityPreview from './TeacherActivityPreview';
import {WorkspacePage} from './WorkspacePage';

const MarkdownField = lazy(() => import('./MarkdownField'));

function promptOf(item) {
    return item.kind === 'quiz' ? item.questions.map((q) => q.prompt).join('\n\n') : item.prompt;
}

function PromptPreview({source}) {
    const [open, setOpen] = useState(false);
    return (
        <details
            className="bankPrompt"
            onClick={(event) => event.stopPropagation()}
            onToggle={(event) => setOpen(event.currentTarget.open)}
        >
            <summary>Посмотреть условие</summary>
            {open && <MarkdownContent source={source} />}
        </details>
    );
}

const bankSections = [
    {value: 'all', content: 'Все задачи и тесты'},
    {value: 'tasks', content: 'Задачи'},
    {value: 'questions', content: 'Тесты'},
    {value: 'theory', content: 'Теоретические вопросы'},
];

const options = (items) => items.map(({id, title}) => ({value: id, content: title}));

function BankEditor({linkedWorks, initial, tasks, onClose, onSave}) {
    const [item, setItem] = useState(initial);
    const [error, setError] = useState('');
    const [submitted, setSubmitted] = useState(false);
    const isTask = item.kind === 'program';
    const update = (patch) => {
        setError('');
        setItem((previous) => ({...previous, ...patch}));
    };
    const problem =
        item.kind === 'theory'
            ? (!item.title.trim() && 'Введите название.') ||
              (!item.prompt.trim() && 'Введите теоретический вопрос.')
            : contentError([item], {standalone: true});
    const [saving, setSaving] = useState(false);
    async function submit(event) {
        event.preventDefault();
        setSubmitted(true);
        if (problem) {
            const form = event.currentTarget;
            requestAnimationFrame(() =>
                form.querySelector('[role="alert"]')?.scrollIntoView({block: 'center'}),
            );
            return;
        }
        try {
            if (saving) return;
            setSaving(true);
            await onSave(savedActivity({...item, title: item.title.trim()}));
        } catch (e) {
            setError(e.message);
        } finally {
            setSaving(false);
        }
    }
    const canSubmit = !initial.existing || item !== initial;
    return (
        <WorkspacePage
            title={
                initial.existing
                    ? `Редактирование: ${initial.title}`
                    : item.kind === 'quiz'
                      ? 'Новый тест'
                      : isTask
                        ? 'Новая задача'
                        : 'Теоретический вопрос'
            }
            returnAction={{label: 'К банку', onClick: onClose}}
            actions={
                canSubmit && (
                    <>
                        {error && <span role="alert">{error}</span>}
                        <CreateButton
                            creating={!initial.existing}
                            size="xl"
                            view="action"
                            type="submit"
                            extraProps={{form: 'bank-editor'}}
                        >
                            {initial.existing ? 'Сохранить изменения' : 'Создать'}
                        </CreateButton>
                    </>
                )
            }
        >
            <form
                className="subjectForm bankEditor"
                id="bank-editor"
                onInvalidCapture={() => setSubmitted(true)}
                onSubmit={submit}
            >
                {!initial.existing && (
                    <YamlImport
                        schema={initial.kind}
                        onImport={(data) => {
                            if (initial.kind === 'theory') {
                                const rows = readBank(data, {tasks, questions: []});
                                if (rows.tasks.length || rows.questions.length !== 1)
                                    throw Error('Выберите один теоретический вопрос.');
                                setItem(rows.questions[0]);
                                return;
                            }
                            const [draft] = readActivityDrafts(data, initial.kind);
                            setSubmitted(false);
                            setItem(isTask ? draft : {...draft, taskIds: item.taskIds});
                            setError('');
                        }}
                    />
                )}
                {linkedWorks}
                {item.kind !== 'theory' ? (
                    <ActivityFields
                        submitted={submitted}
                        key={item.id}
                        item={item}
                        update={update}
                    />
                ) : (
                    <>
                        <Input
                            label="Название вопроса"
                            value={item.title}
                            onUpdate={(title) => update({title})}
                        />
                        <Suspense fallback={<p>Загрузка редактора…</p>}>
                            <MarkdownField
                                submitted={submitted}
                                required
                                label="Теоретический вопрос"
                                placeholder="Как выбор структуры данных влияет на сложность поиска?"
                                value={item.prompt}
                                onChange={(prompt) => update({prompt})}
                            />
                        </Suspense>
                    </>
                )}
                {item.kind === 'theory' && (
                    <fieldset>
                        <legend>Связанные задачи</legend>
                        <SearchableSelect
                            width="max"
                            aria-label="Связанные задачи"
                            multiple
                            placeholder="Без привязки к задачам"
                            value={item.taskIds}
                            options={options(tasks)}
                            onUpdate={(taskIds) => update({taskIds})}
                        />
                    </fieldset>
                )}
            </form>
        </WorkspacePage>
    );
}

export function TaskBank({
    initialPreviewId,
    linkedWorks,
    renderActivityWorks,
    subjects,
    tasks,
    bank,
    save,
    renderWorkspace,
}) {
    const [subject, setSubject] = useState('');
    const [query, setQuery] = useState('');
    const [section, setSection] = useState('all');
    const [previewId, setPreviewId] = useState(initialPreviewId);
    const preview = [...tasks, ...bank.questions, ...bank.theory].find(
        (row) => row.id === previewId,
    );
    function setPreview(row) {
        if (initialPreviewId) history.replaceState(null, '', location.pathname);
        setPreviewId(row?.id);
    }
    const [editor, setEditor] = useState(null);
    const materials =
        section === 'all'
            ? [...tasks, ...bank.questions]
            : section === 'tasks'
              ? tasks
              : section === 'theory'
                ? bank.theory
                : bank.questions;
    const byMaterial = new Map(materials.map((row) => [row, linkedWorks(row)]));
    const compare = new Intl.Collator('ru', {numeric: true}).compare;
    const orderedSubjects = [...subjects].sort((a, b) =>
        compare(subjectSelectLabel(a), subjectSelectLabel(b)),
    );
    const rank = new Map(orderedSubjects.map((s, i) => [s.id, i]));
    const firstSubject = (row) =>
        byMaterial
            .get(row)
            .reduce(
                (first, work) => Math.min(first, rank.get(work.subject) ?? subjects.length),
                subjects.length,
            );
    const rows = materials
        .filter(
            (row) =>
                (!subject || byMaterial.get(row).some((work) => work.subject === subject)) &&
                (row.title + ' ' + promptOf(row))
                    .toLowerCase()
                    .includes(query.trim().toLowerCase()),
        )
        .sort((a, b) => firstSubject(a) - firstSubject(b) || compare(a.title, b.title));
    function edit(item) {
        setEditor(item);
    }
    function editExisting(row) {
        setPreview(null);
        edit({...row, existing: true});
    }
    if (preview)
        return (
            <WorkspacePage
                title={preview.title}
                returnAction={{label: 'К банку', onClick: () => setPreview(null)}}
                actions={
                    <>
                        {preview.editable && (
                            <Button size="l" view="action" onClick={() => editExisting(preview)}>
                                {preview.kind === 'theory'
                                    ? 'Редактировать вопрос'
                                    : preview.kind === 'quiz'
                                      ? 'Редактировать тест'
                                      : 'Редактировать задачу'}
                            </Button>
                        )}
                    </>
                }
            >
                <div className="subjectInfo">
                    {renderActivityWorks(preview)}
                    {preview.kind === 'program' && preview.reference && (
                        <ReferenceCheck id={preview.id} />
                    )}

                    <section className="assignmentLayout">
                        {preview.kind === 'theory' ? (
                            <>
                                <MarkdownContent source={preview.prompt} />
                                <p>
                                    {tasks
                                        .filter((t) => preview.taskIds.includes(t.id))
                                        .map((t) => t.title)
                                        .join(', ')}
                                </p>
                            </>
                        ) : (
                            <TeacherActivityPreview item={preview} />
                        )}
                    </section>
                </div>
            </WorkspacePage>
        );
    if (editor)
        return (
            <BankEditor
                linkedWorks={
                    editor.existing &&
                    ['program', 'quiz'].includes(editor.kind) &&
                    renderActivityWorks(editor)
                }
                initial={editor}
                tasks={tasks}
                onClose={() => setEditor(null)}
                onSave={async (record) => {
                    await save(record);
                    if (section !== 'all' || record.kind === 'theory')
                        setSection(
                            {program: 'tasks', quiz: 'questions', theory: 'theory'}[record.kind],
                        );
                    setEditor(null);
                }}
            />
        );
    return renderWorkspace(
        <article className="bankPage taskBank">
            <h1>Банк задач и тестов</h1>
            <div className="assignmentControls">
                <SubjectFilter subjects={orderedSubjects} value={subject} onChange={setSubject} />
                <OptionWidthSelect
                    aria-label="Раздел банка"
                    value={[section]}
                    options={bankSections}
                    onUpdate={([value]) => {
                        setSection(value);
                        setQuery('');
                    }}
                />
                <DropdownMenu
                    renderSwitcher={(props) => (
                        <CreateButton {...props} view="action" aria-haspopup="menu">
                            Создать задачу или тест
                        </CreateButton>
                    )}
                    items={[
                        {
                            text: 'Теоретический вопрос',
                            iconStart: <Icon data={Plus} />,
                            action: () =>
                                edit({kind: 'theory', title: '', prompt: '', taskIds: []}),
                        },
                        {
                            text: 'Задачу',
                            iconStart: <Icon data={Plus} />,
                            action: () => edit(newActivity('program')),
                        },
                        {
                            text: 'Тест',
                            iconStart: <Icon data={Plus} />,
                            action: () => edit({...newActivity('quiz'), taskIds: []}),
                        },
                    ]}
                />
            </div>
            <SearchInput
                controlProps={{'aria-label': 'Поиск по банку'}}
                placeholder="Найти по названию или условию"
                value={query}
                onUpdate={setQuery}
                hasClear
            />
            <CatalogueTable
                label={bankSections.find((option) => option.value === section).content}
                rowId={(row) => `${row.kind ?? 'theory'}:${row.id}`}
                rows={rows}
                onOpen={(row) => setPreview(row)}
                icon={(row) => (row.kind === 'program' ? Terminal : ListCheck)}
                details={(row) =>
                    (row.kind === 'theory' || !row.kind) && <PromptPreview source={row.prompt} />
                }
                columns={[
                    {
                        id: 'works',
                        name: 'Связанные работы',
                        className: 'linkedWorksCell',
                        template: (row) => <WorkLabels works={byMaterial.get(row)} />,
                    },
                ]}
                emptyMessage={
                    query.trim() || subject
                        ? 'По выбранным условиям материалов нет.'
                        : section === 'tasks'
                          ? 'Задач пока нет.'
                          : section === 'questions'
                            ? 'Тестов пока нет.'
                            : 'Материалов пока нет.'
                }
            />
        </article>,
    );
}
