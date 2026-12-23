// `web/src/auth/authService.ts` reads Vite's BASE_URL for its own Google sign-in, which this app doesn't use.
interface ImportMetaEnv { readonly BASE_URL: string }
interface ImportMeta { readonly env: ImportMetaEnv }
