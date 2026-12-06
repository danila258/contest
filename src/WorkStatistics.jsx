import React, {useState} from 'react';
import {Avatar, Button, Card, Icon, Label, Select, Table, Text, TextInput} from '@gravity-ui/uikit';
import {Code, ListUl, Magnifier, Pencil} from '@gravity-ui/icons';
import {ReviewHeader, ReviewMetric} from './ReviewLayout';
import {subjectSelectLabel} from './semester';
import {OptionWidthSelect} from './OptionWidthSelect';

function activityResult(activity) {
    const latest = activity?.history.at(-1);
    if (!latest) return <Text color="secondary">—</Text>;
    if (latest.compiled === false) return <Label theme="danger">Ошибка компиляции</Label>;
    return (
        <Label
            theme={
                latest.status === 'Зачтено'
                    ? 'success'
                    : latest.status === 'На доработке'
                      ? 'danger'
                      : 'info'
            }
        >
            {latest.status ?? 'Отправлено'}
        </Label>
    );
}

export function WorkStatistics({
    rows,
    work,
    subject,
    back,
    onOpenSubject,
    onSelect,
    onEdit,
    onCopy,
    editBlocked,
    editError,
}) {
    const [query, setQuery] = useState('');
    const [group, setGroup] = useState('');
    const [progress, setProgress] = useState('');
    const submitted = rows.filter((row) => row.attempts > 0);
    const reviewed = submitted.filter((row) => row.decision);
    const items = new Map(rows.flatMap((row) => row.activities.map(({item}) => [item.id, item])));
    const visible = rows.filter(
        (row) =>
            row.name.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru')) &&
            (!group || row.group === group) &&
            (!progress ||
                (row.attempts === 0
                    ? 'new'
                    : row.passed === row.activities.length
                      ? 'complete'
                      : 'started') === progress),
    );
    return (
        <>
            <ReviewHeader
                back={back}
                context={subjectSelectLabel(subject)}
                onContextClick={onOpenSubject}
                title={work.title}
            />
            <article className="resultsBody">
                <section className="resultTotals" aria-label="Сводка по студентам">
                    <ReviewMetric name="Отправили решения" value={submitted.length} />
                    <ReviewMetric name="Проверено" value={reviewed.length} color="positive" />
                    <ReviewMetric
                        name="Ожидают проверки"
                        value={submitted.length - reviewed.length}
                        color="warning"
                    />
                </section>
                <div className="resultsToolbar">
                    <TextInput
                        className="resultsSearch"
                        value={query}
                        onUpdate={setQuery}
                        hasClear
                        placeholder="Найти студента"
                        controlProps={{'aria-label': 'Найти студента'}}
                        startContent={
                            <span aria-hidden="true" className="resultsSearchIcon">
                                <Icon data={Magnifier} size={16} />
                            </span>
                        }
                    />
                    <Select
                        aria-label="Группа"
                        value={[group]}
                        onUpdate={([v]) => setGroup(v)}
                        options={[
                            {value: '', content: 'Все группы'},
                            ...[...new Set(rows.map((r) => r.group))]
                                .sort()
                                .map((v) => ({value: v, content: v})),
                        ]}
                    />
                    <OptionWidthSelect
                        aria-label="Выполнение работы"
                        value={[progress]}
                        onUpdate={([v]) => setProgress(v)}
                        options={[
                            {value: '', content: 'Все статусы'},
                            {value: 'complete', content: 'Выполнена'},
                            {value: 'started', content: 'В работе'},
                            {value: 'new', content: 'Не приступал'},
                        ]}
                    />
                    <Button className="resultsEdit" view="outlined" onClick={onCopy}>
                        Копировать работу
                    </Button>
                    <Button view="outlined" disabled={Boolean(editBlocked)} onClick={onEdit}>
                        <Button.Icon>
                            <Icon data={Pencil} />
                        </Button.Icon>
                        Редактировать работу
                    </Button>
                </div>
                {editError && (
                    <Text color="danger" role="alert">
                        {editError}
                    </Text>
                )}
                <Card view="outlined" className="resultsTable">
                    <Table
                        width="max"
                        verticalAlign="middle"
                        data={visible}
                        onRowClick={(row) => onSelect(row.id)}
                        getRowDescriptor={(r) => ({id: r.id})}
                        emptyMessage={
                            rows.length
                                ? 'По выбранным условиям студентов нет.'
                                : 'В этом предмете нет студентов с доступом.'
                        }
                        columns={[
                            {
                                id: 'name',
                                name: 'Студент',
                                template: (row) => (
                                    <div className="resultPerson">
                                        <Avatar text={row.name} size="s" />
                                        <div>
                                            <button type="button" className="catalogueTitle">
                                                {row.name}
                                            </button>
                                            <Text variant="caption-2" color="secondary">
                                                {row.group}
                                            </Text>
                                        </div>
                                    </div>
                                ),
                            },
                            ...[...items.values()].map((item) => ({
                                id: 'activity-' + item.id,
                                name: () => (
                                    <span className="resultColumn">
                                        <Icon
                                            data={item.kind === 'quiz' ? ListUl : Code}
                                            size={14}
                                        />
                                        {item.title}
                                    </span>
                                ),
                                template: (row) =>
                                    activityResult(
                                        row.activities.find((a) => a.item.id === item.id),
                                    ),
                            })),
                            {
                                id: 'decision',
                                name: 'Проверка',
                                template: (row) =>
                                    row.decision ? (
                                        <Label theme={row.decision.approved ? 'success' : 'danger'}>
                                            {row.decision.approved ? 'Зачтено' : 'На доработке'}
                                        </Label>
                                    ) : row.attempts ? (
                                        <Label theme="warning">Ожидает проверки</Label>
                                    ) : (
                                        '—'
                                    ),
                            },
                        ]}
                    />
                </Card>
            </article>
        </>
    );
}
