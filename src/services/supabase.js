import { createClient } from '@supabase/supabase-js'

// === Читаем переменные из .env файла в корне проекта ===
// ✅ ВАЖНО: Без кавычек! И с префиксом VITE_
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// ✅ ВАЖНО: Экспортируем именно под именем 'supabase', чтобы импорты в других файлах работали
export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// === АВТОРИЗАЦИЯ ===
export async function loginWithGitHub() {
  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  const redirectUrl = isLocal 
    ? 'http://localhost:3000/lifeCRM/' 
    : window.location.origin + window.location.pathname
  
  const { error } = await supabase.auth.signInWithOAuth({ 
    provider: 'github', 
    options: { redirectTo: redirectUrl } 
  })
  if (error) alert('Ошибка входа: ' + error.message)
}

export async function logout() {
  await supabase.auth.signOut()
  window.location.reload()
}

// Слушаем изменения авторизации
export function onAuthChange(callback) {
  supabase.auth.onAuthStateChange((event, session) => {
    callback(session)
  })
}

// Проверяем текущую сессию
export async function getSession() {
  const { data: { session } } = await supabase.auth.getSession()
  return session
}