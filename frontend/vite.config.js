import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  if (process.env.VERCEL === '1') {
    const origin = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL?.trim()
    if (!origin || !URL.canParse(origin) || new URL(origin).protocol !== 'https:') {
      throw new Error('Set VITE_API_URL to the HTTPS backend origin in Vercel before building.')
    }
  }
  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 3001,
      proxy: {
        '/api': {
          target: 'http://localhost:8000',
          changeOrigin: true,
        },
      },
    },
  }
})
