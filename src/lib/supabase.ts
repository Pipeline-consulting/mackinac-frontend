import { createClient } from '@supabase/supabase-js'
import { env } from './env'

const supabaseUrl = env.VITE_SUPABASE_URL || 'https://jcfjsvbdugtabrvrbvgk.supabase.co'
const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpjZmpzdmJkdWd0YWJydnJidmdrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM3ODA5MzEsImV4cCI6MjA2OTM1NjkzMX0.QqpoOMdhdZTtH-s3avl76W2Dm9IzwywdieSk7Lv2kQo'

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true
  }
})

// Add debug logging
console.log('Supabase URL:', supabaseUrl)
console.log('Supabase configured') 