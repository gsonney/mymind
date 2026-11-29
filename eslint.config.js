import { configApp } from '@adonisjs/eslint-config'
import { vue } from '@adonisjs/eslint-config/vue'

export default configApp(
  { name: 'ignores générés', ignores: ['.adonisjs/**'] },
  ...vue,
  {
    name: 'inertia-vue ts overrides',
    files: ['inertia/**/*.ts'],
    rules: {
      'vue/component-api-style': 'off',
    },
  },
  {
    name: 'composants vue en PascalCase',
    files: ['inertia/**/*.vue'],
    rules: {
      '@unicorn/filename-case': ['error', { cases: { pascalCase: true, snakeCase: true } }],
    },
  },
  {
    name: 'code partagé front/back',
    files: ['inertia/**/*.{ts,vue}'],
    rules: {
      '@adonisjs/no-backend-import-in-frontend': ['error', { allowed: ['#shared/*'] }],
    },
  }
)
