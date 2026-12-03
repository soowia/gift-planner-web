import { normalizeServer } from './domain.js';

export const SERVER_STORAGE_KEY = 'gift-planner.server.v1';

export function readServer(storage = localStorage) {
  try { const value = storage.getItem(SERVER_STORAGE_KEY); return value ? normalizeServer(value) : ''; }
  catch { return ''; }
}

export function saveServer(value, storage = localStorage) {
  const server = normalizeServer(value);
  try { storage.setItem(SERVER_STORAGE_KEY, server); } catch { throw new Error('Браузер запретил сохранение адреса. Разрешите localStorage для этого сайта.'); }
  return server;
}

export function createApi(server, fetcher = fetch) {
  const base = normalizeServer(server);
  return async (path, { method = 'GET', body } = {}) => {
    let response;
    try {
      response = await fetcher(base + path, {
        method, credentials: 'omit', signal: AbortSignal.timeout(15000),
        headers: body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new Error(method === 'GET'
        ? 'Нет связи с сервером. Проверьте адрес, запущен ли контейнер, и разрешите браузеру доступ к локальной сети, если он запрашивается.'
        : 'Ответ сервера не получен. Изменение могло сохраниться: обновите список перед повтором.');
    }
    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const details = data && typeof data === 'object' ? Object.entries(data).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : value}`).join('; ') : '';
      throw new Error(`Ошибка сервера (${response.status})${details ? ': ' + details : ''}`);
    }
    if (!data) throw new Error('Сервер вернул неожиданный ответ. Проверьте адрес API.');
    return data;
  };
}
