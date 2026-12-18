import React, {lazy, Suspense, useId, useState} from 'react';
import {Button, Card, Dialog, Icon, Label, Text} from '@gravity-ui/uikit';
import {ArrowsExpand, ChevronDown, Code} from '@gravity-ui/icons';
import MarkdownContent from './MarkdownContent';
import {ReviewPanel} from './ReviewLayout';
import {programChecks} from './submissionReview';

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

function TestReport({cases, mode}) {
    const passed = cases.filter((test) => test.passed).length;
    return (
        <div className="reviewCases">
            <Text variant="subheader-1">
                Пройдено тест-кейсов: {passed} из {cases.length}
            </Text>
            {cases.map((test, i) => (
                <details key={test.id} className="reviewCase" open={test.passed === false}>
                    <summary>
                        <Text variant="subheader-1">Тест-кейс {i + 1}</Text>
                        <Label
                            theme={
                                test.passed == null ? 'unknown' : test.passed ? 'success' : 'danger'
                            }
                        >
                            {test.passed == null
                                ? 'Нет данных'
                                : test.passed
                                  ? 'Пройден'
                                  : 'Не пройден'}
                        </Label>
                        <Icon data={ChevronDown} />
                    </summary>
                    <div className="reviewExample">
                        {mode === 'unit' ? (
                            <ExampleValue label="Код проверки" value={test.code} />
                        ) : (
                            <>
                                <ExampleValue label="Входные данные" value={test.input} />
                                <ExampleValue label="Ожидаемый вывод" value={test.output} />
                            </>
                        )}
                        <ExampleValue label="Фактический результат" value={test.actual} />
                    </div>
                </details>
            ))}
        </div>
    );
}

export function Verification({item, attempt, showCases = true}) {
    const {stages, cases, initialStage} = programChecks(item, attempt);
    const [stageId, setStageId] = useState(initialStage.id);
    const stage = stages.find((s) => s.id === stageId);
    const diagnostic = attempt.commands
        ?.filter((c) => /^(g\+\+|clang\+\+|cmake|make)(\s|$)/.test(c.command))
        .map((c) => c.result)
        .filter(Boolean)
        .join('\n');
    return (
        <ReviewPanel title="Цепочка проверки">
            <div className="reviewStages" role="group" aria-label="Этапы проверки">
                {stages.map(({id, title, status}, i) => (
                    <Button
                        view="outlined"
                        key={id}
                        selected={stageId === id}
                        onClick={() => setStageId(id)}
                    >
                        <span className="reviewStageContent">
                            <Text variant="body-1">
                                {i + 1}. {title}
                            </Text>
                            <Label
                                theme={
                                    status === 'Ошибка'
                                        ? 'danger'
                                        : status === 'Успешно'
                                          ? 'success'
                                          : 'unknown'
                                }
                            >
                                {status}
                            </Label>
                        </span>
                    </Button>
                ))}
            </div>
            {stage.id === 'compile' && stage.status === 'Ошибка' && (
                <pre className="reviewDiagnostic">
                    {diagnostic || 'Сообщения компилятора не сохранены.'}
                </pre>
            )}
            {stage.id === 'tests' &&
                stage.status === 'Ошибка' &&
                (showCases ? (
                    <TestReport cases={cases} mode={item.mode} />
                ) : (
                    <Text color="secondary">Подробности проверки скрыты.</Text>
                ))}
            {stage.status === 'Нет данных' && (
                <Text color="secondary">Для этой посылки отчёт не сохранён.</Text>
            )}
        </ReviewPanel>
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

export function ProgramReview({item, attempt}) {
    const example = item.mode !== 'unit' && item.mode !== 'none' && item.cases?.[0];
    return (
        <>
            <ProgramStatement item={item} example={example} />
            <SourceViewer sources={attempt.draft?.sources} />
            <Verification item={item} attempt={attempt} />
        </>
    );
}
