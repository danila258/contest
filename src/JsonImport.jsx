import React, {useMemo, useRef, useState} from 'react';
import {Button, Dialog, HelpMark} from '@gravity-ui/uikit';

import {importSchemaDownload} from './importSchemaDownload.js';

const importHelp = {
    subjects: 'Можно загрузить несколько предметов одним JSON-файлом',
    works: 'Можно загрузить практические работы одним JSON-файлом',
    assessments: 'Можно загрузить зачёты и экзамены одним JSON-файлом',
    work: 'Можно заполнить форму одной практической работы из JSON-файла',
    assessment: 'Можно заполнить форму одного зачёта или экзамена из JSON-файла',
    tasks: 'Можно добавить в банк задачи по программированию и теоретические вопросы одним JSON-файлом',
    activities: 'Можно добавить в работу задачи и тесты одним JSON-файлом',
    quiz: 'Можно загрузить один тест из JSON-файла вместо текущего',
    program: 'Можно загрузить одну задачу из JSON-файла вместо текущей',
};

export function JsonImport({schema, onImport, successMessage, importLabel = 'Импортировать JSON'}) {
    const download = useMemo(() => importSchemaDownload(schema), [schema]);
    const trigger = useRef(null);
    const input = useRef(null);
    const [message, setMessage] = useState(null);
    const [failure, setFailure] = useState(null);
    const closeError = () => setFailure(null);
    const [loading, setLoading] = useState(false);
    async function upload(event) {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file) return;
        setLoading(true);
        setMessage(null);
        try {
            const data = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
            const count = onImport(data);
            setMessage(successMessage ?? `Добавлено записей: ${count}.`);
        } catch (error) {
            setFailure({file: file.name, detail: error.message});
        } finally {
            setLoading(false);
        }
    }
    return (
        <>
            <div className="assignmentControls">
                <Button href={download.href} extraProps={{download: download.filename}}>
                    Скачать JSON-схему
                </Button>
                <Button ref={trigger} loading={loading} onClick={() => input.current.click()}>
                    {importLabel}
                </Button>
                <HelpMark className="jsonImportHelpMark" aria-label="Как работает импорт JSON">
                    <div className="jsonImportHelp">
                        <p>{importHelp[schema]}:</p>
                        <ol>
                            <li>Скачайте JSON-схему.</li>
                            <li>
                                Передайте схему и материалы ИИ. Попросите его подготовить JSON-файл
                                по этой схеме.
                            </li>
                            <li>Проверьте содержание файла и импортируйте его.</li>
                        </ol>
                    </div>
                </HelpMark>
                <input
                    ref={input}
                    hidden
                    type="file"
                    accept=".json,application/json"
                    onChange={upload}
                />
            </div>
            {message && <p role="status">{message}</p>}
            <Dialog
                open={Boolean(failure)}
                onClose={closeError}
                aria-label="Ошибка импорта JSON"
                maxWidth="s"
                fullWidth
                hasCloseButton={false}
                initialFocus="apply"
                returnFocus={trigger}
            >
                <Dialog.Header caption="Ошибка импорта JSON" />
                <Dialog.Body className="importErrorBody">
                    <p>Файл «{failure?.file}»</p>
                    <p>{failure?.detail}</p>
                </Dialog.Body>
                <Dialog.Footer textButtonApply="Закрыть" onClickButtonApply={closeError} />
            </Dialog>
        </>
    );
}
