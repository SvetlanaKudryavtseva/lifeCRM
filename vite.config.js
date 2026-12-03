import { defineConfig } from 'vite'

export default defineConfig({
  // КРИТИЧЕСКИ ВАЖНО для GitHub Pages!
  // Без этой строки после публикации сайт будет показывать белый экран.
  base: '/lifeCRM/',

  server: {
    port: 3000,  // Открывать на этом порту
    open: true   // Автоматически открывать браузер
  }
})
