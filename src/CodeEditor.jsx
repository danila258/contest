import React, {useEffect, useRef} from 'react';
import {useThemeType} from '@gravity-ui/uikit';
import {editor} from 'monaco-editor/editor/editor.api.js';
import 'monaco-editor/languages/definitions/cpp/register.js';
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker';

self.MonacoEnvironment = {getWorker: () => new EditorWorker()};

export default function CodeEditor({
    initialValue,
    onChange,
    filename = 'main.cpp',
    readOnly = false,
}) {
    const theme = useThemeType();
    const host = useRef(null);
    const initial = useRef(initialValue);
    const save = useRef(onChange);
    save.current = onChange;

    useEffect(() => {
        const instance = editor.create(host.current, {
            value: initial.current,
            language: 'cpp',
            readOnly,
            domReadOnly: readOnly,
            ariaLabel: `Редактор C++, ${filename}`,
            automaticLayout: true,
            minimap: {enabled: false},
            tabSize: 4,
            scrollBeyondLastLine: false,
            lineNumbersMinChars: 3,
            ...(readOnly && {
                padding: {top: 12, bottom: 12},
                lineHeight: 22,
                fontSize: 13,
                lineNumbersMinChars: 4,
                lineDecorationsWidth: 24,
                overviewRulerLanes: 0,
                overviewRulerBorder: false,
                hideCursorInOverviewRuler: true,
                folding: false,
                scrollbar: {alwaysConsumeMouseWheel: false},
                renderLineHighlight: 'none',
            }),
        });
        if (readOnly) {
            host.current.style.setProperty('--source-height', instance.getContentHeight() + 'px');
        }
        const listener = readOnly
            ? null
            : instance.onDidChangeModelContent(() => save.current(instance.getValue()));
        return () => {
            listener?.dispose();
            instance.dispose();
        };
    }, [filename, readOnly]);

    useEffect(() => {
        editor.setTheme(theme === 'dark' ? 'vs-dark' : 'vs');
    }, [theme, filename]);

    return <div className="code-editor" ref={host} />;
}
