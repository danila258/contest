import {SearchableSelect} from './SearchInput';
import React from 'react';
import {Select} from '@gravity-ui/uikit';

// Overlay the labels in one grid cell so the browser sizes it using the widest text.
export function OptionWidthSelect({options, ...props}) {
    const Control = props.filterable ? SearchableSelect : Select;
    return (
        <span className="optionWidthSelect">
            {options.map(({value, content}) => (
                <span className="optionWidthLabel" key={value} aria-hidden="true">
                    {content}
                </span>
            ))}
            <Control {...props} options={options} width="max" />
        </span>
    );
}
