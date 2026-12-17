import {hasProposedNotes as hasProposedNotesFromLabels} from '#/lib/community-notes/labels'
import {dangerousGetPostShadow} from '#/state/cache/post-shadow'
import {type app} from '#/lexicons'

/**
 * `hasProposedNotes` plus the optimistic post-shadow flag. Lives in its own
 * module so session setup can import labeler DIDs / label helpers without
 * loading post-shadow (Lightbox -> reanimated -> worklets).
 */
export function hasProposedNotes(post: app.bsky.feed.defs.PostView): boolean {
  const shadow = dangerousGetPostShadow(post)
  if (shadow?.hasOptimisticProposedNote) {
    return true
  }
  return hasProposedNotesFromLabels(post)
}
