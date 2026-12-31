import 'server-only'

import { cache } from 'react'
import { redirect } from 'next/navigation'
import { readSessionUser } from '@/server/auth/user-sync'
import { getSupabaseCurrentUser, toSessionPayload } from '@/server/auth/session'

export const verifySession = cache(async () => {
  const authUser = await getSupabaseCurrentUser()
  if (!authUser) return null
  const user = await readSessionUser(authUser)
  return { ...toSessionPayload(authUser), user, isAuth: true as const }
})

export const getCurrentUserOrNull = cache(async () => (await verifySession())?.user ?? null)

export async function requireCurrentUser() {
  const session = await verifySession()
  if (!session?.user) {
    redirect('/login')
  }
  return session.user
}
