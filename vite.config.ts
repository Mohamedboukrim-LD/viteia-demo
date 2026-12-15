import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // MapLibre starts its tile worker as an ES module (see EuMap.tsx)
  worker: { format: 'es' },
})
