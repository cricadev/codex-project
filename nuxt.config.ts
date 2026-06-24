export default defineNuxtConfig({
  compatibilityDate: '2024-11-01',
  devtools: { enabled: true },
  modules: ['@nuxtjs/tailwindcss', '@vueuse/nuxt', '@nuxtjs/color-mode'],
  css: ['~/assets/css/main.css'],
  colorMode: {
    classSuffix: '',
    preference: 'dark',
    fallback: 'dark'
  },
  app: {
    head: {
      title: 'Neon Reminders',
      meta: [
        {
          name: 'description',
          content: 'A cyberpunk Nuxt reminder app with browser persistence, alarms, and text to speech.'
        },
        { name: 'theme-color', content: '#050816' }
      ]
    }
  }
})
