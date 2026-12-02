import React, {useEffect, useReducer, useRef} from 'react';
import {Button, Card, Text} from '@gravity-ui/uikit';
import {elapsedTime, idleMeter, updateMeter} from './interviewMeterState.js';
import './interviewMeter.css';

export default function InterviewMeter() {
    const root = useRef(null);
    const [meter, dispatch] = useReducer(updateMeter, idleMeter);
    const [, refresh] = useReducer((tick) => tick + 1, 0);
    useEffect(() => {
        if (meter.phase !== 'running') return undefined;
        function count(event) {
            if (
                event.isTrusted &&
                event.detail > 0 &&
                !event.composedPath().includes(root.current)
            ) {
                dispatch({type: 'click'});
            }
        }
        document.addEventListener('click', count, true);
        const timer = window.setInterval(refresh, 250);
        return () => {
            document.removeEventListener('click', count, true);
            window.clearInterval(timer);
        };
    }, [meter.phase]);

    const seconds = Math.floor(elapsedTime(meter, performance.now()) / 1000);
    const time = [Math.floor(seconds / 60), seconds % 60]
        .map((n) => String(n).padStart(2, '0'))
        .join(':');
    const action = (type) => dispatch({type, now: performance.now()});
    return (
        <aside ref={root} className="interviewMeter" aria-label="Замер интервью">
            <Card view="raised" className="interviewMeterPanel">
                <div className="interviewMeterRow">
                    <Text>Клики: {meter.clicks}</Text>
                    <Text>Время: {time}</Text>
                </div>
                <div className="interviewMeterRow">
                    {meter.phase === 'paused' && (
                        <Button size="s" onClick={() => action('reset')}>
                            Сброс
                        </Button>
                    )}
                    <Button
                        size="s"
                        onClick={() => action(meter.phase === 'running' ? 'pause' : 'run')}
                    >
                        {
                            {idle: 'Запустить проверку', running: 'Пауза', paused: 'Продолжить'}[
                                meter.phase
                            ]
                        }
                    </Button>
                </div>
            </Card>
        </aside>
    );
}
