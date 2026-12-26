import React, {useEffect, useRef, useState} from 'react';
import {Button, Card, Dialog, Icon, Text, TextArea} from '@gravity-ui/uikit';
import {JudgeResult, verdict} from './JudgeResult';
import {ArrowRotateLeft, ChevronDown, ChevronUp, Play, Terminal} from '@gravity-ui/icons';
import {ProgramStatement, SourceViewer} from './ProgramReview';

function attemptTime(time) {
    return new Date(time).toLocaleString('ru-RU', {
        timeZone: 'Europe/Moscow',
        dateStyle: 'short',
        timeStyle: 'short',
    });
}

function Submissions({item, history}) {
    const [selected, select] = useState(history.length - 1);
    const attempt = history[selected];
    return (
        <div className="submissionHistory">
            <div className="submissionList">
                {history
                    .map((entry, i) => (
                        <Button
                            key={i}
                            view="outlined"
                            selected={selected === i}
                            onClick={() => select(i)}
                        >
                            №{i + 1} · {attemptTime(entry.created)} · {verdict(entry)}
                        </Button>
                    ))
                    .reverse()}
            </div>
            <div className="submissionSnapshot" key={selected}>
                <JudgeResult id={attempt.id}>
                    {(row) => <SourceViewer sources={row.payload.files} />}
                </JudgeResult>
            </div>
        </div>
    );
}

export function StudentProgram({item, draft, history, edit, submit, run, execute, busy}) {
    const [panel, setPanel] = useState(history.length ? 'history' : 'console');
    const [stdin, setStdin] = useState('');

    const consolePanel = useRef(null);
    const [collapsed, setCollapsed] = useState(false);
    function showPanel(name) {
        setPanel(name);
        setCollapsed(false);
    }
    const [resetting, setResetting] = useState(false);
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        if (history.length) {
            showPanel('history');
        }
    }, [history.length]);
    const toolbar = (
        <div className="studentEditorBar">
            <Icon data={Terminal} />
            <Text variant="subheader-2">C++</Text>
            <Button
                view="flat"
                title="Восстановить исходный код"
                aria-label="Восстановить исходный код"
                onClick={() => setResetting(true)}
            >
                <Button.Icon>
                    <Icon data={ArrowRotateLeft} />
                </Button.Icon>
            </Button>
            <Button
                onClick={() => {
                    showPanel('console');
                    execute(stdin);
                    requestAnimationFrame(() =>
                        consolePanel.current?.scrollIntoView({block: 'nearest'}),
                    );
                }}
            >
                <Button.Icon>
                    <Icon data={Play} />
                </Button.Icon>
                Запустить
            </Button>
            <Button disabled={busy} view="action" onClick={submit}>
                Отправить на проверку
            </Button>
        </div>
    );
    return (
        <>
            {item.prompt && <ProgramStatement item={item} />}
            {draft && (
                <SourceViewer
                    key={revision}
                    sources={draft.sources}
                    toolbar={toolbar}
                    onEdit={(file, code) =>
                        edit((d) => ({...d, sources: {...d.sources, [file]: code}}))
                    }
                />
            )}
            {draft && (
                <Dialog
                    open={resetting}
                    onClose={() => setResetting(false)}
                    hasCloseButton={false}
                    aria-label="Восстановить исходный код?"
                    initialFocus="cancel"
                    maxWidth="s"
                    fullWidth
                >
                    <Dialog.Header caption="Восстановить исходный код?" />
                    <Dialog.Body>
                        Изменения во всех файлах черновика будут потеряны. Отправленные решения
                        сохранятся.
                    </Dialog.Body>
                    <Dialog.Footer
                        textButtonCancel="Отмена"
                        propsButtonCancel={{view: 'normal'}}
                        textButtonApply="Восстановить"
                        onClickButtonCancel={() => setResetting(false)}
                        onClickButtonApply={() => {
                            edit((d) => ({...d, sources: d.starter}));
                            setRevision(revision + 1);
                            setResetting(false);
                        }}
                    />
                </Dialog>
            )}
            <section ref={consolePanel} aria-label="Консоль и посылки">
                <Card view="outlined" className="reviewPanel">
                    <div className="reviewTaskTabs reviewPanelHeading">
                        <Button
                            view="outlined"
                            selected={panel === 'console'}
                            onClick={() => showPanel('console')}
                        >
                            Консоль
                        </Button>
                        <Button
                            view="outlined"
                            selected={panel === 'history'}
                            onClick={() => showPanel('history')}
                        >
                            Посылки ({history.length})
                        </Button>
                        <Button
                            view="flat"
                            aria-label={collapsed ? 'Показать панель' : 'Скрыть панель'}
                            aria-expanded={!collapsed}
                            onClick={() => setCollapsed(!collapsed)}
                        >
                            <Button.Icon>
                                <Icon data={collapsed ? ChevronDown : ChevronUp} />
                            </Button.Icon>
                        </Button>
                    </div>
                    <div hidden={collapsed}>
                        <div className="reviewPanelBody">
                            {panel === 'console' ? (
                                <div className="studentConsole">
                                    <div>
                                        <Text variant="subheader-1">Входные данные (stdin)</Text>
                                        <TextArea
                                            controlProps={{'aria-label': 'Входные данные (stdin)'}}
                                            value={stdin}
                                            onUpdate={setStdin}
                                            minRows={4}
                                            maxRows={12}
                                            placeholder="Введите данные для main.cpp"
                                        />
                                    </div>
                                    <div>
                                        <Text variant="subheader-1">Вывод программы</Text>
                                        {run ? (
                                            <JudgeResult id={run} />
                                        ) : (
                                            <Text color="secondary">
                                                Здесь появится результат запуска.
                                            </Text>
                                        )}
                                    </div>
                                </div>
                            ) : history.length ? (
                                <Submissions key={history.length} item={item} history={history} />
                            ) : (
                                <Text color="secondary">Посылок пока нет.</Text>
                            )}
                        </div>
                    </div>
                </Card>
            </section>
        </>
    );
}
