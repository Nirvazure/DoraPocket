import { verifySession } from '@/server/auth/dal'
import { verifyMobileUser } from '@/server/auth/mobile-user'

export function verifyRecommendationUser(request?: Request) {
  return request?.headers.has('authorization') ? verifyMobileUser(request) : verifySession()
}
