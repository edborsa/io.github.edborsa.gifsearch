import { describe, expect, it } from 'vitest';
import { isSafeGifId } from './gifCopier';

describe('isSafeGifId', () => {
  it.each([
    ['a real GIPHY id', 'cTQlVCRG9xdpS'],
    ['a long GIPHY id', 'r8sz3alO1HMdoPpHgX'],
    ['digits only', '12345'],
    ['one character', 'a'],
    ['underscores and hyphens', 'a_b-c'],
    ['a leading hyphen (it never starts an argument: the path does)', '-abc'],
    ['64 characters', 'a'.repeat(64)],
  ])('accepts %s', (_label, id) => {
    expect(isSafeGifId(id)).toBe(true);
  });

  it.each([
    ['the empty string', ''],
    ['65 characters', 'a'.repeat(65)],
    ['a dot', 'abc.gif'],
    ['the parent folder', '..'],
    ['a path traversal', '../../etc/passwd'],
    ['a slash', 'a/b'],
    ['a backslash', 'a\\b'],
    ['a space', 'a b'],
    ['a trailing newline', 'abc\n'],
    ['a NUL byte', 'abc\0'],
    ['a tilde', '~abc'],
    ['shell characters', 'a;rm -rf ~'],
    ['a non-ASCII letter', 'abcé'],
    ['a full-width digit', 'abc１'],
  ])('rejects %s', (_label, id) => {
    expect(isSafeGifId(id)).toBe(false);
  });
});
