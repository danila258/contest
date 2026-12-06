import React, {createContext, useContext, useState} from 'react';
import {Dialog, RadioGroup, ThemeProvider, useTheme} from '@gravity-ui/uikit';

const ChangeTheme = createContext(null);
const storageKey = 'practice.theme';

export function AppearanceProvider({children}) {
    const [theme, setTheme] = useState(() => {
        try {
            const saved = localStorage.getItem(storageKey);
            if (saved === 'light' || saved === 'dark') return saved;
        } catch {
            // Storage may be disabled by the browser.
        }
        return 'system';
    });
    function changeTheme(next) {
        setTheme(next);
        try {
            localStorage.setItem(storageKey, next);
        } catch {
            // The selected theme still applies for this session.
        }
    }
    return (
        <ThemeProvider theme={theme} lang="ru">
            <ChangeTheme.Provider value={changeTheme}>{children}</ChangeTheme.Provider>
        </ThemeProvider>
    );
}

const themeOptions = [
    {value: 'system', content: 'Системная'},
    {value: 'light', content: 'Светлая'},
    {value: 'dark', content: 'Тёмная'},
];

export function AppearanceSettings({open, onClose}) {
    const theme = useTheme();
    const changeTheme = useContext(ChangeTheme);
    return (
        <Dialog open={open} onClose={onClose} hasCloseButton aria-label="Тема оформления">
            <Dialog.Header caption="Тема оформления" />
            <Dialog.Body>
                <RadioGroup
                    aria-label="Тема оформления"
                    direction="vertical"
                    size="l"
                    value={theme}
                    options={themeOptions}
                    onUpdate={changeTheme}
                />
            </Dialog.Body>
        </Dialog>
    );
}
