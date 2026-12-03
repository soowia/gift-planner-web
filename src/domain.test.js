import { describe, expect, it } from 'vitest';
import { budget, filterGifts, giftPayload, normalizeServer, parsePrice } from './domain.js';

const gifts = [
  { id: 1, name: 'Книга', recipient: 'Мама', occasion: 'Новый год', status: 'planned', price_kopecks: 150050 },
  { id: 2, name: 'Игра', recipient: 'Друг', occasion: 'День рождения', status: 'bought', price_kopecks: 200020 },
  { id: 3, name: 'Цветы', recipient: 'Мама', occasion: 'Новый год', status: 'given', price_kopecks: 9990 },
];

describe('Стоимость', () => {
  it('переводит рубли в целые копейки без ошибок float', () => {
    expect(parsePrice('1500,50')).toBe(150050);
    expect(parsePrice('0.10') + parsePrice('0.20')).toBe(30);
    expect(parsePrice('0')).toBe(0);
    expect(parsePrice('1.5')).toBe(150);
  });
  it.each(['', '-1', '1.001', '1e3', 'NaN', 'Infinity', '10000001', '00', '1 000'])('отклоняет %s', value => expect(() => parsePrice(value)).toThrow());
  it('считает сумму и оставшиеся покупки с учётом статусов', () => {
    expect(budget(gifts)).toEqual({ count: 3, total: 360060, remaining: 150050, purchased: 210010 });
    expect(budget([])).toEqual({ count: 0, total: 0, remaining: 0, purchased: 0 });
  });
});

describe('Поиск и фильтрация', () => {
  it('ищет по трём полям без учёта регистра кириллицы', () => {
    expect(filterGifts(gifts, { search: 'КНИГА' }).map(g => g.id)).toEqual([1]);
    expect(filterGifts(gifts, { search: 'мама' }).map(g => g.id)).toEqual([1, 3]);
    expect(filterGifts(gifts, { search: 'новый' }).map(g => g.id)).toEqual([1, 3]);
  });
  it('объединяет условия и не меняет исходный список', () => {
    expect(filterGifts(gifts, { recipient: 'Мама', status: 'given' }).map(g => g.id)).toEqual([3]);
    expect(filterGifts(gifts, { search: 'нет' })).toEqual([]);
    expect(gifts).toHaveLength(3);
  });
});

describe('Адрес сервера и данные формы', () => {
  it('добавляет протокол и убирает завершающий слеш', () => {
    expect(normalizeServer(' localhost:8000/ ')).toBe('http://localhost:8000');
    expect(normalizeServer('https://api.example.com')).toBe('https://api.example.com');
  });
  it.each(['', 'https://a.com/api', 'http://user:pass@a.com', 'https://a.com/?x=1', 'https://a.com/#x', 'ftp://a.com'])('отклоняет неподходящий адрес %s', value => expect(() => normalizeServer(value)).toThrow());
  it('подготавливает данные, обрезает пробелы, проверяет обязательные поля', () => {
    const values = { name: ' Книга ', recipient: ' Мама ', occasion: ' Новый год ', price: '1500,50', status: 'planned' };
    expect(giftPayload(values)).toEqual({ name: 'Книга', recipient: 'Мама', occasion: 'Новый год', price_kopecks: 150050, status: 'planned' });
    expect(() => giftPayload({ ...values, recipient: ' ' })).toThrow();
    expect(() => giftPayload({ ...values, status: 'invalid' })).toThrow();
  });
});
