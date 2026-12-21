import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/', 'coverage/'] },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.node,
    },
    rules: {
      // Express identifies error handlers by their four parameters, so an unused
      // trailing `_next` has to stay in the signature.
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
];
