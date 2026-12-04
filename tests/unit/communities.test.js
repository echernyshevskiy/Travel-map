import { describe, it, expect } from 'vitest';
import { communityName, communityOptions, communityValueFor, LEGACY_COMMUNITIES, COMMUNITY_MAX_LEN } from '../../src/lib/communities.js';

describe('communityName — подпись сообщества (v3.22)', () => {
  it('старые ключи — прежними названиями', () => {
    expect(communityName('sila_territorii')).toBe('Сила Территории');
    expect(communityName('power_of_running')).toBe('Power of Running');
    expect(communityName('route_community')).toBe('Route Community');
  });
  it('своё сообщество — как записано', () => {
    expect(communityName('Клуб «Северный ветер»')).toBe('Клуб «Северный ветер»');
  });
  it('пусто и не строка — нет подписи', () => {
    expect(communityName('')).toBe(null);
    expect(communityName('   ')).toBe(null);
    expect(communityName(undefined)).toBe(null);
    expect(communityName(5)).toBe(null);
  });
});

describe('communityOptions — варианты из данных', () => {
  it('у пустой карты — ни одного варианта, чужих клубов нет', () => {
    expect(communityOptions([])).toEqual([]);
    expect(communityOptions([{ name: 'Казань' }, { name: 'Сочи', community: '' }])).toEqual([]);
  });
  it('старые ключи — в прежнем порядке, свои — после, по алфавиту, без повторов', () => {
    const entries = [
      { community: 'Ярославские бегуны' },
      { community: 'route_community' },
      { community: 'Альпклуб' },
      { community: 'sila_territorii' },
      { community: 'Альпклуб' },
      { community: 'power_of_running' },
      { company: 'alone' }
    ];
    expect(communityOptions(entries)).toEqual([
      ...LEGACY_COMMUNITIES,
      { key: 'Альпклуб', ru: 'Альпклуб' },
      { key: 'Ярославские бегуны', ru: 'Ярославские бегуны' }
    ]);
  });
  it('у владельца со всеми тремя старыми ключами — ровно прежний список', () => {
    const entries = LEGACY_COMMUNITIES.map(c => ({ community: c.key }));
    expect(communityOptions(entries.reverse())).toEqual(LEGACY_COMMUNITIES);
  });
  it('мусор в данных не роняет', () => {
    expect(communityOptions([null, 5, { community: 7 }, { community: 'Клуб' }])).toEqual([{ key: 'Клуб', ru: 'Клуб' }]);
    expect(communityOptions(undefined)).toEqual([]);
  });
});

describe('communityValueFor — значение по введённому названию', () => {
  const opts = [...LEGACY_COMMUNITIES, { key: 'Альпклуб', ru: 'Альпклуб' }];
  it('лишние пробелы убираются', () => {
    expect(communityValueFor('  Новый   клуб ', opts)).toBe('Новый клуб');
  });
  it('уже существующее сообщество — его значение, без учёта регистра', () => {
    expect(communityValueFor('альпклуб', opts)).toBe('Альпклуб');
    expect(communityValueFor('сила территории', opts)).toBe('sila_territorii');
  });
  it('старое название без записей — тоже старым ключом (один клуб — одно значение)', () => {
    expect(communityValueFor('Power of Running', [])).toBe('power_of_running');
  });
  it('пусто — пусто; слишком длинное — обрезается', () => {
    expect(communityValueFor('   ', opts)).toBe('');
    expect(communityValueFor(undefined, opts)).toBe('');
    expect(communityValueFor('я'.repeat(100), []).length).toBe(COMMUNITY_MAX_LEN);
  });
});
