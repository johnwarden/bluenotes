import {
  getActionFromState as getActionFromStateDefault,
  type LinkingOptions,
} from '@react-navigation/native'

import {getStateFromPath as getNavigationStateFromPath} from '#/lib/routes/get-state-from-path'
import {getCurrentRoute} from '#/lib/routes/helpers'
import {
  type RootNavigatorParams,
  type RouteParams,
  type State,
} from '#/lib/routes/types'
import {IS_NATIVE} from '#/env'
import {stripWidgetTopicParams} from '#/features/trendingWidget/links'
import {router} from '#/routes'

/**
 * `LINKING` has no `config`, so on its own `getActionFromState` doesn't know
 * that Home is the HomeTab stack's initial route. For the [Home, screen] state
 * that `getStateFromPath` builds for most links, it then resets the whole
 * HomeTab stack, remounting Home and losing its feeds and scroll position.
 * With this, a link opens the screen on top of the existing stack, or on top of
 * Home if the stack hasn't mounted yet. It is defined at module scope so that
 * `getActionFromState` can cache what it derives from it.
 */
const NATIVE_LINK_ACTION_CONFIG = {
  screens: {
    HomeTab: {initialRouteName: 'Home'},
    CommunityNotesTab: {initialRouteName: 'CommunityNotes'},
  },
}

export const LINKING = {
  // TODO figure out what we are going to use
  // note: `bluesky://` is what is used in app.config.js
  prefixes: ['bsky://', 'bluesky://', 'https://bsky.app'],

  getPathFromState(state: State) {
    // find the current node in the navigation tree
    const node = getCurrentRoute(state)

    // build the path
    const route = router.matchName(node.name)
    if (typeof route === 'undefined') {
      return '/' // default to home
    }
    return route.build((node.params || {}) as RouteParams)
  },

  getStateFromPath(rawPath: string) {
    // `useIntentHandler` has already logged a click from the widget
    const path = stripWidgetTopicParams(rawPath)
    return getNavigationStateFromPath(path, {isNative: IS_NATIVE})
  },

  getActionFromState(state, options) {
    return getActionFromStateDefault(
      state,
      IS_NATIVE ? NATIVE_LINK_ACTION_CONFIG : options,
    )
  },
} satisfies LinkingOptions<RootNavigatorParams>

/** Use the same URL-to-action conversion for warm and cold notifications. */
export function getNavigationActionFromPath(path: string) {
  const state = LINKING.getStateFromPath(path)
  return state ? LINKING.getActionFromState(state, undefined) : undefined
}
