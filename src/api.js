const key = 'contest.session';
export const session = () => sessionStorage.getItem(key);
export function clearSession() {
    sessionStorage.removeItem(key);
    window.dispatchEvent(new Event('session-ended'));
}
export async function api(path, method = 'GET', body, options = {}) {
    const token = path === '/auth/login' ? null : session();
    let response;
    try {
        response = await fetch('/api/v1' + path, {
            method,
            headers: {
                ...(token && {Authorization: 'Bearer ' + token}),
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
    if (response.status === 401 && token && token === session()) clearSession();
    if (!response.ok || data === undefined) {
        const fallback = {
            401: token ? 'Сеанс истёк. Войдите снова.' : 'Неверный логин или пароль.',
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
export async function login(login, password) {
    const {token} = await api('/auth/login', 'POST', {login, password});
    sessionStorage.setItem(key, token);
    return api('/auth/me');
}
