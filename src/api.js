// Only the non-secret session ID is kept in memory. The bearer secret stays HttpOnly.
let sessionId;
export function clearSession() {
    sessionId = undefined;
    window.dispatchEvent(new Event('session-ended'));
}
export async function api(path, method = 'GET', body, options = {}) {
    const current = sessionId;
    const signingIn = path === '/auth/login';
    let response;
    try {
        response = await fetch('/api/v1' + path, {
            method,
            headers: {
                'X-Contest-Session': signingIn ? 'login' : current || 'restore',
                ...(body !== undefined && {'Content-Type': 'application/json'}),
            },
            body: JSON.stringify(body),
            cache: 'no-store',
            ...options,
        });
    } catch {
        throw Error('Сервер недоступен. Проверьте соединение и повторите попытку.');
    }
    const data = await response.json().catch(() => undefined);
    if (response.status === 401 && current && current === sessionId) clearSession();
    if (!response.ok || data === undefined) {
        const fallback = {
            401: signingIn ? 'Неверный логин или пароль.' : 'Сеанс истёк. Войдите снова.',
            403: 'Нет доступа к этому действию.',
            409: 'Данные изменились. Обновите страницу.',
            422: 'Проверьте значения полей.',
        };
        const msg =
            response.status === 401
                ? fallback[401]
                : typeof data?.detail === 'string' && /[а-яё]/i.test(data.detail)
                  ? data.detail
                  : fallback[response.status];
        throw Object.assign(Error(msg || 'Не удалось получить ответ сервера. Повторите попытку.'), {
            status: response.status,
        });
    }
    return data;
}
export async function restoreSession() {
    const profile = await api('/auth/me');
    sessionId = profile.session;
    return profile;
}
export async function login(login, password) {
    await api('/auth/login', 'POST', {login, password});
    return restoreSession();
}
