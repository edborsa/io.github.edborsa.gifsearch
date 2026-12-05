import { describe, expect, it } from 'vitest';
import manifest from '../manifest.json';
import { DEFAULT_PREFERENCES, LOCALES, PROVIDERS, RATINGS, parsePreferences } from './preferences';

function dropdownValues(name: string): string[] {
  const preference = manifest.preferences.find((p) => p.name === name);
  return (preference?.data ?? []).map((option) => option.value);
}

describe('parsePreferences', () => {
  it('reads the values Asyar delivers', () => {
    expect(
      parsePreferences({
        provider: 'klipy',
        apiKey: 'abc123',
        klipyApiKey: 'def456',
        rating: 'r',
        locale: 'de',
        commands: {},
      }),
    ).toEqual({
      provider: 'klipy',
      apiKey: 'abc123',
      klipyApiKey: 'def456',
      rating: 'r',
      locale: 'de',
    });
  });

  it('falls back to the manifest defaults before Asyar has sent any values', () => {
    expect(parsePreferences({ commands: {} })).toEqual({
      provider: 'giphy',
      apiKey: '',
      klipyApiKey: '',
      rating: 'pg-13',
      locale: 'en',
    });
  });

  it.each([
    ['a non-string key', { apiKey: 42 }, { apiKey: '' }],
    ['a key padded with spaces', { apiKey: '  abc  ' }, { apiKey: 'abc' }],
    ['a non-string KLIPY key', { klipyApiKey: null }, { klipyApiKey: '' }],
    ['a KLIPY key padded with spaces', { klipyApiKey: ' def\n' }, { klipyApiKey: 'def' }],
    ['an unknown provider', { provider: 'tenor' }, { provider: 'giphy' }],
    ['an unknown rating', { rating: 'nc-17' }, { rating: 'pg-13' }],
    ['a non-string rating', { rating: 3 }, { rating: 'pg-13' }],
    ['an unknown locale', { locale: 'xx' }, { locale: 'en' }],
  ])('repairs %s', (_label, values, expected) => {
    expect(parsePreferences(values)).toEqual({ ...DEFAULT_PREFERENCES, ...expected });
  });
});

describe('the manifest preferences', () => {
  it('offer exactly the providers, ratings and locales the extension understands', () => {
    expect(dropdownValues('provider')).toEqual([...PROVIDERS]);
    expect(dropdownValues('rating')).toEqual([...RATINGS]);
    expect(dropdownValues('locale')).toEqual([...LOCALES]);
  });

  it('default to the same values as the extension', () => {
    const defaults = Object.fromEntries(manifest.preferences.map((p) => [p.name, p.default]));
    expect(defaults).toEqual({
      provider: DEFAULT_PREFERENCES.provider,
      apiKey: undefined,
      klipyApiKey: undefined,
      rating: DEFAULT_PREFERENCES.rating,
      locale: DEFAULT_PREFERENCES.locale,
    });
  });
});
