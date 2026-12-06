import React, {useMemo, useRef, useState} from 'react';
import {Button, Dialog, HelpMark} from '@gravity-ui/uikit';

import {parseImportYaml} from './importYaml.js';
import {importSchemaDownload} from './importSchemaDownload.js';

const importHelp = {
    subjects: 'Можно загрузить несколько предметов одним YAML-файлом',
    works: 'Можно загрузить практические работы одним YAML-файлом',
    assessments: 'Можно загрузить зачёты и экзамены одним YAML-файлом',
    work: 'Можно заполнить форму одной практической работы из YAML-файла',
    assessment: 'Можно заполнить форму одного зачёта или экзамена из YAML-файла',
    tasks: 'Можно добавить в банк задачи по программированию и теоретические вопросы одним YAML-файлом',
    activities: 'Можно добавить в работу задачи и тесты одним YAML-файлом',
    quiz: 'Можно загрузить один тест из YAML-файла вместо текущего',
    program: 'Можно загрузить одну задачу из YAML-файла вместо текущей',
};

export function YamlImport({schema, onImport, successMessage, importLabel = 'Импортировать YAML'}) {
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
            const data = parseImportYaml(await file.text());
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
                    Скачать YAML-схему
                </Button>
                <Button ref={trigger} loading={loading} onClick={() => input.current.click()}>
                    {importLabel}
                </Button>
                <HelpMark className="jsonImportHelpMark" aria-label="Как работает импорт YAML">
                    <div className="jsonImportHelp">
                        <p>{importHelp[schema]}:</p>
                        <ol>
                            <li>Скачайте YAML-схему.</li>
                            <li>
                                Передайте ИИ схему и ваши материалы. Попросите его подготовить
                                YAML-файл по этой схеме.
                            </li>
                            <li>Проверьте содержание файла и импортируйте его.</li>
                        </ol>
                        {schema === 'subjects' && (
                            <p>
                                После импорта выберите группы, студентов и преподавателей в
                                настройках предмета.
                            </p>
                        )}
                    </div>
                </HelpMark>
                <input
                    ref={input}
                    hidden
                    type="file"
                    accept=".yaml,.yml,application/yaml,text/yaml"
                    onChange={upload}
                />
            </div>
            {message && <p role="status">{message}</p>}
            <Dialog
                open={Boolean(failure)}
                onClose={closeError}
                aria-label="Ошибка импорта YAML"
                maxWidth="s"
                fullWidth
                hasCloseButton={false}
                initialFocus="apply"
                returnFocus={trigger}
            >
                <Dialog.Header caption="Ошибка импорта YAML" />
                <Dialog.Body className="importErrorBody">
                    <p>Файл «{failure?.file}»</p>
                    <p>{failure?.detail}</p>
                </Dialog.Body>
                <Dialog.Footer textButtonApply="Закрыть" onClickButtonApply={closeError} />
            </Dialog>
        </>
    );
}
