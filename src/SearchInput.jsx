import React from 'react';
import {Magnifier} from '@gravity-ui/icons';
import {Icon, Select, TextInput} from '@gravity-ui/uikit';

export function SearchInput(props) {
    return (
        <TextInput
            {...props}
            startContent={
                <span aria-hidden="true" className="searchIcon">
                    <Icon data={Magnifier} size={16} />
                </span>
            }
        />
    );
}

export function SearchableSelect(props) {
    return (
        <Select
            {...props}
            filterable
            renderFilter={({ref, style, inputProps}) => {
                const {value, placeholder, onChange, onKeyDown, ...controlProps} = inputProps;
                return (
                    <div style={style} className="searchFilter">
                        <SearchInput
                            size={props.size}
                            controlRef={ref}
                            controlProps={controlProps}
                            value={value}
                            placeholder={placeholder}
                            onChange={onChange}
                            onKeyDown={onKeyDown}
                        />
                    </div>
                );
            }}
        />
    );
}
