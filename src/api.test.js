import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SERVER_STORAGE_KEY, createApi, readServer, saveServer } from './api.js';

beforeEach(() => localStorage.clear());

describe('Настройки подключения', () => {
  it('сохраняет и восстанавливает адрес из localStorage', () => {
    saveServer('localhost:8000/');
    expect(localStorage.getItem(SERVER_STORAGE_KEY)).toBe('http://localhost:8000');
    expect(readServer()).toBe('http://localhost:8000');
  });
  it('обрабатывает запрет хранилища и повреждённое значение', () => {
    localStorage.setItem(SERVER_STORAGE_KEY, 'https://a.com/invalid');
    expect(readServer()).toBe('');
    expect(() => saveServer('localhost:8000', { setItem() { throw new Error('denied'); } })).toThrow(/сохранение/);
  });
});

describe('Запросы к серверу', () => {
  it('отправляет JSON с правильным методом и путём', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({ id: 1 }) });
    await expect(createApi('localhost:8000', fetcher)('/api/v1/gifts/', { method: 'POST', body: { name: 'Книга' } })).resolves.toEqual({ id: 1 });
    expect(fetcher).toHaveBeenCalledWith('http://localhost:8000/api/v1/gifts/', expect.objectContaining({ method: 'POST', body: '{"name":"Книга"}', credentials: 'omit' }));
  });
  it('поддерживает удаление с пустым ответом 204', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, status: 204 });
    await expect(createApi('localhost:8000', fetcher)('/api/v1/gifts/1/', { method: 'DELETE' })).resolves.toBeNull();
  });
  it('показывает ошибку валидации API', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ name: ['Обязательное поле.'] }) });
    await expect(createApi('localhost:8000', fetcher)('/api/v1/gifts/')).rejects.toThrow(/name: Обязательное поле/);
  });
  it('не повторяет запрос при потере связи и сообщает о неизвестном результате записи', async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error('offline'));
    await expect(createApi('localhost:8000', fetcher)('/api/v1/gifts/', { method: 'POST', body: {} })).rejects.toThrow(/могло сохраниться/);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
