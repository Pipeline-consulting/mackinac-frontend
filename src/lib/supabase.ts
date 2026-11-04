import { createClient } from '@supabase/supabase-js'
import { env } from './env'

const supabaseUrl = env.VITE_SUPABASE_URL!
const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY!

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true
  }
})

export function supabaseFunctionUrl(name: string): string {
  return `${supabaseUrl.replace(/\/$/, '')}/functions/v1/${name}`
}

// Add debug logging
console.log('Supabase URL:', supabaseUrl)
console.log('Supabase configured') 