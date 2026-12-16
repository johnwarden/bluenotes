import {describe, expect, it} from '@jest/globals'

import {accountNeedsEmailVerification} from '#/state/email-verification-policy'

const BSKY = 'https://bsky.social'
const AFTER_CUTOFF = '2024-11-22T00:00:00.000Z'
const BEFORE_CUTOFF = '2024-11-17T00:00:00.000Z'

describe('accountNeedsEmailVerification', () => {
  it('prompts a password session when emailConfirmed is missing or false', () => {
    expect(
      accountNeedsEmailVerification({
        service: BSKY,
        emailConfirmed: undefined,
        profileCreatedAt: AFTER_CUTOFF,
        checkEmailConfirmed: true,
      }),
    ).toBe(true)
    expect(
      accountNeedsEmailVerification({
        service: BSKY,
        emailConfirmed: false,
        profileCreatedAt: AFTER_CUTOFF,
        checkEmailConfirmed: true,
      }),
    ).toBe(true)
  })

  it('does not prompt a password session when email is confirmed', () => {
    expect(
      accountNeedsEmailVerification({
        service: BSKY,
        emailConfirmed: true,
        profileCreatedAt: AFTER_CUTOFF,
        checkEmailConfirmed: true,
      }),
    ).toBe(false)
  })

  it('does not prompt an OAuth session when emailConfirmed is unknown', () => {
    expect(
      accountNeedsEmailVerification({
        service: BSKY,
        emailConfirmed: undefined,
        isOauthSession: true,
        profileCreatedAt: AFTER_CUTOFF,
        checkEmailConfirmed: true,
      }),
    ).toBe(false)
  })

  it('does not prompt an OAuth session when email is confirmed', () => {
    expect(
      accountNeedsEmailVerification({
        service: BSKY,
        emailConfirmed: true,
        isOauthSession: true,
        profileCreatedAt: AFTER_CUTOFF,
        checkEmailConfirmed: true,
      }),
    ).toBe(false)
  })

  it('still prompts an OAuth session when email is explicitly unconfirmed', () => {
    expect(
      accountNeedsEmailVerification({
        service: BSKY,
        emailConfirmed: false,
        isOauthSession: true,
        profileCreatedAt: AFTER_CUTOFF,
        checkEmailConfirmed: true,
      }),
    ).toBe(true)
  })

  it('does not prompt self-hosted, pre-cutoff, or flag-disabled accounts', () => {
    expect(
      accountNeedsEmailVerification({
        service: 'https://example.com',
        emailConfirmed: false,
        profileCreatedAt: AFTER_CUTOFF,
        checkEmailConfirmed: true,
      }),
    ).toBe(false)
    expect(
      accountNeedsEmailVerification({
        service: BSKY,
        emailConfirmed: false,
        profileCreatedAt: BEFORE_CUTOFF,
        checkEmailConfirmed: true,
      }),
    ).toBe(false)
    expect(
      accountNeedsEmailVerification({
        service: BSKY,
        emailConfirmed: false,
        profileCreatedAt: AFTER_CUTOFF,
        checkEmailConfirmed: false,
      }),
    ).toBe(false)
  })
})
