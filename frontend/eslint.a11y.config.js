// =====================================================
// frontend/eslint.a11y.config.js
// Accessibility rules for the React code (jsx-a11y), run with:  npm run lint:a11y
// Kept apart from the main lint so it does not interfere with it.
// =====================================================

import jsxA11y from "eslint-plugin-jsx-a11y";

export default [
  { ignores: ["dist/**", "node_modules/**"] },
  jsxA11y.flatConfigs.recommended,
  {
    files: ["src/**/*.{js,jsx}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // A table that scrolls sideways is made reachable by keyboard on purpose:
      // role="region" + tabIndex={0} (see the .table-wrap wrappers)
      "jsx-a11y/no-noninteractive-tabindex": ["error", { roles: ["tabpanel", "region"], tags: [] }],
    },
  },
];