import React from 'react';
import {Select} from '@gravity-ui/uikit';

import {subjectSelectLabel} from './semester';

export function SubjectFilter({subjects, value, onChange}) {
    const selected = subjects.find((subject) => subject.id === value);
    return (
        <Select
            className="subjectFilter"
            aria-label="Фильтр по предмету"
            title={selected ? subjectSelectLabel(selected) : undefined}
            controlClassName="subjectFilterButton"
            renderSelectedOption={({content}) => (
                <span className="subjectFilterLabel">{content}</span>
            )}
            filterable
            value={[value]}
            options={[
                {value: '', content: 'Все предметы'},
                ...subjects.map((s) => ({value: s.id, content: subjectSelectLabel(s)})),
            ]}
            onUpdate={([id]) => onChange(id)}
        />
    );
}
