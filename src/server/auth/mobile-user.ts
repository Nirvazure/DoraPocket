import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { getSupabaseUrl, getSupabasePublishableKey } from '@/lib/supabase/config'
import { readSessionUser } from './user-sync'
import { bearer } from './mobile'

export async function verifyMobileUser(request: Request) {
  const token = bearer(request)
  if (!token) return null
  const supabase = createClient(getSupabaseUrl(), getSupabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const { data, error } = await supabase.auth.getUser(token)
  if (error && (!error.status || error.status >= 500 || error.status === 429))
    throw new Error('Mobile authentication unavailable')
  if (error || !data.user) return null
  return { subject: data.user.id, user: await readSessionUser(data.user) }
}
