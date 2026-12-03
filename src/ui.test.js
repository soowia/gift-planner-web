import { beforeEach, expect, it, vi } from 'vitest';
import { SERVER_STORAGE_KEY } from './api.js';
import html from '../index.html?raw';

const gift = { id: 1, name: 'Книга', recipient: 'Мама', occasion: 'Новый год', price_kopecks: 150050, status: 'planned' };
let rows;
let fetcher;

beforeEach(() => {
  vi.resetModules(); localStorage.clear(); rows = [{ ...gift }];
  document.body.innerHTML = html.match(/<body>([\s\S]*)<\/body>/)[1];
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  fetcher = vi.fn(async (url, options) => {
    const path = new URL(url).pathname;
    let data;
    if (path === '/health/ready/') data = { status: 'ready' };
    else if (options.method === 'POST') { const row = { ...JSON.parse(options.body), id: rows.length + 1 }; rows.unshift(row); data = row; }
    else if (options.method === 'PATCH' || options.method === 'PUT') { const id = Number(path.split('/').filter(Boolean).at(-1)); rows = rows.map(row => row.id === id ? { ...row, ...JSON.parse(options.body) } : row); data = rows.find(row => row.id === id); }
    else if (options.method === 'DELETE') { const id = Number(path.split('/').filter(Boolean).at(-1)); rows = rows.filter(row => row.id !== id); return { ok: true, status: 204 }; }
    else data = rows;
    return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(data)) };
  });
  vi.stubGlobal('fetch', fetcher);
});

async function connectedApp() {
  localStorage.setItem(SERVER_STORAGE_KEY, 'http://localhost:8001');
  await import('./main.js');
  await vi.waitFor(() => expect(document.querySelectorAll('#gift-rows tr')).toHaveLength(1));
}

it('первый запуск запрашивает адрес и сохраняет его после подключения', async () => {
  await import('./main.js');
  expect(document.getElementById('server-dialog').open).toBe(true);
  document.getElementById('server-input').value = 'localhost:8001';
  document.getElementById('server-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(document.getElementById('server-dialog').open).toBe(false));
  expect(localStorage.getItem(SERVER_STORAGE_KEY)).toBe('http://localhost:8001');
});

it('форма создаёт подарок и обновляет список', async () => {
  await connectedApp(); document.getElementById('add-gift').click();
  const form = document.getElementById('gift-form');
  for (const [key, value] of Object.entries({ name: 'Игра', recipient: 'Друг', occasion: 'День рождения', price: '2000,20', status: 'planned' })) form.elements[key].value = value;
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(document.querySelectorAll('#gift-rows tr')).toHaveLength(2));
  expect(rows[0].price_kopecks).toBe(200020);
  expect(document.getElementById('gift-dialog').open).toBe(false);
});

it('смена статуса пересчитывает оставшийся бюджет', async () => {
  await connectedApp();
  const select = document.querySelector('.status-select'); select.value = 'bought';
  select.dispatchEvent(new window.Event('change', { bubbles: true }));
  await vi.waitFor(() => expect(document.querySelector('.status-select').value).toBe('bought'));
  await vi.waitFor(() => expect(document.getElementById('budget-remaining').textContent).toMatch(/^0/));
  expect(document.getElementById('count-bought').textContent).toBe('1');
});

it('удаление требует подтверждения и убирает запись', async () => {
  await connectedApp(); document.querySelector('[aria-label="Удалить: Книга"]').click();
  expect(document.getElementById('delete-dialog').open).toBe(true);
  expect(rows).toHaveLength(1);
  document.getElementById('confirm-delete').click();
  await vi.waitFor(() => expect(document.querySelectorAll('#gift-rows tr')).toHaveLength(0));
  expect(document.getElementById('empty-state').hidden).toBe(false);
});

it('пользовательский текст выводится как текст, а не HTML', async () => {
  rows[0].name = '<img src=x onerror=alert(1)>';
  await connectedApp();
  expect(document.querySelector('.gift-name').textContent).toContain('<img');
  expect(document.querySelector('.gift-name img')).toBeNull();
});
