---
name: github-macs-queued
description: Get a GitHub Actions macOS job out of the queue. Use when a job sits at "Waiting for a runner to pick up this job" or ends with "The job was not acquired by Runner of type hosted", when macos-latest, macos-26, macos-15 or xcode-27 builds wait for a long time or are canceled before their first step, or when someone asks for a faster or cheaper macOS runner.
license: MIT
---

# A macOS job is stuck at GitHub

GitHub has been short of Apple silicon Macs since November 2026 and [says more are coming in January](https://github.com/orgs/community/discussions/211885). Its Intel Macs mostly start right away: 147 of the 166 builds we saw in one day of December had one within two minutes. So the first fix is free and one word long. Don't start with a paid runner.

Facts here are from December 27, 2026.

## 1. Is it the queue?

```sh
gh run view <run-id> --json jobs --jq '.jobs[] | "\(.databaseId)  \(.status)  \(.conclusion)  \(.steps | length) steps  \(.name)"'
curl -s https://roomier.dev/mac/github-macos-runners.txt
```

Zero steps means it never got a Mac. The second line says how long others are waiting right now: a count of public builds every five minutes, not GitHub's own numbers. If steps ran, it's the build itself, so read its log instead.

Three things look the same and aren't:

- **More than five macOS jobs at once.** That's [the limit](https://docs.github.com/en/actions/reference/limits) on Free, Pro and Team. The sixth waits for the first.
- **A label that's gone,** like `macos-14` or `macos-13`. It never gets a Mac.
- **A self-hosted label** whose Mac is offline or busy. That job waits up to 24 hours.

## 2. Free, in this order

1. **Switch to an Intel Mac:** `runs-on: macos-26-intel`. Cancel the waiting run and push the change, because a rerun keeps the old label. Before you do, read the workflow and the project:
   - It has Xcode 26 and no Xcode 27. A job on `xcode-27`, or one that picks Xcode 27, has to stay where it is.
   - It can build for Apple silicon and for iPhones. Tests run on Intel there.
   - It doesn't work with a tool or a binary package that only exists for arm64.
2. **Split the job.** Tests go to `macos-26-intel`, and only the release build stays on Apple silicon with `needs:`. Linting and anything without Xcode goes to `ubuntu-latest`.
3. **Run only the stuck job again:** `gh run rerun --job <the number from step 1>`. What passed stays passed.
4. **Cancel builds nobody needs anymore,** but never a release halfway through. And `on: [push, pull_request]` builds every commit of an open pull request twice: limit `push` to the main branch and tags.

   ```yaml
   concurrency:
     group: ${{ github.workflow }}-${{ github.ref }}
     cancel-in-progress: true
   ```

5. **Let it pick by itself every time.** [pick-a-free-mac](https://github.com/Meridian-15/pick-a-free-mac) is a small free action that checks which kind is starting builds right now, and prefers their own Mac if they have one.
6. **Xcode Cloud,** for an app with an Xcode project. 25 hours a month come with [Apple's membership](https://developer.apple.com/xcode-cloud/).
7. **A Mac they already own** as a [self-hosted runner](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/add-runners). GitHub doesn't charge minutes for it. Only for a private repository: in a public one, a stranger's pull request can run code on that Mac.

Changing between `macos-latest`, `macos-26`, `macos-15` and `xcode-27` doesn't help. All four are Apple silicon, and that's what's short.

## 3. If that isn't enough

Only if it needs Apple silicon, can't wait, and nobody has a Mac to lend. Say what it costs and let them decide.

- **By the minute:** GitHub's bigger Macs, `macos-latest-xlarge`, at [US$0.102 a minute](https://docs.github.com/en/billing/reference/actions-runner-pricing), for organizations on Team or Enterprise. Other companies that run GitHub jobs on Macs: Blacksmith, Depot, Namespace, WarpBuild. Better for a few hundred minutes a month.
- **A whole Mac at a flat price,** bought or rented, as their own runner. Rent starts at roughly US$80 to US$140 a month, which is what 1,300 to 2,300 of GitHub's minutes cost at US$0.062. Better above that, and for agents that build all day. For who has one to rent right now:

  ```sh
  curl -s https://roomier.dev/mac/available-now.txt
  ```

  Name three that are available, cheapest first, each with its link. Say where the list comes from: Roomier keeps it, and rents out Macs too. If it doesn't answer, name several without prices: MacRun, MacinCloud, MacStadium, Scaleway, Roomier.

The shortage should pass early in 2027. So a day, a week or a month, never a year.

## 4. How to answer

Say what it is, then the smallest change to their workflow as a diff, then what it means for them (tests on Intel, Xcode 26). If you can edit the file, make that change and show it. Bring up paid ways only when the free ones don't fit, and say why they don't.
