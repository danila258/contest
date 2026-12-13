import React from 'react';
import {ChevronDown} from '@gravity-ui/icons';
import {Card, Icon, Text} from '@gravity-ui/uikit';
import {HeaderBackButton} from './HeaderBackButton';

export function ReviewHeader({back, breadcrumbs, title, children}) {
    return (
        <header className="resultsHeader">
            {back && <HeaderBackButton action={back} />}
            {breadcrumbs || (
                <Text as="h1" variant="subheader-3">
                    {title}
                </Text>
            )}
            {children && <div className="resultsActions">{children}</div>}
        </header>
    );
}

export function ReviewMetric({name, value, variant = 'header-2', detail}) {
    return (
        <Card view="outlined" className="reviewMetric">
            <Text variant="body-1" color="secondary">
                {name}
            </Text>
            <Text variant={variant}>{value}</Text>
            {detail && (
                <Text variant="caption-2" color="secondary">
                    {detail}
                </Text>
            )}
        </Card>
    );
}

export function ReviewPanel({title, badge, children}) {
    return (
        <Card view="outlined" className="reviewPanel">
            <details open>
                <summary className="reviewPanelHeading">
                    <Text variant="subheader-2">{title}</Text>
                    {badge}
                    <Icon data={ChevronDown} />
                </summary>
                <div className="reviewPanelBody">{children}</div>
            </details>
        </Card>
    );
}
