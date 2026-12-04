import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // Vendor code changes rarely; a separate hashed chunk stays cached on
        // phones across app releases. No change to what runs or when.
        codeSplitting: {
          groups: [{ name: 'vendor', test: /node_modules[\\/](react|react-dom|scheduler|@supabase)[\\/]/ }],
        },
      },
    },
  },
})
