import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    // Arquivos e pastas ignorados
    ignores: ["node_modules", "dist", "dist-electron"],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.browser, // Ambiente browser (window, document, etc)
      },
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      // Regras do React Hooks (detecta hooks fora de ordem, dependências faltando, etc)
      ...reactHooks.configs.recommended.rules,

      // ─── Regras novas do react-hooks v5+ rebaixadas para warn ──────────────
      // Esses padrões são comuns e válidos no código — não devem bloquear o build
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/immutability": "warn",
      "preserve-caught-error": "warn",

      // Garante que componentes exportados são compatíveis com Fast Refresh do Vite
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],

      // Permite `any` sem bloquear o build — comum em integrações com API
      "@typescript-eslint/no-explicit-any": "off",

      // Permite variáveis não usadas prefixadas com _ (padrão para callbacks)
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],

      // Desabilita a exigência de descricão em @ts-ignore
      "@typescript-eslint/ban-ts-comment": "off",

      // Bloco vazio não deve bloquear o build
      "no-empty": "warn",
    },
  },
  {
    // E2E (Playwright): o `use` das fixtures não é um hook do React e `({}, use)` é o formato exigido pela API.
    files: ["e2e/**/*.ts", "playwright.config.ts"],
    rules: {
      "react-hooks/rules-of-hooks": "off",
      "no-empty-pattern": "off",
    },
  }
);

