import React from 'react';
import {Button, Divider, Icon} from '@gravity-ui/uikit';
import {ArrowLeft} from '@gravity-ui/icons';

export function HeaderBackButton({action}) {
    return (
        <div className="headerBack">
            <Button view="flat" size="m" onClick={action.onClick}>
                <Button.Icon>
                    <Icon data={ArrowLeft} />
                </Button.Icon>
                {action.label}
            </Button>
            <Divider className="headerBackDivider" orientation="vertical" />
        </div>
    );
}
