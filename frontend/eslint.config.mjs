import reactCompiler from "eslint-plugin-react-compiler"
import prettier from "eslint-plugin-prettier"
import prettierConfig from "eslint-config-prettier"
import nextPlugin from "@next/eslint-plugin-next"
import { plugin as shadcn } from "@shadcn/lint"
import reactPlugin from "eslint-plugin-react"
import reactHooksPlugin from "eslint-plugin-react-hooks"
import jsxA11yPlugin from "eslint-plugin-jsx-a11y"
import typescriptEslint from "typescript-eslint"
import globals from "globals"

export default typescriptEslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/.next/**",
      "**/out/**",
      "**/dist/**",
      "build/**",
      "**/.storybook/**",
      "**/storybook-static/**",
      "src/codegen/**/*",
      "src/codegen-pipeline/**/*",
      "src/components/setup/Distros.tsx",
      "**/*.config.{js,mjs,cjs,ts}",
      "**/*.d.ts",
    ],
  },
  {
    files: ["**/*.{js,mjs,cjs,jsx,ts,tsx}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parser: typescriptEslint.parser,
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    plugins: {
      "@next/next": nextPlugin,
      react: reactPlugin,
      "react-hooks": reactHooksPlugin,
      "jsx-a11y": jsxA11yPlugin,
      "react-compiler": reactCompiler,
      "@typescript-eslint": typescriptEslint.plugin,
      shadcn,
      prettier,
    },
    settings: {
      react: {
        version: "detect",
      },
    },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs["core-web-vitals"].rules,
      ...reactPlugin.configs.recommended.rules,
      ...reactHooksPlugin.configs.recommended.rules,
      ...jsxA11yPlugin.configs.recommended.rules,
      "react-compiler/react-compiler": "error",
      "shadcn/require-static-classes": "error",
      "shadcn/no-unknown-classes": "error",
      "shadcn/no-arbitrary-values": [
        "error",
        {
          deny: [
            "[overflow-wrap:anywhere]",
            "w-[1400px]",
            "max-w-[1400px]",
            "w-[900px]",
            "max-w-[900px]",
            "px-[5%]",
            "px-[20%]",
            "px-[30%]",
            "ring-[3px]",
            "min-w-[8rem]",
            "rounded-[28px]",
          ],
        },
      ],
      "prettier/prettier": "error",
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
      // New rules added in eslint-plugin-react-hooks v7 — downgraded until addressed
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/error-boundaries": "warn",
    },
  },
  prettierConfig,
  {
    files: [
      "@/components/ui/**/*.{js,mjs,cjs,jsx,ts,tsx}",
      "src/components/{login,search}/**/*.{js,mjs,cjs,jsx,ts,tsx}",
      "src/components/application/YearInReview.tsx",
      "app/\\[locale\\]/{about,badges,builds,consultants,login,privacy-policy,setup,terms-and-conditions,year-in-review}/**/*.{js,mjs,cjs,jsx,ts,tsx}",
    ],
    rules: {
      "shadcn/no-arbitrary-values": ["error", { allow: [] }],
    },
  },
  {
    files: ["**/*.{js,mjs,cjs,jsx,ts,tsx}"],
    // These providers specify the SVG fill colors for their logos.
    ignores: ["src/components/login/{Gitlab,Google,Kde}Logo.tsx"],
    rules: {
      "shadcn/no-raw-colors": ["error", { scanAllStrings: true }],
    },
  },
  {
    files: ["**/*.{js,mjs,cjs,jsx,ts,tsx}"],
    // Server-rendered images do not load the frontend stylesheet.
    ignores: ["app/api/{appOgImage,yearInReviewOgImage,badge}/**/route.tsx"],
    rules: {
      "shadcn/no-inline-styles": "error",
    },
  },
  {
    files: ["@/components/ui/sonner.tsx"],
    rules: {
      "shadcn/no-unknown-classes": ["error", { allow: ["toaster"] }],
    },
  },
  {
    rules: {
      curly: ["error", "all"],
    },
  },
)
