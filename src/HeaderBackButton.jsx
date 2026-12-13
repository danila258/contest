import React from 'react';
import {Button, Divider, Icon} from '@gravity-ui/uikit';
import {ArrowLeft} from '@gravity-ui/icons';

export function HeaderBackButton({action, iconOnly = false}) {
    return (
        <div className="headerBack">
            <Button
                view="flat"
                size="m"
                onClick={action.onClick}
                aria-label={action.label}
                title={iconOnly ? action.label : undefined}
            >
                <Button.Icon>
                    <Icon data={ArrowLeft} />
                </Button.Icon>
                {!iconOnly && action.label}
            </Button>
            <Divider className="headerBackDivider" orientation="vertical" />
        </div>
    );
}
