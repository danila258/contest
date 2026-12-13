import React from 'react';
import {Button, DropdownMenu, useViewportSize} from '@gravity-ui/uikit';

export function WorkHeaderActions({onEdit, onCopy, editBlocked}) {
    const {width} = useViewportSize();
    const actions = [
        {text: 'Редактировать', action: onEdit, disabled: Boolean(editBlocked)},
        {text: 'Копировать', action: onCopy},
    ];
    return (
        <div className="workHeaderActions">
            {width <= 760 ? (
                <DropdownMenu
                    defaultSwitcherProps={{
                        'aria-label': 'Действия с работой',
                        'aria-haspopup': 'menu',
                    }}
                    items={actions}
                />
            ) : (
                actions.map(({text, action, disabled}) => (
                    <Button key={text} view="outlined" disabled={disabled} onClick={action}>
                        {text}
                    </Button>
                ))
            )}
        </div>
    );
}
