import React, {lazy, Suspense, useId, useState} from 'react';
import {Button, Card, Dialog, Icon, Text} from '@gravity-ui/uikit';
import {ArrowsExpand, Code} from '@gravity-ui/icons';
import MarkdownContent from './MarkdownContent';
import {ReviewPanel} from './ReviewLayout';

const CodeEditor = lazy(() => import('./CodeEditor'));

function ExampleValue({label, value}) {
    return (
        <div>
            <Text variant="body-1" color="secondary">
                {label}
            </Text>
            <pre>{value ?? 'Нет данных'}</pre>
        </div>
    );
}

export function SourceViewer({sources = {}, onEdit, toolbar}) {
    const codeId = useId();
    const [expanded, setExpanded] = useState(false);
    const files = Object.keys(sources);
    const [openFile, setOpenFile] = useState(files.includes('main.cpp') ? 'main.cpp' : files[0]);
    if (!files.length)
        return (
            <Card view="outlined" className="reviewEmpty">
                Исходные файлы не сохранены
            </Card>
        );
    const viewer = openFile && (
        <Suspense fallback={<p role="status">Загрузка кода…</p>}>
            <CodeEditor
                key={openFile}
                initialValue={sources[openFile]}
                filename={openFile}
                readOnly={!onEdit}
                onChange={onEdit && ((value) => onEdit(openFile, value))}
            />
        </Suspense>
    );
    return (
        <Card view="outlined" className="reviewSource">
            {toolbar}
            <div className="reviewFileBar">
                <div className="reviewFiles" role="group" aria-label="Исходные файлы">
                    {files.map((name) => (
                        <Button
                            key={name}
                            view="outlined"
                            selected={name === openFile}
                            aria-controls={codeId}
                            title={name}
                            onClick={() => setOpenFile(name === openFile ? null : name)}
                        >
                            <Button.Icon>
                                <Icon data={Code} size={14} />
                            </Button.Icon>
                            {name}
                        </Button>
                    ))}
                </div>
                <Button
                    view="flat"
                    disabled={!openFile}
                    aria-label="Развернуть код"
                    title="Развернуть код"
                    onClick={() => setExpanded(true)}
                >
                    <Button.Icon>
                        <Icon data={ArrowsExpand} />
                    </Button.Icon>
                </Button>
            </div>
            <div id={codeId}>{!expanded && viewer}</div>
            <Dialog
                open={expanded}
                onClose={() => setExpanded(false)}
                hasCloseButton
                aria-label="Исходный код"
            >
                <Dialog.Header caption={openFile} />
                <Dialog.Body>
                    <div className="reviewExpandedCode">{expanded && viewer}</div>
                </Dialog.Body>
            </Dialog>
        </Card>
    );
}

export function ProgramStatement({item, example}) {
    return (
        <ReviewPanel title={item.title}>
            <div className="reviewStatement">
                <MarkdownContent source={item.prompt || 'Условие не сохранено.'} />
                {example && (
                    <div className="reviewExample">
                        <ExampleValue label="Пример ввода" value={example.input} />
                        <ExampleValue label="Ожидаемый вывод" value={example.output} />
                    </div>
                )}
            </div>
        </ReviewPanel>
    );
}
