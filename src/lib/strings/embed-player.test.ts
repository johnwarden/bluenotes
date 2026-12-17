import {Dimensions} from 'react-native'

/*
 * embed-player.ts reads IS_WEB at call time, so a getter lets each test pick
 * the platform. The mock-prefixed name is required by jest's factory scope rule.
 */
let mockIsWeb = false
jest.mock('#/env', () => ({
  get IS_WEB() {
    return mockIsWeb
  },
}))

import {
  type EmbedPlayerType,
  getEmbedPlayerMediaType,
  getPlayerAspect,
  parseEmbedPlayerFromUrl,
} from '#/lib/strings/embed-player'

const YOUTUBE_WATCH = 'https://www.youtube.com/watch?v=videoId'
const TWITCH_CHANNEL = 'https://www.twitch.tv/channelName'

function stubWebLocation({
  origin,
  hostname,
}: {
  origin: string
  hostname: string
}) {
  const host = new URL(origin).host
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: {
      origin,
      host,
      hostname,
    },
  })
}

beforeEach(() => {
  mockIsWeb = false
})

describe.each([
  'https://youtu.be/videoId',
  'https://www.youtube.com/watch?v=videoId',
])('YouTube start time for %s', videoUrl => {
  it.each([
    ['1h', 3600],
    ['2m', 120],
    ['1h3s', 3603],
    ['90', 90],
    ['90s', 90],
  ])('converts t=%s to %i seconds', (timestamp, seconds) => {
    const url = new URL(videoUrl)
    url.searchParams.set('t', timestamp)

    expect(parseEmbedPlayerFromUrl(url.href)?.playerUri).toBe(
      `https://bsky.app/iframe/youtube.html?videoId=videoId&start=${seconds}`,
    )
  })

  it.each([null, '', 'invalid', '-30', '1m30sfoo'])(
    'defaults to zero for missing or invalid t=%s',
    timestamp => {
      const url = new URL(videoUrl)
      if (timestamp !== null) url.searchParams.set('t', timestamp)

      expect(parseEmbedPlayerFromUrl(url.href)?.playerUri).toBe(
        'https://bsky.app/iframe/youtube.html?videoId=videoId&start=0',
      )
    },
  )
})

describe.each(['staging.freemix.fm', 'app.freemix.fm'])(
  'FreeMix tracks on %s',
  host => {
    const actor = 'remixer.pds.staging.freemix.fm'
    const rkey = '3mx5yed3u7m2u'

    it.each(['', '/', '?ref=share#player'])(
      'embeds an actor-qualified track with suffix %s',
      suffix => {
        expect(
          parseEmbedPlayerFromUrl(
            `https://${host}/track/${actor}/${rkey}${suffix}`,
          ),
        ).toEqual({
          type: 'freemix_track',
          source: 'freemix',
          playerUri: `https://${host}/embed/${actor}/${rkey}`,
        })
      },
    )

    it.each([
      `/track/${actor}/${rkey}/tree`,
      `/track/${actor}/invalid`,
      `/track/${actor}/3mx5yed3u7m21`,
      `/track/${actor}`,
      `/track/${rkey}`,
      `/track//${rkey}`,
      `/profile/${actor}/${rkey}`,
    ])('does not embed unsupported path %s', path => {
      expect(parseEmbedPlayerFromUrl(`https://${host}${path}`)).toBeUndefined()
    })
  },
)

it.each(['freemix.fm', 'www.freemix.fm', 'staging.freemix.fm.example.com'])(
  'does not embed FreeMix tracks on unsupported host %s',
  host => {
    expect(
      parseEmbedPlayerFromUrl(
        `https://${host}/track/remixer.pds.staging.freemix.fm/3mx5yed3u7m2u`,
      ),
    ).toBeUndefined()
  },
)

describe('getEmbedPlayerMediaType', () => {
  it.each<
    readonly [EmbedPlayerType, ReturnType<typeof getEmbedPlayerMediaType>]
  >([
    ['youtube_video', 'video'],
    ['youtube_short', 'video'],
    ['twitch_video', 'video'],
    ['vimeo_video', 'video'],
    ['spotify_song', 'audio'],
    ['soundcloud_set', 'audio'],
    ['apple_music_album', 'audio'],
    ['bandcamp_track', 'audio'],
    ['freemix_track', 'audio'],
    ['giphy_gif', 'gif'],
    ['flickr_album', 'other'],
  ])('classifies %s as %s', (type, expected) => {
    expect(getEmbedPlayerMediaType(type)).toBe(expected)
  })
})

describe('getPlayerAspect', () => {
  afterEach(() => jest.restoreAllMocks())

  it('updates portrait video sizing when the app window is resized', () => {
    const dimensions = jest.spyOn(Dimensions, 'get')
    const params = {type: 'youtube_short', hasThumb: true, width: 600} as const

    dimensions.mockReturnValue({
      width: 1024,
      height: 1366,
      scale: 2,
      fontScale: 1,
    })
    expect(getPlayerAspect(params)).toEqual({aspectRatio: (9 / 16) * 1.5})

    dimensions.mockReturnValue({
      width: 1024,
      height: 599,
      scale: 2,
      fontScale: 1,
    })
    expect(getPlayerAspect(params)).toEqual({aspectRatio: (9 / 16) * 1.75})
    expect(dimensions).toHaveBeenLastCalledWith('window')

    dimensions.mockReturnValue({
      width: 744,
      height: 1133,
      scale: 2,
      fontScale: 1,
    })
    expect(getPlayerAspect(params)).toEqual({aspectRatio: (9 / 16) * 1.5})
  })

  it('preserves the placeholder aspect without a thumbnail', () => {
    expect(
      getPlayerAspect({type: 'youtube_short', hasThumb: false, width: 600}),
    ).toEqual({aspectRatio: 16 / 9})
  })
})

describe('parseEmbedPlayerFromUrl YouTube iframe host', () => {
  it('uses bsky.app on native (WebView loads the URI top-level)', () => {
    mockIsWeb = false

    const params = parseEmbedPlayerFromUrl(YOUTUBE_WATCH)

    expect(params?.playerUri).toBe(
      'https://bsky.app/iframe/youtube.html?videoId=videoId&start=0',
    )
  })

  it('uses the Blue Notes origin on web, not bsky.app', () => {
    mockIsWeb = true
    stubWebLocation({
      origin: 'https://bluenotes.social',
      hostname: 'bluenotes.social',
    })

    const params = parseEmbedPlayerFromUrl(YOUTUBE_WATCH)

    expect(params?.playerUri).toBe(
      'https://bluenotes.social/iframe/youtube.html?videoId=videoId&start=0',
    )
    expect(params?.playerUri).not.toContain('bsky.app')
  })

  it('uses the current origin for local web (localhost:8100)', () => {
    mockIsWeb = true
    stubWebLocation({
      origin: 'http://localhost:8100',
      hostname: 'localhost',
    })

    const params = parseEmbedPlayerFromUrl(YOUTUBE_WATCH)

    expect(params?.playerUri).toBe(
      'http://localhost:8100/iframe/youtube.html?videoId=videoId&start=0',
    )
  })
})

describe('parseEmbedPlayerFromUrl Twitch parent hostname', () => {
  it('uses localhost on native', () => {
    mockIsWeb = false

    const params = parseEmbedPlayerFromUrl(TWITCH_CHANNEL)

    expect(params?.playerUri).toContain('parent=localhost')
  })

  it('uses the current hostname on Blue Notes web', () => {
    mockIsWeb = true
    stubWebLocation({
      origin: 'https://bluenotes.social',
      hostname: 'bluenotes.social',
    })

    const params = parseEmbedPlayerFromUrl(TWITCH_CHANNEL)

    expect(params?.playerUri).toContain('parent=bluenotes.social')
    expect(params?.playerUri).not.toContain('parent=bsky.app')
  })
})
