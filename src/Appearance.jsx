import React, {createContext, useContext, useState} from 'react';
import {ThemeProvider, useTheme} from '@gravity-ui/uikit';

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

export function useThemeMenuItems() {
    const theme = useTheme();
    const changeTheme = useContext(ChangeTheme);
    return themeOptions.map(({value, content}) => ({
        text: content,
        selected: value === theme,
        extraProps: {role: 'menuitemradio', 'aria-checked': value === theme},
        action: () => changeTheme(value),
    }));
}
