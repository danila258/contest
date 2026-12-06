import React from 'react';
import {Label, Text} from '@gravity-ui/uikit';
import {useVisibleLabels} from './useVisibleLabels';

export function WorkLabels({works}) {
    const {row, labels, counter, limit} = useVisibleLabels(works);
    if (!works.length) return <Text color="secondary">Не прикреплено</Text>;
    const hidden = works.length - limit;
    const badges = works.map((work) => (
        <Label key={work.id} size="s">
            {work.title}
        </Label>
    ));
    return (
        <div className="groupLabels workLabels" ref={row}>
            {badges.slice(0, limit)}
            {hidden > 0 && (
                <Text variant="body-1" color="primary">
                    ещё {hidden}
                </Text>
            )}
            <div aria-hidden="true" className="groupMeasure" ref={labels}>
                {badges}
            </div>
            <span aria-hidden="true" className="groupMeasure">
                <Text ref={counter} variant="body-1" />
            </span>
        </div>
    );
}
