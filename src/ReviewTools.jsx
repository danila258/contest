import React, {useState} from 'react';
import {Button, Dialog, Text, TextInput} from '@gravity-ui/uikit';
import {api} from './api';
import {formatWorkDate} from './WorkSummary';
export function ReviewTools({row, index, events, reload, onComment}) {
    const [dialog, setDialog] = useState(''),
        [value, setValue] = useState(''),
        [error, setError] = useState('');
    const [granting, setGranting] = useState(false);
    const deadline = Date.parse(value + ':00+03:00');
    const valid = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value) && deadline > Date.now();
    const close = () => {
        setDialog('');
        setError('');
        setValue('');
    };
    async function grant() {
        if (granting || !valid || deadline <= Date.now()) return;
        setGranting(true);
        try {
            await api('/reviews/' + row.start + '/extra/' + index, 'POST', {
                deadline: new Date(deadline).toISOString(),
            });
            close();
            await reload();
        } catch (e) {
            setError(e.message);
        } finally {
            setGranting(false);
        }
    }
    return (
        <div className="reviewFeedback">
            <p>
                {row.submittedAt
                    ? 'Последняя отправка · ' + formatWorkDate(row.submittedAt)
                    : 'Работа ещё не сдана'}{' '}
                · Посылок: {row.attempts} · Зачтено заданий:{' '}
                {row.activities.filter((a) => a.passed).length} из {row.activities.length}
                {row.activities.some((a) => a.item.kind === 'program') &&
                    row.start &&
                    ' · Скомпилировано задач: ' + row.compiled}
            </p>
            {row.start && (
                <div className="assignmentControls">
                    <Button onClick={() => setDialog('events')}>События ({events.length})</Button>
                    <Button onClick={() => setDialog('extra')}>Дать дополнительную попытку</Button>
                    <Button disabled={row.state === 'checking'} onClick={onComment}>
                        Оставить комментарий
                    </Button>
                </div>
            )}
            {row.grants
                ?.filter((g) => g.pos === index && !g.used)
                .map((g, i) => (
                    <p key={i}>Дополнительная попытка до {formatWorkDate(g.deadline)}</p>
                ))}
            <Dialog open={dialog === 'events'} onClose={close}>
                <Dialog.Header caption="События" />
                <Dialog.Body>
                    {!events.length && 'Событий пока нет.'}
                    {events.map((event, i) => (
                        <p key={i}>
                            {formatWorkDate(event.created)} · Задание{' '}
                            {1 + row.attemptRecords.find((a) => a.id === event.attempt)?.pos} ·{' '}
                            {
                                {paste: 'Вставка', tab: 'Смена вкладки', window: 'Смена окна'}[
                                    event.kind
                                ]
                            }
                        </p>
                    ))}
                </Dialog.Body>
            </Dialog>
            <Dialog open={dialog === 'extra'} hasCloseButton={false} onClose={close}>
                <Dialog.Header caption="Дополнительная попытка" />
                <Dialog.Body>
                    <p>{row.activities[index]?.item.title}</p>
                    <TextInput
                        type="datetime-local"
                        label="Срок по Москве"
                        value={value}
                        onUpdate={setValue}
                        validationState={value && !valid ? 'invalid' : undefined}
                        errorMessage={value && !valid ? 'Укажите будущий срок.' : undefined}
                    />
                    {error && (
                        <Text color="danger" role="alert">
                            {error}
                        </Text>
                    )}
                </Dialog.Body>
                <Dialog.Footer
                    textButtonApply="Выдать"
                    textButtonCancel="Отмена"
                    propsButtonCancel={{view: 'normal'}}
                    propsButtonApply={{disabled: !valid || granting}}
                    onClickButtonApply={grant}
                    onClickButtonCancel={close}
                />
            </Dialog>
        </div>
    );
}
