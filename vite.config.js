import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    proxy: {
      // 这里的 '/api' 只是一个代号，告诉浏览器：
      // 凡是发往 '/api' 的请求，都帮我偷偷转发到 Dify 的服务器去
      '/api': {
        target: 'https://api.dify.ai/v1', // Dify 的官方 API 地址
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
        headers: {
          // 这一行有时候需要，有时候不需要，加上保险
          referer: 'https://api.dify.ai/' 
        }
      }
    }
  }
})