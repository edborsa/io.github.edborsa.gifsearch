import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  {
    // Build output, plus agent and tracker folders (they can hold other worktrees).
    ignores: ['dist/', 'coverage/', '.agents/', '.beads/', '.claude/', '.codex/', '.cursor/'],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  svelte.configs.recommended,
  svelte.configs.prettier,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: {
        projectService: true,
        extraFileExtensions: ['.svelte'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['**/*.svelte'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
  },
  {
    // Only the host adapter talks to Asyar (spec: "Host adapter"). Everything
    // else depends on the Host interface in src/host/host.ts.
    files: ['src/**/*.ts', 'src/**/*.svelte'],
    ignores: ['src/host/sdkView.ts', 'src/host/sdkWorker.ts', 'src/**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['asyar-sdk', 'asyar-sdk/*'],
              message:
                'Only src/host/sdkView.ts and src/host/sdkWorker.ts may import the Asyar SDK.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['*.config.js'],
    ...tseslint.configs.disableTypeChecked,
  },
);
