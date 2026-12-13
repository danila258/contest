import React, {useLayoutEffect, useRef} from 'react';
import {Text, useCollapseChildren} from '@gravity-ui/uikit';

export function WorkLabels({works}) {
    if (!works.length) return <Text color="secondary">Не прикреплено</Text>;
    return <WorkTitles works={works} />;
}

function WorkTitles({works}) {
    const containerRef = useRef(null);
    const counterRef = useRef(null);
    const {visibleCount, recalculate} = useCollapseChildren({
        containerRef,
        preservedRefs: [counterRef],
        minCount: 1,
        maxCount: works.length,
        getChildWidth: (child) => child.scrollWidth,
    });
    const titles = works.map((work) => work.title).join('\n');
    useLayoutEffect(recalculate, [recalculate, titles]);

    const hidden = works.length - visibleCount;
    return (
        <div className="workLabels" ref={containerRef} title={titles}>
            {works.slice(0, visibleCount).map((work, index) => (
                <span key={work.id}>
                    {index > 0 && (
                        <span className="workSeparator" aria-hidden="true">
                            |
                        </span>
                    )}
                    {work.title}
                </span>
            ))}
            {hidden > 0 && (
                <Text ref={counterRef} className="workOverflow" color="secondary">
                    +{hidden}
                </Text>
            )}
        </div>
    );
}
