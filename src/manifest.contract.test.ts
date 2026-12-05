import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import manifest from '../manifest.json';

// Guards the least-privilege promise in ADR-0001 and the spec: any change to
// what the install consent dialog shows must be made here on purpose.
describe('manifest.json', () => {
  it('asks for exactly network, clipboard:write and shell:spawn', () => {
    expect([...manifest.permissions].sort()).toEqual(['clipboard:write', 'network', 'shell:spawn']);
  });

  it('pre-trusts only /usr/bin/base64 for shell:spawn', () => {
    expect(manifest.permissionArgs).toEqual({ 'shell:spawn': ['/usr/bin/base64'] });
  });

  // No key is required: a required GIPHY key would block users who only use KLIPY.
  it('declares the provider as a dropdown, one optional password key per provider, and rating and locale as dropdowns', () => {
    const shape = manifest.preferences.map((preference) => ({
      name: preference.name,
      type: preference.type,
      required: 'required' in preference ? preference.required : undefined,
      default: preference.default,
    }));

    expect(shape).toEqual([
      { name: 'provider', type: 'dropdown', required: undefined, default: 'giphy' },
      { name: 'apiKey', type: 'password', required: undefined, default: undefined },
      { name: 'klipyApiKey', type: 'password', required: undefined, default: undefined },
      { name: 'rating', type: 'dropdown', required: undefined, default: 'pg-13' },
      { name: 'locale', type: 'dropdown', required: undefined, default: 'en' },
    ]);
  });

  it('accepts the Asyar SDK from 4.22 on, so both Asyar v0.1.2 (4.22) and v0.1.3 (4.23) load it', () => {
    expect(manifest.asyarSdk).toBe('^4.22.0');
  });

  it('names no Provider in the extension name or descriptions', () => {
    const branding = [
      manifest.name,
      manifest.description,
      ...manifest.commands.flatMap(({ name, description }) => [name, description]),
    ].join(' ');

    expect(branding).not.toMatch(/giphy|klipy/i);
  });

  it('has one searchable view command backed by a worker', () => {
    expect(manifest.searchable).toBe(true);
    expect(manifest.background.main).toBe('dist/worker.js');
    expect(manifest.commands.map(({ id, mode, component }) => ({ id, mode, component }))).toEqual([
      { id: 'search', mode: 'view', component: 'GifSearchView' },
    ]);
  });

  it('ships its icon as a 512×512 PNG', () => {
    expect(manifest.icon).toBe('assets/icon.png');
    const png = readFileSync(join(process.cwd(), 'public', manifest.icon));

    expect(png.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([512, 512]);
  });
});
