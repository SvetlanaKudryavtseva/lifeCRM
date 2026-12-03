import { createClient } from '@supabase/supabase-js'

// === НАСТРОЙКИ SUPABASE ===
const SUPABASE_URL = 'https://vjkflhtxldvzkftihwbe.supabase.co'
const SUPABASE_KEY = 'sb_publishable_Cep_oOOpe8Rpio2-uiEwhQ_X1n8JsVO'

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY)

// === АВТОРИЗАЦИЯ ===
export async function loginWithGitHub() {
  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  const redirectUrl = isLocal 
    ? 'http://localhost:3000/lifeCRM/' 
    : window.location.origin + window.location.pathname
  
  const { error } = await sb.auth.signInWithOAuth({ 
    provider: 'github', 
    options: { redirectTo: redirectUrl } 
  })
  if (error) alert('Ошибка входа: ' + error.message)
}

export async function logout() {
  await sb.auth.signOut()
  window.location.reload()
}

// Слушаем изменения авторизации
export function onAuthChange(callback) {
  sb.auth.onAuthStateChange((event, session) => {
    callback(session)
  })
}

// Проверяем текущую сессию
export async function getSession() {
  const { data: { session } } = await sb.auth.getSession()
  return session
}