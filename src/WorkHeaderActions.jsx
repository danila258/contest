import React from 'react';
import {Button, DropdownMenu, Icon, useViewportSize} from '@gravity-ui/uikit';
import {Copy, Pencil} from '@gravity-ui/icons';

export function WorkHeaderActions({onEdit, onCopy, editBlocked, menuLabel = 'Действия с работой'}) {
    const {width} = useViewportSize();
    const actions = [
        {
            text: 'Редактировать',
            iconStart: <Icon data={Pencil} size={16} />,
            action: onEdit,
            disabled: Boolean(editBlocked),
        },
        {text: 'Копировать', iconStart: <Icon data={Copy} size={16} />, action: onCopy},
    ].filter((item) => item.action);
    if (!actions.length) return null;
    return (
        <div className="workHeaderActions">
            {width <= 760 ? (
                <DropdownMenu
                    defaultSwitcherProps={{
                        'aria-label': menuLabel,
                        'aria-haspopup': 'menu',
                    }}
                    items={actions}
                />
            ) : (
                actions.map(({text, iconStart, action, disabled}) => (
                    <Button key={text} view="outlined" disabled={disabled} onClick={action}>
                        <Button.Icon>{iconStart}</Button.Icon>
                        {text}
                    </Button>
                ))
            )}
        </div>
    );
}
