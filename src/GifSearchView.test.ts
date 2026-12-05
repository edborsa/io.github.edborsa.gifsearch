import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import GifSearchView from './GifSearchView.svelte';
import { createFakeHost } from './testing/fakeHost';

describe('GifSearchView', () => {
  it('shows the "Powered by GIPHY" attribution', () => {
    render(GifSearchView, { props: { host: createFakeHost() } });

    expect(screen.getByText('Powered by GIPHY')).toBeTruthy();
  });
});
