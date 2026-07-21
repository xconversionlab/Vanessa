import { FlatCompat } from "@eslint/eslintrc";
import { fileURLToPath } from "node:url";
import path from "node:path";
import typescriptEslintPlugin from "@typescript-eslint/eslint-plugin";

// ESLint 9 requires flat config. Next.js's eslint-config-next still ships
// legacy-format shareable configs (Section 17.4's discipline applies here
// too — this bridges via the officially documented FlatCompat approach
// rather than pinning ESLint back to v8 to dodge the migration).
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const compat = new FlatCompat({ baseDirectory: __dirname });

const eslintConfig = [
  ...compat.extends("next/core-web-vitals"),
  {
    ignores: [".next/**", "node_modules/**", "supabase/**"],
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    plugins: { "@typescript-eslint": typescriptEslintPlugin },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
];

export default eslintConfig;
