// Ported from react-pong's eslint.config.js (itself from fourfightingfoxes and
// moved-react), with the architecture rules of CLAUDE.md as lint rules.
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Named exports everywhere (CLAUDE.md). A syntax restriction, as in
// moved-react, because eslint-plugin-import's no-default-export crashes under
// ESLint 10. Config files are exempt.
const noDefaultExport = {
  selector: 'ExportDefaultDeclaration',
  message: 'Use named exports (CLAUDE.md).',
};

// The engine is headless (CLAUDE.md): it knows nothing of its views or of React.
const engineImportRestriction = {
  patterns: [{
    group: ['react', 'react/*', 'react-dom', 'react-dom/*', '**/render/**', '**/app/**'],
    message: 'src/engine is headless; views and the shell import it, never the reverse.',
  }],
};

// The engine is headless and deterministic (CLAUDE.md): no DOM, no timers, no clock.
const engineGlobals = [
  'window', 'document', 'navigator', 'performance', 'Date',
  'requestAnimationFrame', 'setTimeout', 'setInterval', 'queueMicrotask',
].map((name) => ({
  name,
  message: 'The engine is headless and deterministic; this belongs in a renderer or the shell.',
}));

// Randomness comes from the game's own seeded streams (src/engine/rng.ts).
const engineProperties = [{
  object: 'Math',
  property: 'random',
  message: 'The engine draws from its seeded streams, never Math.random().',
}];

// Renderers are views (CLAUDE.md): framework-free, and outside the shell.
const renderImportRestriction = {
  patterns: [{
    group: ['react', 'react/*', 'react-dom', 'react-dom/*', '**/app/**'],
    message: 'Renderers are framework-free views; React belongs in src/app.',
  }],
};

export default defineConfig([
  globalIgnores(['dist/**', 'coverage/**', 'node_modules/**']),
  {
    files: ['**/*.{js,ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
    ],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['warn', {
        argsIgnorePattern: '^_',
        ignoreRestSiblings: true,
      }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      'quotes': ['error', 'single', { avoidEscape: true }],
      'jsx-quotes': ['error', 'prefer-single'],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}', 'spike/**/*.ts'],
    ignores: ['**/*.config.ts', '**/*.d.ts'],
    rules: {
      'no-restricted-syntax': ['error', noDefaultExport],
    },
  },
  {
    files: ['src/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', engineImportRestriction],
      'no-restricted-globals': ['error', ...engineGlobals],
      'no-restricted-properties': ['error', ...engineProperties],
    },
  },
  {
    files: ['src/render/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', renderImportRestriction],
    },
  },
  // The balance harness runs in Node, on the engine alone.
  {
    files: ['src/sim/**/*.ts'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-restricted-imports': ['error', renderImportRestriction],
    },
  },
  // Config files
  {
    files: ['**/*.config.{js,ts}'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
]);
