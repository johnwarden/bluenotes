import {type OAuthSession} from '@atproto/oauth-client-browser'
import {describe, expect, it, jest} from '@jest/globals'

import {
  isOauthAppViewGetProfilePath,
  isOauthGetSessionPath,
  oauthAgentToSessionAccount,
  oauthResumeSession,
  protectOauthSessionFromAppViewGetProfile,
  protectOauthSessionFromGetSessionInvalidToken,
  publicAppViewGetProfileUrl,
  toPublicAppViewProfileUrl,
} from '../oauth-agent'
import {restoreOAuthSession} from '../oauth-client'
import {type SessionAccount} from '../types'

// oauth-agent imports age-assurance + analytics, which pull session UI and
// reanimated/worklets (`loadUnpackersWithCode`) under jest-expo/ios.
jest.mock('#/ageAssurance/data')
jest.mock('#/analytics', () => ({
  features: {
    refresh: () => Promise.resolve(),
  },
}))
jest.mock('../moderation', () => ({
  configureModerationForAccount: jest.fn(),
}))
jest.mock('../oauth-client', () => ({
  restoreOAuthSession: jest.fn(),
  revokeOAuthSession: jest.fn(() => Promise.resolve()),
  isLocalOAuthRevokeInProgress: () => false,
  subscribeOAuthSessionDeleted: () => () => {},
}))

const storedAccount: SessionAccount = {
  service: 'https://bsky.social',
  did: 'did:plc:alice',
  handle: 'alice.test',
  isOauthSession: true,
}

function oauthSession(overrides?: {
  getTokenInfo?: () => Promise<{
    aud: string
    sub: string
    scope: string
    iss: string
  }>
  fetchHandler?: (pathname: string, init?: RequestInit) => Promise<Response>
}) {
  return {
    did: 'did:plc:alice',
    serverMetadata: {issuer: 'https://bsky.social'},
    getTokenInfo:
      overrides?.getTokenInfo ??
      (() =>
        Promise.resolve({
          aud: 'https://truffle.us-east.host.bsky.network',
          sub: 'did:plc:alice',
          scope: 'atproto transition:generic',
          iss: 'https://bsky.social',
        })),
    fetchHandler: overrides?.fetchHandler,
  }
}

function mockPublicProfileFetch(handle: string | null, ok = true) {
  return jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok,
    json: () => Promise.resolve(handle ? {handle} : {}),
  } as Response)
}

describe('oauthAgentToSessionAccount', () => {
  it('skips getSession when fetchHandler is missing and never uses DPoP getProfile', async () => {
    const fetchMock = mockPublicProfileFetch('jonathanwarden.com')
    const agent = {
      configureProxy: jest.fn(),
      com: {
        atproto: {
          server: {
            getSession: jest.fn(() =>
              Promise.reject(new Error('getSession must not run for OAuth')),
            ),
          },
        },
      },
      app: {
        bsky: {
          actor: {
            getProfile: jest.fn(() =>
              Promise.reject(
                new Error('DPoP getProfile must not run for OAuth'),
              ),
            ),
          },
        },
      },
    }

    try {
      const account = await oauthAgentToSessionAccount(
        agent,
        oauthSession() as unknown as OAuthSession,
      )

      expect(account).toMatchObject({
        did: 'did:plc:alice',
        handle: 'jonathanwarden.com',
        isOauthSession: true,
        pdsUrl: 'https://truffle.us-east.host.bsky.network',
        emailConfirmed: undefined,
      })
      expect(agent.com.atproto.server.getSession).not.toHaveBeenCalled()
      expect(agent.app.bsky.actor.getProfile).not.toHaveBeenCalled()
      expect(fetchMock).toHaveBeenCalledWith(
        publicAppViewGetProfileUrl('did:plc:alice'),
        expect.objectContaining({method: 'GET'}),
      )
    } finally {
      fetchMock.mockRestore()
    }
  })

  it('falls back to the DID when public getProfile fails', async () => {
    const fetchMock = mockPublicProfileFetch(null, false)
    const agent = {
      configureProxy: jest.fn(),
      com: {
        atproto: {
          server: {
            getSession: jest.fn(),
          },
        },
      },
      app: {
        bsky: {
          actor: {
            getProfile: jest.fn(() => Promise.reject(new Error('Unavailable'))),
          },
        },
      },
    }

    try {
      const account = await oauthAgentToSessionAccount(
        agent,
        oauthSession() as unknown as OAuthSession,
      )

      expect(account.did).toBe('did:plc:alice')
      expect(account.handle).toBe('did:plc:alice')
      expect(account.isOauthSession).toBe(true)
      expect(agent.com.atproto.server.getSession).not.toHaveBeenCalled()
      expect(agent.app.bsky.actor.getProfile).not.toHaveBeenCalled()
    } finally {
      fetchMock.mockRestore()
    }
  })

  it('reads email fields from PDS getSession when fetchHandler succeeds', async () => {
    const fetchMock = mockPublicProfileFetch('alice.test')
    const fetchHandler = jest.fn((_pathname: string, _init?: RequestInit) =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            did: 'did:plc:alice',
            handle: 'alice.test',
            email: 'alice@example.com',
            emailConfirmed: true,
            emailAuthFactor: false,
          }),
        ),
      ),
    )

    try {
      const account = await oauthAgentToSessionAccount(
        {},
        oauthSession({fetchHandler}) as unknown as OAuthSession,
      )

      expect(fetchHandler).toHaveBeenCalledWith(
        '/xrpc/com.atproto.server.getSession',
        expect.objectContaining({method: 'GET'}),
      )
      expect(account.email).toBe('alice@example.com')
      expect(account.emailConfirmed).toBe(true)
      expect(account.emailAuthFactor).toBe(false)
    } finally {
      fetchMock.mockRestore()
    }
  })

  it('leaves email fields unset when getSession fails', async () => {
    const fetchMock = mockPublicProfileFetch('alice.test')
    const fetchHandler = jest.fn((_pathname: string, _init?: RequestInit) =>
      Promise.resolve(new Response('nope', {status: 401})),
    )

    try {
      const account = await oauthAgentToSessionAccount(
        {},
        oauthSession({fetchHandler}) as unknown as OAuthSession,
      )

      expect(fetchHandler).toHaveBeenCalled()
      expect(account.email).toBeUndefined()
      expect(account.emailConfirmed).toBeUndefined()
      expect(account.emailAuthFactor).toBeUndefined()
    } finally {
      fetchMock.mockRestore()
    }
  })
})

describe('protectOauthSessionFromAppViewGetProfile', () => {
  it('matches getProfile but not getProfiles', () => {
    expect(
      isOauthAppViewGetProfilePath(
        '/xrpc/app.bsky.actor.getProfile?actor=did:plc:alice',
      ),
    ).toBe(true)
    expect(
      isOauthAppViewGetProfilePath(
        'https://pds.example/xrpc/app.bsky.actor.getProfile?actor=did:plc:alice',
      ),
    ).toBe(true)
    expect(
      isOauthAppViewGetProfilePath('/xrpc/app.bsky.actor.getProfiles'),
    ).toBe(false)
  })

  it('rewrites PDS getProfile URLs onto public AppView', () => {
    expect(
      toPublicAppViewProfileUrl(
        'https://truffle.us-east.host.bsky.network/xrpc/app.bsky.actor.getProfile?actor=did:plc:alice',
      ),
    ).toBe(
      'https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=did:plc:alice',
    )
  })

  it('routes getProfile through public AppView so DPoP 401 cannot delStored', async () => {
    const inner = jest.fn((_pathname: string, _init?: RequestInit) =>
      Promise.resolve(new Response('nope', {status: 401})),
    )
    const session: {
      fetchHandler: (pathname: string, init?: RequestInit) => Promise<Response>
    } = {fetchHandler: inner}
    protectOauthSessionFromAppViewGetProfile(session)
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}'))

    try {
      await session.fetchHandler(
        '/xrpc/app.bsky.actor.getProfile?actor=did:plc:alice',
        {method: 'GET'},
      )
      expect(inner).not.toHaveBeenCalled()
      expect(fetchMock).toHaveBeenCalledWith(
        'https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=did:plc:alice',
        expect.objectContaining({method: 'GET'}),
      )

      await session.fetchHandler('/xrpc/com.atproto.server.getSession', {
        method: 'GET',
      })
      expect(inner).toHaveBeenCalled()
    } finally {
      fetchMock.mockRestore()
    }
  })
})

describe('protectOauthSessionFromGetSessionInvalidToken', () => {
  it('matches getSession paths including absolute PDS URLs', () => {
    expect(isOauthGetSessionPath('/xrpc/com.atproto.server.getSession')).toBe(
      true,
    )
    expect(
      isOauthGetSessionPath(
        'https://truffle.us-east.host.bsky.network/xrpc/com.atproto.server.getSession',
      ),
    ).toBe(true)
    expect(
      isOauthGetSessionPath('/xrpc/com.atproto.server.createSession'),
    ).toBe(false)
  })

  it('strips invalid_token from getSession 401 so fetchHandler will not delStored', async () => {
    const dpopFetch = jest.fn(
      (_input: RequestInfo | URL, _init?: RequestInit) =>
        Promise.resolve(
          new Response('{}', {
            status: 401,
            headers: {
              'WWW-Authenticate': 'DPoP error="invalid_token"',
            },
          }),
        ),
    )
    const session = {dpopFetch}
    protectOauthSessionFromGetSessionInvalidToken(session)

    const res = await session.dpopFetch(
      'https://truffle.us-east.host.bsky.network/xrpc/com.atproto.server.getSession',
    )
    expect(res.status).toBe(401)
    expect(res.headers.get('WWW-Authenticate')).toBeNull()
  })

  it('does not strip invalid_token from unrelated 401s', async () => {
    const dpopFetch = jest.fn(
      (_input: RequestInfo | URL, _init?: RequestInit) =>
        Promise.resolve(
          new Response('{}', {
            status: 401,
            headers: {
              'WWW-Authenticate': 'DPoP error="invalid_token"',
            },
          }),
        ),
    )
    const session = {dpopFetch}
    protectOauthSessionFromGetSessionInvalidToken(session)

    const res = await session.dpopFetch(
      'https://truffle.us-east.host.bsky.network/xrpc/com.atproto.repo.createRecord',
    )
    expect(res.headers.get('WWW-Authenticate')).toContain('invalid_token')
  })
})

describe('oauthResumeSession', () => {
  it('dispatches expired when OAuth restore throws', async () => {
    const restore = restoreOAuthSession as jest.MockedFunction<
      typeof restoreOAuthSession
    >
    restore.mockRejectedValue(new Error('session gone'))
    const onSessionChange = jest.fn()

    await expect(
      oauthResumeSession(storedAccount, onSessionChange),
    ).rejects.toThrow('session gone')

    expect(onSessionChange).toHaveBeenCalledWith(
      expect.objectContaining({session: null}),
      'did:plc:alice',
      'expired',
    )
  })
})
