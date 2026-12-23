import process from 'node:process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    tailwindcss(),
    react()
  ],
  // GitHub Pages는 /easyDOE/ 아래, Vercel(VERCEL=1로 빌드)은 도메인 루트에서 열린다.
  base: process.env.VERCEL ? '/' : '/easyDOE/',
})
