import React, {useEffect, useState} from 'react';
import {Button, Card, ClipboardButton, Dialog, Text} from '@gravity-ui/uikit';
import {ValidatedTextInput} from './ValidatedTextInput';
import {integerError} from './formValidation';
import {api} from './api';
import {formatWorkDate} from './WorkSummary';

export function ApiKeys() {
    const [keys, setKeys] = useState([]),
        [name, setName] = useState(''),
        [days, setDays] = useState('30'),
        [secret, setSecret] = useState(''),
        [remove, setRemove] = useState(null),
        [error, setError] = useState(''),
        [saving, setSaving] = useState(false);
    const limits = {required: true, min: 1, max: 30};
    useEffect(() => {
        let active = true;
        function load() {
            api('/agent-keys')
                .then((rows) => {
                    if (active) setKeys(rows);
                })
                .catch((e) => setError(e.message));
        }
        load();
        window.addEventListener('focus', load);
        return () => {
            active = false;
            window.removeEventListener('focus', load);
        };
    }, []);
    async function change(key) {
        if (saving) return;
        setError('');
        setSaving(true);
        try {
            if (key) {
                await api('/agent-keys/' + key.id, 'DELETE');
                setRemove(null);
                setSecret('');
                setKeys(await api('/agent-keys'));
            } else {
                const {token, ...issued} = await api('/agent-keys', 'POST', {
                    name: name.trim(),
                    days: Number(days),
                });
                setSecret(token);
                setName('');
                setKeys((old) => [issued, ...old]);
            }
        } catch (e) {
            setError(e.message);
            setRemove(null);
        } finally {
            setSaving(false);
        }
    }
    return (
        <article className="bankPage apiKeys">
            <h1>Ключи API</h1>
            <p>
                Агент получает ваши права преподавателя и может напрямую менять учебные материалы,
                доступ и результаты студентов.
            </p>
            <form
                className="assignmentControls"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (!secret && name.trim() && !integerError(days, limits)) change();
                }}
            >
                <ValidatedTextInput
                    label="Название"
                    value={name}
                    onUpdate={setName}
                    controlProps={{required: true, maxLength: 250, 'aria-label': 'Название ключа'}}
                />
                <ValidatedTextInput
                    label="Срок в днях (1–30)"
                    type="number"
                    value={days}
                    onUpdate={setDays}
                    controlProps={{...limits, 'aria-label': 'Срок в днях'}}
                />
                <Button view="action" type="submit" disabled={saving || !!secret}>
                    Создать ключ
                </Button>
            </form>
            {error && (
                <Text role="alert" color="danger">
                    {error}
                </Text>
            )}
            {secret && (
                <Card className="reviewPanelBody" view="outlined">
                    <p>Скопируйте ключ сейчас. Повторно посмотреть его нельзя.</p>
                    <code style={{overflowWrap: 'anywhere'}}>{secret}</code>
                    <ClipboardButton text={secret} aria-label="Скопировать ключ" />
                    <Button onClick={() => setSecret('')}>Готово</Button>
                </Card>
            )}
            {keys.map((key) => {
                const state = key.revoked
                    ? 'Отозван'
                    : Date.parse(key.expires) <= Date.now()
                      ? 'Истёк'
                      : 'Активен';
                return (
                    <Card className="reviewPanelBody" view="outlined" key={key.id}>
                        <Text variant="subheader-2">
                            {key.name} · {state}
                        </Text>
                        <p>
                            Создан {formatWorkDate(key.created)} · Действует до{' '}
                            {formatWorkDate(key.expires)} (МСК)
                        </p>
                        {state === 'Активен' && (
                            <Button onClick={() => setRemove(key)}>Отозвать</Button>
                        )}
                    </Card>
                );
            })}
            <Dialog open={!!remove} hasCloseButton={false} onClose={() => setRemove(null)}>
                <Dialog.Header caption="Отозвать ключ?" />
                <Dialog.Body>Агент потеряет доступ по ключу «{remove?.name}».</Dialog.Body>
                <Dialog.Footer
                    textButtonApply="Отозвать"
                    textButtonCancel="Отмена"
                    propsButtonCancel={{view: 'normal'}}
                    onClickButtonCancel={() => setRemove(null)}
                    onClickButtonApply={() => change(remove)}
                />
            </Dialog>
        </article>
    );
}
