import {SearchableSelect} from './SearchInput';
import React from 'react';

import {subjectSelectLabel} from './semester';

export function SubjectFilter({subjects, value, onChange}) {
    const selected = subjects.find((subject) => subject.id === value);
    return (
        <SearchableSelect
            className="subjectFilter"
            aria-label="Фильтр по предмету"
            title={selected ? subjectSelectLabel(selected) : undefined}
            controlClassName="subjectFilterButton"
            renderSelectedOption={({content}) => (
                <span className="subjectFilterLabel">{content}</span>
            )}
            value={[value]}
            options={[
                {value: '', content: 'Все предметы'},
                ...subjects.map((s) => ({value: s.id, content: subjectSelectLabel(s)})),
            ]}
            onUpdate={([id]) => onChange(id)}
        />
    );
}
