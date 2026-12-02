import tseslint from "typescript-eslint";
export default [
  { ignores: ["**/dist/**", "**/node_modules/**", "apps/website/src/generated/**"] },
  ...tseslint.configs.recommended,
];
