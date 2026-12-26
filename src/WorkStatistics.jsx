import {SearchInput} from './SearchInput';
import React, {useState} from 'react';
import {Card, Icon, Label, Select, Table, Text} from '@gravity-ui/uikit';
import {ListCheck, Terminal} from '@gravity-ui/icons';
import {activityStatus, matchesProgress, passedAllAutotests} from './submissionReview';
import {formatWorkPeriod} from './workPeriod';
import {WorkHeaderActions} from './WorkHeaderActions';
import {ReviewHeader, ReviewMetric} from './ReviewLayout';
import {OptionWidthSelect} from './OptionWidthSelect';

const studentNames = new Intl.Collator('ru', {sensitivity: 'accent'});

function activityResult(status, readyForReview) {
    return readyForReview && status === 'К проверке' ? (
        <Label className="pendingReviewLabel">{status}</Label>
    ) : (
        status
    );
}

export function WorkStatistics({
    work,
    rows,
    breadcrumbs,
    onSelect,
    onEdit,
    onCopy,
    editBlocked,
    editError,
}) {
    const [query, setQuery] = useState('');
    const [group, setGroup] = useState('');
    const [progress, setProgress] = useState('');
    const period = formatWorkPeriod(work);
    const credited = rows.filter((row) => matchesProgress(work, row, 'Зачтено')).length;
    const passed = rows.filter(passedAllAutotests).length;
    const pending = new Set(rows.filter((row) => matchesProgress(work, row, 'К проверке')));
    const items = new Map(rows.flatMap((row) => row.activities.map(({item}) => [item.id, item])));
    const visible = rows
        .filter(
            (row) =>
                row.name.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru')) &&
                (!group || row.groups.includes(group)) &&
                matchesProgress(work, row, progress),
        )
        .sort((a, b) => studentNames.compare(a.name, b.name));
    return (
        <>
            <ReviewHeader breadcrumbs={breadcrumbs}>
                <WorkHeaderActions onEdit={onEdit} onCopy={onCopy} editBlocked={editBlocked} />
            </ReviewHeader>
            <article className="resultsBody">
                <section className="resultTotals" aria-label="Сводка по студентам">
                    <ReviewMetric
                        name="Период проведения"
                        value={period.dates}
                        variant="subheader-2"
                        detail={period.times}
                    />
                    <ReviewMetric name="Зачтено" value={`${credited} из ${rows.length}`} />
                    <ReviewMetric name="Прошли автотесты" value={`${passed} из ${rows.length}`} />
                    <ReviewMetric name="Ожидают проверки" value={pending.size} />
                </section>
                <div className="resultsToolbar">
                    <SearchInput
                        className="resultsSearch"
                        value={query}
                        onUpdate={setQuery}
                        hasClear
                        placeholder="Найти студента"
                        controlProps={{'aria-label': 'Найти студента'}}
                    />
                    <Select
                        aria-label="Группа"
                        value={[group]}
                        onUpdate={([v]) => setGroup(v)}
                        options={[
                            {value: '', content: 'Все группы'},
                            ...[...new Set(rows.flatMap((r) => r.groups))]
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
                            ...[
                                'К проверке',
                                'Зачтено',
                                'На доработке',
                                'Не готово',
                                'Нет решений',
                            ].map((status) => ({value: status, content: status})),
                        ]}
                    />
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
                                ? 'Студенты не найдены'
                                : 'В этом предмете нет студентов с доступом.'
                        }
                        columns={[
                            {
                                id: 'name',
                                name: 'Студент',
                                className: 'resultStudentCell',
                                template: (row) => (
                                    <div className="resultPerson">
                                        {pending.has(row) && (
                                            <span
                                                className="reviewIndicator"
                                                role="img"
                                                aria-label="К проверке"
                                            />
                                        )}
                                        <button type="button" className="catalogueTitle">
                                            {row.name}
                                        </button>
                                        <Text variant="caption-2" color="secondary">
                                            {row.group && row.group + ' · '}Отправок: {row.attempts}
                                        </Text>
                                    </div>
                                ),
                            },
                            ...[...items.values()].map((item) => ({
                                id: 'activity-' + item.id,
                                name: () => (
                                    <span className="resultColumn">
                                        <Icon
                                            data={item.kind === 'quiz' ? ListCheck : Terminal}
                                            size={14}
                                        />
                                        {item.title}
                                    </span>
                                ),
                                template: (row) => {
                                    const activity = row.activities.find(
                                        (a) => a.item.id === item.id,
                                    );
                                    return activityResult(
                                        activityStatus(work, row, activity),
                                        pending.has(row),
                                    );
                                },
                            })),
                        ]}
                    />
                </Card>
            </article>
        </>
    );
}
