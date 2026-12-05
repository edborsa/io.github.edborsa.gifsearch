// View entry point (built to dist/view.js and loaded by the generated dist/view.html).
import { mount } from 'svelte';
import GifSearchView from './GifSearchView.svelte';
import { startView } from './host/sdkView';

function appRoot(): HTMLElement {
  const root = document.getElementById('app');
  if (!root) throw new Error('view.html has no #app element to mount into');
  return root;
}

const host = startView();
mount(GifSearchView, { target: appRoot(), props: { host } });
