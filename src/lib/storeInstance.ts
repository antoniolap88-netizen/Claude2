import { createDemoStore } from './demoStore'
import { createSupabaseStore } from './supabaseStore'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const store = url && key ? createSupabaseStore(url, key) : createDemoStore((import.meta.env.VITE_DEMO_PIN as string) || '1234')
