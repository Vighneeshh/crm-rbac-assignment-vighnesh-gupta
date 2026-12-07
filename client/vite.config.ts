import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // The frontend calls /api/...; Vite forwards it to the Express server.
    proxy: { '/api': 'http://localhost:4000' },
  },
})
