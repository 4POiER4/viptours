import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["app/**/*.tsx","components/**/*.tsx"],
    // This project runs on vinext. Its Next Link navigation fails in the Docker
    // worker, so internal links deliberately use native document navigation.
    rules: { "@next/next/no-html-link-for-pages": "off" },
  },
  {files:["crm/**/*.ts","crm/**/*.tsx","app/api/crm/**/*.ts"],rules:{
    "@typescript-eslint/no-explicit-any":"off","react-hooks/set-state-in-effect":"off","react-hooks/purity":"off",
    "@next/next/no-html-link-for-pages":"off"
  }},
  globalIgnores([
    "dist/**",
    ".vinext/**",
    ".wrangler/**",
    ".sites-runtime/**",
    "outputs/**",
    "work/**",
  ]),
  {
    files: ["components/ui/**/*.{ts,tsx}", "hooks/use-mobile.ts"],
    rules: {
      // These files are vendored verbatim from shadcn@4.17.0. Keep the
      // registry source intact while applying the stricter rules to Site code.
      "@typescript-eslint/no-unused-vars": "off",
      "react-hooks/purity": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
]);

export default eslintConfig;
