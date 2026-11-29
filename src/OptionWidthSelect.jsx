import React from 'react';
import {Select} from '@gravity-ui/uikit';

// Overlay the labels in one grid cell so the browser sizes it using the widest text.
export function OptionWidthSelect({options, ...props}) {
    return (
        <span className="optionWidthSelect">
            {options.map(({value, content}) => (
                <span className="optionWidthLabel" key={value} aria-hidden="true">
                    {content}
                </span>
            ))}
            <Select {...props} options={options} width="max" />
        </span>
    );
}
