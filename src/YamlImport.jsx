import React, {useMemo, useRef, useState} from 'react';
import {Button, Dialog, HelpMark} from '@gravity-ui/uikit';

import {parseImportYaml} from './importYaml.js';
import {importSchemaDownload} from './importSchemaDownload.js';

const importHelp = {
    theory: 'Можно загрузить один теоретический вопрос',
    subject: 'Можно заполнить форму одного предмета из YAML-файла',
    work: 'Можно заполнить форму одной практической работы из YAML-файла',
    assessment: 'Можно заполнить форму одного зачёта или экзамена из YAML-файла',
    quiz: 'Можно загрузить один тест из YAML-файла вместо текущего',
    program: 'Можно загрузить одну задачу из YAML-файла вместо текущей',
};

export function YamlImport({schema, onImport, importLabel = 'Импортировать YAML'}) {
    const download = useMemo(() => importSchemaDownload(schema), [schema]);
    const trigger = useRef(null);
    const input = useRef(null);
    const [result, setResult] = useState(null);
    const closeResult = () => setResult(null);
    const caption = result?.success ? 'Форма заполнена из файла.' : 'Ошибка импорта YAML.';
    const [loading, setLoading] = useState(false);
    async function upload(event) {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file) return;
        setLoading(true);
        try {
            const data = parseImportYaml(await file.text());
            onImport(data);
            setResult({success: true});
        } catch (error) {
            setResult({success: false, field: error.field, message: error.detail ?? error.message});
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
                            <li>Импортируйте полученный YAML.</li>
                            <li>
                                Проверьте заполненную форму.
                                {schema === 'subject' &&
                                    ' В настройках доступа к предмету выберите группы, студентов и преподавателей.'}
                            </li>
                        </ol>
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
            <Dialog
                open={Boolean(result)}
                onClose={closeResult}
                aria-label={caption}
                maxWidth="s"
                fullWidth
                hasCloseButton={false}
                initialFocus="apply"
                returnFocus={trigger}
            >
                <Dialog.Header caption={caption} />
                {result && !result.success && (
                    <Dialog.Body>
                        {result.field && (
                            <p className="importErrorField">
                                Поле: <code>{result.field}</code>
                            </p>
                        )}
                        <pre
                            className="importErrorDetail"
                            tabIndex={0}
                            role="region"
                            aria-label="Текст ошибки"
                        >
                            {result.message}
                        </pre>
                    </Dialog.Body>
                )}
                <Dialog.Footer textButtonApply="Закрыть" onClickButtonApply={closeResult} />
            </Dialog>
        </>
    );
}
