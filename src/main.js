import './style.css';
import { STATUSES, budget, filterGifts, formatMoney, giftPayload, priceInput } from './domain.js';
import { createApi, readServer, saveServer } from './api.js';

const $ = id => document.getElementById(id);
const state = { gifts: [], server: readServer(), connected: false, filters: { search: '', status: '', recipient: '' }, editing: null, deleting: null, busy: false };
let api = state.server ? createApi(state.server) : null;

function message(id, text = '') { $(id).textContent = text; $(id).hidden = !text; }
function openDialog(id) { if (!$(id).open) $(id).showModal(); }
function busy(value) {
  state.busy = value;
  for (const id of ['refresh', 'add-gift', 'empty-add', 'open-server', 'save-gift', 'confirm-delete', 'connect-button']) $(id).disabled = value;
  $('gift-fields').disabled = value;
  document.querySelectorAll('.row-action, .status-select').forEach(element => { element.disabled = value; });
}
function setConnection(connected) {
  state.connected = connected;
  $('connection-dot').classList.toggle('connected', connected);
  $('server-label').textContent = connected ? new URL(state.server).host : state.server ? 'Сервер недоступен' : 'Подключить сервер';
  $('open-server').title = state.server || 'Указать адрес сервера';
}

export function renderRow(gift) {
  const row = document.createElement('tr');
  const giftCell = document.createElement('td'); giftCell.className = 'gift-name';
  const icon = document.createElement('span'); icon.className = 'gift-cell-icon'; icon.textContent = '✧'; icon.setAttribute('aria-hidden', 'true');
  const name = document.createElement('span'); name.textContent = gift.name; giftCell.append(icon, name); row.append(giftCell);
  for (const field of ['recipient', 'occasion']) { const cell = document.createElement('td'); cell.textContent = gift[field]; row.append(cell); }
  const money = document.createElement('td'); money.className = 'money-cell'; money.textContent = formatMoney(gift.price_kopecks); row.append(money);
  const statusCell = document.createElement('td');
  const select = document.createElement('select'); select.className = 'status-select ' + gift.status; select.dataset.id = gift.id;
  select.setAttribute('aria-label', 'Статус: ' + gift.name);
  for (const [value, label] of Object.entries(STATUSES)) { const option = document.createElement('option'); option.value = value; option.textContent = label; select.append(option); }
  select.value = gift.status; select.addEventListener('change', () => updateStatus(gift, select.value)); statusCell.append(select); row.append(statusCell);
  const actions = document.createElement('td'); actions.className = 'row-actions';
  for (const [label, text, callback] of [['Изменить: ', '✎', () => editGift(gift)], ['Удалить: ', '×', () => askDelete(gift)]]) {
    const button = document.createElement('button'); button.className = 'row-action'; button.textContent = text; button.setAttribute('aria-label', label + gift.name); button.addEventListener('click', callback); actions.append(button);
  }
  row.append(actions); return row;
}

function render() {
  const visible = filterGifts(state.gifts, state.filters), totals = budget(visible);
  $('budget-total').textContent = formatMoney(totals.total);
  $('budget-remaining').textContent = formatMoney(totals.remaining);
  $('budget-purchased').textContent = formatMoney(totals.purchased);
  $('budget-count').textContent = 'Подарков в выборке: ' + totals.count;
  $('visible-count').textContent = visible.length;
  $('list-footer-count').textContent = 'Показано ' + visible.length + ' из ' + state.gifts.length;
  $('count-all').textContent = state.gifts.length;
  for (const status of Object.keys(STATUSES)) $('count-' + status).textContent = state.gifts.filter(gift => gift.status === status).length;
  const titles = { '': 'Все подарки', planned: 'В планах', bought: 'Куплены', given: 'Подарены' };
  $('list-title').firstChild.textContent = titles[state.filters.status] + ' ';
  $('gift-rows').replaceChildren(...visible.map(renderRow));
  $('table-wrap').hidden = !visible.length; $('empty-state').hidden = !!visible.length;
  const filtered = state.filters.search || state.filters.status || state.filters.recipient;
  $('empty-title').textContent = filtered ? 'Ничего не нашлось' : 'Здесь начнётся что-то приятное';
  $('empty-text').textContent = filtered ? 'Попробуй изменить поиск или выбранные фильтры.' : state.connected ? 'Добавь первую идею подарка. Мы поможем ничего не забыть.' : 'Подключи сервер и добавь первую идею подарка.';
  $('empty-add').hidden = !!filtered;
  document.querySelectorAll('.nav-item').forEach(button => { const active = button.dataset.status === state.filters.status; button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active)); });
  busy(state.busy);
}

function recipientOptions() {
  const select = $('recipient-filter'), selected = state.filters.recipient;
  select.replaceChildren(new Option('Все получатели', ''));
  const recipients = [...new Set(state.gifts.map(gift => gift.recipient))].sort((a, b) => a.localeCompare(b, 'ru'));
  for (const recipient of recipients) select.append(new Option(recipient, recipient));
  state.filters.recipient = recipients.includes(selected) ? selected : ''; select.value = state.filters.recipient;
}

async function loadGifts() {
  const gifts = await api('/api/v1/gifts/');
  if (!Array.isArray(gifts) || gifts.some(gift => !Number.isInteger(gift.id) || !Number.isInteger(gift.price_kopecks) || !Object.hasOwn(STATUSES, gift.status) || ['name', 'recipient', 'occasion'].some(key => typeof gift[key] !== 'string'))) throw new Error('По этому адресу нет совместимого API планировщика подарков.');
  state.gifts = gifts; recipientOptions(); setConnection(true); render();
}

async function refresh() {
  if (state.busy) return;
  if (!api) { openServer(); return; }
  busy(true); message('error');
  try { await loadGifts(); }
  catch (error) { setConnection(false); message('error', error.message); }
  finally { busy(false); }
}

function openServer() { if (state.busy) return; $('server-input').value = state.server; message('server-error'); openDialog('server-dialog'); $('server-input').focus(); }
$('open-server').addEventListener('click', openServer);
$('server-form').addEventListener('submit', async event => {
  event.preventDefault(); if (state.busy) return;
  let server;
  try { server = saveServer($('server-input').value); } catch (error) { message('server-error', error.message); return; }
  state.server = server; api = createApi(server); state.gifts = []; state.filters.recipient = ''; recipientOptions(); render(); busy(true); message('server-error'); message('error');
  try { await api('/health/ready/'); await loadGifts(); $('server-dialog').close(); message('notice', 'Сервер подключён. Можно планировать подарки.'); }
  catch (error) { setConnection(false); message('server-error', error.message); }
  finally { busy(false); }
});

function editGift(gift = null) {
  if (state.busy) return;
  if (!state.connected) { openServer(); return; }
  state.editing = gift?.id ?? null;
  const form = $('gift-form'); form.reset();
  $('gift-dialog-title').textContent = gift ? 'Изменить подарок' : 'Новый подарок';
  $('save-gift').textContent = gift ? 'Сохранить изменения' : 'Сохранить подарок';
  if (gift) { for (const key of ['name', 'recipient', 'occasion', 'status']) form.elements[key].value = gift[key]; form.elements.price.value = priceInput(gift.price_kopecks); }
  message('gift-error'); openDialog('gift-dialog'); form.elements.name.focus();
}
$('add-gift').addEventListener('click', () => editGift()); $('empty-add').addEventListener('click', () => editGift());
$('gift-form').addEventListener('submit', async event => {
  event.preventDefault(); if (state.busy) return;
  let payload;
  try { payload = giftPayload(Object.fromEntries(new FormData(event.currentTarget))); } catch (error) { message('gift-error', error.message); return; }
  busy(true); message('gift-error'); message('error');
  try {
    const id = state.editing;
    const record = await api('/api/v1/gifts/' + (id === null ? '' : id + '/'), { method: id === null ? 'POST' : 'PUT', body: payload });
    state.gifts = id === null ? [record, ...state.gifts] : state.gifts.map(gift => gift.id === id ? record : gift);
    recipientOptions(); render(); $('gift-dialog').close(); message('notice', id === null ? 'Подарок добавлен в планы.' : 'Изменения сохранены.');
  } catch (error) { message('gift-error', error.message); }
  finally { busy(false); }
});

async function updateStatus(gift, status) {
  if (state.busy) return;
  busy(true); message('error');
  try { const record = await api(`/api/v1/gifts/${gift.id}/`, { method: 'PATCH', body: { status } }); state.gifts = state.gifts.map(item => item.id === gift.id ? record : item); message('notice', 'Статус обновлён.'); }
  catch (error) { message('error', error.message); }
  finally { render(); busy(false); }
}

function askDelete(gift) { if (state.busy) return; state.deleting = gift.id; $('delete-description').textContent = `«${gift.name}» для ${gift.recipient} будет удалён из списка.`; message('delete-error'); openDialog('delete-dialog'); }
$('confirm-delete').addEventListener('click', async () => {
  if (state.busy || state.deleting === null) return;
  busy(true); message('delete-error');
  try { await api(`/api/v1/gifts/${state.deleting}/`, { method: 'DELETE' }); state.gifts = state.gifts.filter(gift => gift.id !== state.deleting); state.deleting = null; recipientOptions(); render(); $('delete-dialog').close(); message('notice', 'Подарок удалён.'); }
  catch (error) { message('delete-error', error.message); }
  finally { busy(false); }
});

document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => { if (!state.busy) $(button.dataset.close).close(); }));
document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('cancel', event => { if (state.busy) event.preventDefault(); }));
document.querySelectorAll('.nav-item').forEach(button => button.addEventListener('click', () => { state.filters.status = button.dataset.status; render(); }));
$('search').addEventListener('input', event => { state.filters.search = event.target.value; render(); });
$('recipient-filter').addEventListener('change', event => { state.filters.recipient = event.target.value; render(); });
$('refresh').addEventListener('click', refresh);
setConnection(false); render();
if (state.server) refresh(); else openServer();
