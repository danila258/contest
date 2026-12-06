import React, {useEffect, useId, useState} from 'react';
import {configure, MarkdownEditorView, useMarkdownEditor} from '@gravity-ui/markdown-editor';
import {Text} from '@gravity-ui/uikit';
import MarkdownContent from './MarkdownContent';

configure({lang: 'ru'});

export default function MarkdownField({
    label,
    value,
    onChange,
    required = false,
    submitted = false,
    placeholder = 'Начните писать здесь…',
}) {
    const [touched, setTouched] = useState(false);
    const errorId = useId();
    const invalid = required && (touched || submitted) && !value.trim();
    const editor = useMarkdownEditor({
        preset: 'commonmark',
        initial: {markup: value, mode: 'markup'},
        md: {html: false, breaks: true},
        markupConfig: {
            placeholder,
            renderPreview: ({getValue}) => <MarkdownContent source={getValue()} />,
        },
    });
    useEffect(() => {
        const change = () => {
            setTouched(true);
            onChange(editor.getValue());
        };
        editor.on('change', change);
        return () => editor.off('change', change);
    }, [editor, onChange]);
    return (
        <div className="markdownFieldGroup">
            <fieldset
                className="markdownField"
                aria-invalid={invalid || undefined}
                aria-describedby={invalid ? errorId : undefined}
                onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget)) setTouched(true);
                }}
            >
                <legend>{label}</legend>
                <MarkdownEditorView editor={editor} stickyToolbar={false} settingsVisible={false} />
            </fieldset>
            {invalid && (
                <Text id={errorId} variant="body-1" color="danger" role="alert">
                    Заполните это поле.
                </Text>
            )}
        </div>
    );
}
