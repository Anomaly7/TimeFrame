import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
// VITE_BASE=/demo/ builds the demo copy served at www.timeframecalender.com/demo (Sam, 2026-12-02).
export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
})
