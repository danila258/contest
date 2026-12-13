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
import {readActivityDrafts} from './importData';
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
    function submit(event) {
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
            onSave(savedActivity({...item, title: item.title.trim()}));
        } catch {
            setError('Не удалось сохранить изменения в этом браузере.');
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
                {!isTask && (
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
    const [preview, setPreview] = useState(null);
    const [editor, setEditor] = useState(null);
    const materials =
        section === 'all'
            ? [...tasks, ...bank.questions]
            : section === 'tasks'
              ? tasks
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
                    <Button size="l" view="action" onClick={() => editExisting(preview)}>
                        {preview.kind === 'quiz' ? 'Редактировать тест' : 'Редактировать задачу'}
                    </Button>
                }
            >
                <div className="subjectInfo">
                    {renderActivityWorks(preview)}
                    <section className="assignmentLayout">
                        <TeacherActivityPreview item={preview} />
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
                onSave={({existing, ...record}) => {
                    const destination = record.kind === 'program' ? 'tasks' : 'questions';
                    save((current) => ({
                        ...current,
                        [destination]: [
                            ...current[destination].filter((row) => row.id !== record.id),
                            record,
                        ],
                    }));
                    if (section !== 'all') setSection(destination);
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
                onOpen={(row) =>
                    row.kind === 'theory' || !row.kind ? editExisting(row) : setPreview(row)
                }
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
