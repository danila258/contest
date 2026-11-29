import React from 'react';
import {Button, Table} from '@gravity-ui/uikit';
import {StatusLabel} from './StatusLabel';

export function WorkStatistics({rows, onSelect, demo, onDemo}) {
    return (
        <section>
            <h2>Статистика выполнения</h2>
            <div className="reviewControls" aria-label="Источник результатов" role="group">
                <Button selected={demo} onClick={() => onDemo(true)}>
                    Демопример
                </Button>
                <Button selected={!demo} onClick={() => onDemo(false)}>
                    Сохранённые посылки
                </Button>
            </div>
            <p>
                {demo
                    ? 'Пример проверки: программа на C++ и тест. Выберите студента, чтобы увидеть журнал команд и ответы.'
                    : 'Результаты, сохранённые в этом браузере. Для просмотра выберите студента.'}
            </p>
            <Table
                width="max"
                wordWrap
                data={rows}
                getRowDescriptor={(row) => ({id: row.id})}
                emptyMessage="В этом предмете нет студентов с доступом."
                columns={[
                    {
                        id: 'name',
                        name: 'Студент',
                        template: (row) => (
                            <div className="reviewHeading">
                                <Button view="flat" onClick={() => onSelect(row.id)}>
                                    {row.name}
                                </Button>
                            </div>
                        ),
                    },
                    {id: 'group', name: 'Группа'},
                    {
                        id: 'status',
                        name: 'Статус',
                        template: (row) => <StatusLabel status={row.status} />,
                    },
                    {id: 'progress', name: 'Зачтено заданий'},
                    {id: 'attempts', name: 'Отправок по всем заданиям'},
                ]}
            />
        </section>
    );
}
