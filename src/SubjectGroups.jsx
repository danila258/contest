import React from 'react';

import {useVisibleLabels} from './useVisibleLabels';

export function SubjectGroups({groups}) {
    const {row, labels, counter, limit} = useVisibleLabels(groups);
    if (!groups.length) return <span>Группы не выбраны</span>;

    const visible = Math.max(1, limit);
    const hidden = groups.length - visible;
    const names = groups.map((group) => (
        <span className="subjectGroup" key={group}>
            {group}
        </span>
    ));
    return (
        <div className="groupLabels" ref={row} title={groups.join(', ')}>
            <span className="visuallyHidden">Группы с доступом</span>
            {names.slice(0, visible)}
            {hidden > 0 && <span>ещё {hidden}</span>}
            <div aria-hidden="true" className="groupMeasure" ref={labels}>
                {names}
            </div>
            <span aria-hidden="true" className="groupMeasure" ref={counter} />
        </div>
    );
}
