import {ValidatedTextInput} from './ValidatedTextInput';
import React, {useState} from 'react';
import {FormRow} from '@gravity-ui/components';
import {Button, Card, Text} from '@gravity-ui/uikit';

export function LoginPage({onLogin, message}) {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState(false);

    const [saving, setSaving] = useState(false);
    async function submit(e) {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        try {
            await onLogin(username.trim(), password);
        } catch (e) {
            setError(e.message);
        } finally {
            setSaving(false);
        }
    }
    return (
        <main className="loginPage">
            <Card className="loginCard" view="raised">
                <Text variant="subheader-2" color="secondary">
                    Контест
                </Text>
                <form onSubmit={submit} onChange={() => setError(false)}>
                    <FormRow direction="column" label="Логин" fieldId="login-name">
                        <ValidatedTextInput
                            id="login-name"
                            name="username"
                            value={username}
                            onUpdate={setUsername}
                            autoComplete="username"
                            controlProps={{required: true}}
                            size="l"
                        />
                    </FormRow>
                    <FormRow direction="column" label="Пароль" fieldId="login-password">
                        <ValidatedTextInput
                            id="login-password"
                            name="password"
                            type="password"
                            value={password}
                            onUpdate={setPassword}
                            autoComplete="current-password"
                            controlProps={{required: true}}
                            size="l"
                        />
                    </FormRow>
                    {(error || message) && (
                        <div role="alert">
                            <Text color="danger">{error || message}</Text>
                        </div>
                    )}
                    <Button loading={saving} type="submit" view="action" size="l">
                        Войти
                    </Button>
                </form>
            </Card>
        </main>
    );
}
