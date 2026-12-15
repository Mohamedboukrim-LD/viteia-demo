/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE?: string;
  /** "false" when the base is a real API: no mock-only headers */
  readonly VITE_API_MOCK?: string;
}
