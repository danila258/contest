import React from 'react';
import {Button, Icon} from '@gravity-ui/uikit';
import {Plus} from '@gravity-ui/icons';

export function CreateButton({children, creating = true, ...props}) {
    return (
        <Button {...props}>
            {creating && (
                <Button.Icon>
                    <Icon data={Plus} />
                </Button.Icon>
            )}
            {children}
        </Button>
    );
}
