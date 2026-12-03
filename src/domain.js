export const STATUSES = { planned: 'Запланирован', bought: 'Куплен', given: 'Подарен' };

export function normalizeServer(value) {
  let text = String(value).trim();
  if (!text) throw new Error('Укажите адрес сервера.');
  if (!/^https?:\/\//i.test(text)) text = 'http://' + text;
  let url;
  try { url = new URL(text); } catch { throw new Error('Проверьте адрес сервера. Например: http://localhost:8000'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || !['', '/'].includes(url.pathname)) {
    throw new Error('Укажите только http(s)://адрес:порт, без пути, пароля и параметров.');
  }
  return url.origin;
}

export function parsePrice(value) {
  const text = String(value).trim().replace(',', '.');
  if (!/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(text)) throw new Error('Укажите стоимость в рублях: неотрицательное число, максимум два знака после запятой.');
  const [whole, fraction = ''] = text.split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(amount) || amount > 1_000_000_000) throw new Error('Максимальная стоимость подарка — 10 000 000 ₽.');
  return amount;
}

export const formatMoney = amount => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 }).format(amount / 100);
export const priceInput = amount => (amount / 100).toFixed(2);

export function giftPayload(values) {
  const payload = {};
  for (const [key, label, max] of [['name', 'Название подарка', 200], ['recipient', 'Получатель', 100], ['occasion', 'Повод', 120]]) {
    const text = String(values[key] ?? '').trim();
    if (!text || text.length > max) throw new Error(`${label}: от 1 до ${max} символов.`);
    payload[key] = text;
  }
  payload.price_kopecks = parsePrice(values.price);
  if (!Object.hasOwn(STATUSES, values.status)) throw new Error('Выберите статус подарка.');
  payload.status = values.status;
  return payload;
}

export function filterGifts(gifts, { search = '', status = '', recipient = '' } = {}) {
  const term = search.trim().toLocaleLowerCase('ru');
  return gifts.filter(gift => (!status || gift.status === status)
    && (!recipient || gift.recipient === recipient)
    && (!term || [gift.name, gift.recipient, gift.occasion].some(value => value.toLocaleLowerCase('ru').includes(term))));
}

export function budget(gifts) {
  return gifts.reduce((result, gift) => {
    result.total += gift.price_kopecks;
    if (gift.status === 'planned') result.remaining += gift.price_kopecks;
    else result.purchased += gift.price_kopecks;
    result.count++;
    return result;
  }, { total: 0, remaining: 0, purchased: 0, count: 0 });
}
