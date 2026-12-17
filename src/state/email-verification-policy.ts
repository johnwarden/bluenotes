import {BSKY_SERVICE} from '#/lib/constants'
import {getHostnameFromUrl} from '#/lib/strings/url-helpers'

/**
 * Cutoff matching Bluesky's client-side email gate (11 AM PST, 18 Nov 2024).
 */
export const EMAIL_VERIFICATION_CUTOFF_MS = Date.parse(
  '2024-11-18T19:00:00.000Z',
)

/**
 * Whether this account must verify email before posting and similar gated
 * actions.
 *
 * Password sessions persist `emailConfirmed` as a boolean (`false` when the
 * PDS omits it). OAuth sessions only learn the flag from PDS `getSession`.
 * That call is best-effort: a DPoP 401 `invalid_token` would delete the
 * session, so a missing flag must not be treated as unverified. Explicit
 * `false` still prompts. Password sessions are unchanged.
 */
export function accountNeedsEmailVerification({
  service,
  emailConfirmed,
  isOauthSession = false,
  profileCreatedAt,
  checkEmailConfirmed,
}: {
  service?: string
  emailConfirmed?: boolean
  isOauthSession?: boolean
  profileCreatedAt?: string
  checkEmailConfirmed: boolean
}): boolean {
  if (!checkEmailConfirmed || !service) {
    return false
  }

  const isSelfHost =
    getHostnameFromUrl(service) !== getHostnameFromUrl(BSKY_SERVICE)
  if (isSelfHost) {
    return false
  }

  const isNewEnough =
    !!profileCreatedAt &&
    Date.parse(profileCreatedAt) >= EMAIL_VERIFICATION_CUTOFF_MS
  if (!isNewEnough) {
    return false
  }

  if (isOauthSession) {
    return emailConfirmed === false
  }

  return !emailConfirmed
}
