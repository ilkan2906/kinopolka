import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Служебные папки деплоя Netlify.
    ".netlify/**",
    // Сборка и локальное состояние Cloudflare.
    ".open-next/**",
    ".wrangler/**",
    "cloudflare-env.d.ts",
    // Личные бэкапы и старые версии файлов.
    "_backups/**",
  ]),
]);

export default eslintConfig;
