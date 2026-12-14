import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

const config = [
  ...nextVitals,
  ...nextTs,
  {
    // Pre-existing code uses these patterns widely; they are reported but do not fail the run.
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      'react/no-unescaped-entities': 'warn',
      '@typescript-eslint/no-require-imports': 'warn',
    },
  },
  { ignores: ['.next/**', 'node_modules/**', 'data/**', 'next-env.d.ts'] },
]

export default config
