/* Lightweight client-side rate limiter (in-memory)
 * Records timestamps of recent actions and prevents repeated actions
 * within a configured cooldown window. Not a replacement for server-side
 * rate limiting, but provides quick client-side anti-abuse UX.
 */
import { createScopedLogger } from '@/services/logging'

const log = createScopedLogger('rateLimiter')

const lastAttempt: Record<string, number> = {}

export function canPerform(actionKey: string, cooldownMs = 1000): boolean {
  const now = Date.now()
  const last = lastAttempt[actionKey] ?? 0
  if (now - last < cooldownMs) {
    return false
  }
  return true
}

export function recordAttempt(actionKey: string) {
  lastAttempt[actionKey] = Date.now()
}

export function attempt(actionKey: string, cooldownMs = 1000): boolean {
  if (!canPerform(actionKey, cooldownMs)) {
    log.warn('Rate limit triggered', { actionKey, cooldownMs })
    return false
  }
  recordAttempt(actionKey)
  return true
}

export default { canPerform, recordAttempt, attempt }
