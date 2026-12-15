import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

import react from '@vitejs/plugin-react-swc'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),

  ],
  //School
  //base: '/~arazm/Personal_projects_mlpknxdsjbk/junalive/',
  // Cloudflare Pages sets VITE_BASE=/ ; locally and on the school server the old path is used.
  base: process.env.VITE_BASE || '/~arazm/Personal_projects_mlpknxdsjbk/junalive/',
})
