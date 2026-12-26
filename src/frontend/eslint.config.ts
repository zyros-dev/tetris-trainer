import eslint from '@eslint/js';
import { defineConfig } from 'eslint/config';
import type { Rule } from 'eslint';
import tseslint from 'typescript-eslint';

const noComments: Rule.RuleModule = {
  meta: { type: 'problem', schema: [], messages: { found: 'Comments are not allowed. Make the code say it.' } },
  create: context => ({
    Program: (): void => {
      for (const { loc } of context.sourceCode.getAllComments()) if (loc) context.report({ loc, messageId: 'found' });
    },
  }),
};

export default defineConfig(
  { ignores: ['dist/'] },
  eslint.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true } },
    linterOptions: { reportUnusedDisableDirectives: 'error', noInlineConfig: true },
    plugins: { local: { rules: { 'no-comments': noComments } } },
    rules: {
      'local/no-comments': 'error',
      eqeqeq: 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/strict-boolean-expressions': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
);
