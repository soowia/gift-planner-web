import js from '@eslint/js';

export default [
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest', sourceType: 'module',
      globals: Object.fromEntries(['window', 'document', 'localStorage', 'fetch', 'URL', 'AbortSignal', 'FormData', 'Option', 'setTimeout', 'clearTimeout', 'Intl', 'console', 'requestAnimationFrame'].map(name => [name, 'readonly'])),
    },
    rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_' }] },
  },
];
