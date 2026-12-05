import { describe, expect, it } from 'vitest';
import { TINY_GIF_BASE64, readFixture } from './fixtureFiles';

describe('the shared fixture files', () => {
  it('hold a real GIF89a', () => {
    expect(TINY_GIF_BASE64).toBe('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
  });

  it('read a recorded response as text', () => {
    expect(JSON.parse(readFixture('giphy-search-empty.json'))).toHaveProperty('data', []);
  });
});
