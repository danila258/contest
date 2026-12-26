import React, {useEffect, useState} from 'react';
import {Button, Text} from '@gravity-ui/uikit';
import {api} from './api';

function stageLabel(name) {
    const [kind, number] = name.split(' ');
    return [
        {
            compile: 'Компиляция',
            test: 'Тест',
            sanitize: 'Сборка с санитайзерами',
            format: 'Форматирование',
            static: 'Статический анализ',
            dynamic: 'Динамический анализ',
        }[kind] ?? kind,
        number,
    ]
        .filter(Boolean)
        .join(' ');
}

export function verdict(row) {
    if (row.passed != null) return row.passed ? 'Успешно' : 'Не пройдено';
    return (
        {
            queued: 'В очереди',
            compiling: 'Компиляция',
            checking: 'Проверка',
            infrastructure_error: 'Ошибка инфраструктуры. Ожидается повтор.',
        }[row.status] ?? 'Ожидает проверки'
    );
}
export function JudgeResult({id, children}) {
    const [result, setResult] = useState(null),
        [error, setError] = useState('');
    useEffect(() => {
        let stopped = false,
            timer;
        async function poll() {
            try {
                const row = await api('/submissions/' + id);
                if (stopped) return;
                setError('');
                setResult(row);
                if (row.passed != null) return;
            } catch (e) {
                if (stopped) return;
                setError(e.message);
            }
            timer = setTimeout(poll, 2500);
        }
        poll();
        return () => {
            stopped = true;
            clearTimeout(timer);
        };
    }, [id]);
    function download() {
        const url = URL.createObjectURL(
            new Blob([JSON.stringify(result, null, 2)], {type: 'application/json'}),
        );
        const link = document.createElement('a');
        link.href = url;
        link.download = 'result-' + id + '.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    if (result?.id !== id) return <Text role="status">{error || 'Загрузка результата…'}</Text>;
    return (
        <div className="reviewPanelBody">
            {error && (
                <Text role="alert" color="danger">
                    {error}
                </Text>
            )}
            {children?.(result)}
            <Text role="status">{verdict(result)}</Text>
            {result.stages.map(({name, verdict, log, message, severity}, i) => (
                <details key={i} open={verdict !== 'ok' || result.mode === 'run'}>
                    <summary>
                        {stageLabel(name)} ·{' '}
                        {verdict === 'ok' ? 'Пройден' : message || 'Не пройден (' + verdict + ')'}
                        {(severity ?? log?.severity) === 'warn' ? ' · Замечание' : ''}
                    </summary>
                    {['stderr', 'stdout', 'expected'].map(
                        (field) =>
                            log?.[field] != null && (
                                <pre key={field} className="reviewDiagnostic">
                                    {field.toUpperCase()} {'\n'}
                                    {log[field]}
                                </pre>
                            ),
                    )}
                </details>
            ))}
            <div>
                <Button onClick={download}>Скачать журнал</Button>
            </div>
        </div>
    );
}

export function ReferenceCheck({id}) {
    const [job, setJob] = useState(''),
        [error, setError] = useState('');
    return (
        <div>
            <Button
                onClick={async () => {
                    try {
                        setError('');
                        setJob((await api('/tasks/' + id + '/reference', 'POST')).id);
                    } catch (e) {
                        setError(e.message);
                    }
                }}
            >
                Проверить эталон
            </Button>
            {error && <Text role="alert">{error}</Text>}
            {job && <JudgeResult id={job} />}
        </div>
    );
}
