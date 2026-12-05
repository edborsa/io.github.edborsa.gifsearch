import { describe, expect, it, vi } from 'vitest';

vi.mock('asyar-sdk/view', () => import('./testing/fakeSdk'));

describe('the view entry point on a page without #app', () => {
  it('fails loudly instead of rendering nowhere', async () => {
    document.body.innerHTML = '';

    await expect(import('./view')).rejects.toThrow('#app');
  });
});
