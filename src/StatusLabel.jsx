import React from 'react';
import {Label} from '@gravity-ui/uikit';

const themes = {
    'В работе': 'info',
    Зачтено: 'success',
    Отправлено: 'info',
    'Ожидает проверки': 'info',
    'На доработке': 'info',
};

export function StatusLabel({status, textOnly = false}) {
    const theme = themes[status] ?? 'normal';
    return textOnly ? (
        <span className={`statusText-${theme}`}>{status}</span>
    ) : (
        <Label theme={theme}>{status}</Label>
    );
}
