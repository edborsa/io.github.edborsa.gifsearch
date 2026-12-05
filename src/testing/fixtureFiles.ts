/**
 * Fixture files shared by every **Provider**'s test fixtures: a reader for
 * `src/testing/fixtures/` and a tiny real GIF to answer any media URL with.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function fixturePath(name: string): string {
  return join(process.cwd(), 'src/testing/fixtures', name);
}

/** Reads a text file from `src/testing/fixtures/`, byte for byte as recorded. */
export function readFixture(name: string): string {
  return readFileSync(fixturePath(name), 'utf8');
}

/** A real 1×1 GIF89a (42 bytes), as standard base64. */
export const TINY_GIF_BASE64 = readFileSync(fixturePath('tiny.gif')).toString('base64');
