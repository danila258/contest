import React from 'react';
import {Button, Card, Icon, Text} from '@gravity-ui/uikit';
import {ArrowLeft, ChevronRight} from '@gravity-ui/icons';

export function ReviewHeader({back, context, onContextClick, title, children}) {
    return (
        <header className="resultsHeader">
            {back && (
                <Button
                    view="flat"
                    onClick={back.onClick}
                    aria-label={back.label}
                    title={back.label}
                >
                    <Button.Icon>
                        <Icon data={ArrowLeft} />
                    </Button.Icon>
                    {back.label}
                </Button>
            )}
            {context &&
                (onContextClick ? (
                    <Button view="flat" onClick={onContextClick}>
                        {context}
                    </Button>
                ) : (
                    <Text color="secondary">{context}</Text>
                ))}
            {context && <Icon data={ChevronRight} size={14} />}
            <Text as="h1" variant="subheader-3">
                {title}
            </Text>
            {children && <div className="resultsActions">{children}</div>}
        </header>
    );
}

export function ReviewMetric({name, value, color}) {
    return (
        <Card view="outlined" className="reviewMetric">
            <Text variant="body-1" color="secondary">
                {name}
            </Text>
            <Text variant="header-2" color={color}>
                {value}
            </Text>
        </Card>
    );
}
