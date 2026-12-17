# Branching Strategy

- tooling: Development Tooling. Minimal tooling useful when working on all branches. Can be removed in the future (e.g. before pull requests)
- community-notes-feature: The pure community notes feature. Meant to be submit as a future pull-request to Bluesky. Keep development tooling, improvements to other parts of codebase, and Bluenotes brand-related stuff out of this
- bluenotes-rebrand: pure branding, plus changes necessary to make code deployable as independent app

                        upstream/main
                             |
                             |
                             V
                          tooling
                        ↙         ↘
                      ↙             ↘
                    ↙                 ↘
                  ↙                     ↘
           bluenotes-rebrand   community-notes-feature
                  ↘                     ↙
                    ↘                 ↙
                      ↘             ↙
                        ↘         ↙
                          release

# Landing a rewritten branch (one commit, no force-push of the target)

Do **not** force-push `tooling`, `community-notes-feature`, `bluenotes-rebrand`, or `release`. Rewritten history is not an ancestor of those tips, so GitHub reports `mergeable_state=dirty` and skips pull_request CI until the PR head is a child of the target **without changing the tree**.

On the cursor/* branch, after the rebased tree is ready:

    git fetch origin
    NEW=$(git commit-tree HEAD^{tree} -p origin/<target> -m "$(cat <<'EOF'
    <one-line subject>

    <body>
    EOF
    )")
    git reset --hard "$NEW"
    git push --force-with-lease origin <cursor-branch>

`<target>` is `tooling`, `community-notes-feature`, `bluenotes-rebrand`, or `release`. Force-pushing the cursor/* PR branch is fine. Never push those four protected branches.

The result is one commit whose tree is the rebased tip and whose parent is the target's current HEAD. GitHub then sees a clean / fast-forwardable PR and runs pull_request CI. Squash-merge lands that tree as one commit on the target. That squash commit **is** HEAD of the target.

Do not skip this step and assume squash already works on a rewritten history.

# Ongoing sync

Keep `tooling` current on `upstream/main`, then rebase both working lines onto `tooling`. This is not a release assemble. Do that on `cursor/*` branches, then land with `commit-tree` + squash as above. Never `git push --force` the four protected branches.

    git fetch
    git checkout -b cursor/tooling-onto-upstream origin/tooling
    git rebase upstream/main
    NEW=$(git commit-tree HEAD^{tree} -p origin/tooling -m 'Rebase tooling onto upstream/main')
    git reset --hard "$NEW"
    git push -u origin cursor/tooling-onto-upstream
    # squash-merge the PR into tooling

    git checkout -b cursor/community-notes-onto-tooling origin/community-notes-feature
    git rebase origin/tooling   # or the cursor/tooling content tip if tooling has not landed
    NEW=$(git commit-tree HEAD^{tree} -p origin/community-notes-feature -m 'Rebase community-notes-feature onto tooling')
    git reset --hard "$NEW"
    git push -u origin cursor/community-notes-onto-tooling

    git checkout -b cursor/rebrand-onto-tooling origin/bluenotes-rebrand
    git rebase origin/tooling
    NEW=$(git commit-tree HEAD^{tree} -p origin/bluenotes-rebrand -m 'Rebase bluenotes-rebrand onto tooling')
    git reset --hard "$NEW"
    git push -u origin cursor/rebrand-onto-tooling

# Release assemble

Use `./prepare-release-interactive.sh`. It rebases onto the pinned Bluesky release tag (`BLUESKY_RELEASE_TAG`, default `1.140.0` in the script; override via that env var or the first argument). Do not use floating `upstream/main` for that assemble. It does **not** force-push `tooling`, `community-notes-feature`, or `bluenotes-rebrand` — land those via cursor/* + `commit-tree` + squash. Assemble `release` on a cursor branch (reset to `bluenotes-rebrand`, merge `community-notes-feature`), `git commit-tree HEAD^{tree} -p origin/release`, squash-land. Deploy is `just deploy` (or the push-to-`release` Fly workflow).
