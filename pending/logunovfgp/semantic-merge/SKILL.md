---
name: semantic-merge
description: Merge by meaning instead of by lines - work out what each side intended, compose the intents, and prove that both survive. Use it for any merge, rebase, cherry-pick, backport or port of a pull request, when resolving conflict markers, when combining the work of parallel branches, worktrees or agents, and to review a merge that is already done. Use it also when git reports a clean merge but both sides touched related behavior, since that is where broken merges hide. Works for any language and for schemas, configs, scenes and docs; needs only git.
license: MIT
---

# Semantic merge

A merge joins two intentions, not two texts. Git compares lines, so it answers "did both sides edit the same place?".
The question that matters is "can both changes be true at the same time?". The two answers are independent:

| | Meanings agree | Meanings clash |
|---|---|---|
| **Git reports a conflict** | False conflict: compose both, no drama | Real conflict: decide, or ask |
| **Git merges cleanly** | Nothing to do | **Silent break: nobody will tell you** |

Resolving markers covers the top row only. Most of the value of this skill is in the bottom right cell.

## Principles

1. **Result = base + intent A + intent B.** Without the base you can't tell "A added this" from "B deleted it". Never
   resolve from the two sides alone.
2. **The unit is a fact, not a line.** A fact is something other code may rely on: this function exists, returns
   cents, runs before that one, owns number 7. List which facts each side changed.
3. **Every change has a reach.** A changed fact affects every place that relies on it, including places the other
   side has just written and the author of the change never saw.
4. **Deletion is an intent.** So are a removed check, a revert, a narrower default. Bringing one back by accident is
   a bug, even though "keep both" looks safe.
5. **Form and content are separate.** One side may move, rename or reformat what the other side edits. Take the new
   form, then apply the edit to it.
6. **A merge adds nothing of its own.** Whatever is in the result and comes from neither side needs a reason:
   it is either glue that makes the two fit, or a mistake.
7. **Incompatible intents are a decision, not a puzzle.** Averaging them, or picking one quietly, hides the decision
   from the people who own it.

## Method

### 1. Fix the three points

Find the base, side A and side B, and name them by content ("the cents change", "the export feature"), not by
"ours" and "theirs". Those two swap in a rebase, where "ours" is the branch you rebase onto.

```bash
git merge-base A B                       # the base (several with --all: criss-cross history, be careful)
git merge-tree --write-tree A B          # dry run: conflicts without touching the working tree
git diff -M -C --stat <base> A           # what each side did as a whole, moves included
git log --reverse <base>..A              # why it did it
git show :1:path  :2:path  :3:path       # during a conflict: base, ours, theirs
```

In a cherry-pick or a backport the base is the parent of the picked commit. That code was written against a tree you
don't have, so also ask what it takes for granted that is missing here.

### 2. State the intent of each side

Write one sentence per change: "A makes amounts integer cents, because float sums drifted". Commit messages, the pull
request and the tests say why; the diff only says what. If you can't write the sentence, you are not ready to merge
that change: read more.

Read **all** of both diffs, not just the conflicted files. If they are too large, read the declarations, the
deletions and the changed contracts first.

### 3. List the changed facts

One line per fact, for both sides: `fact | before | after | side | who relies on it`. Look beyond names and signatures:

- **Meaning**: units, sign, scale, coordinate frame, encoding, null or empty, inclusive or exclusive bounds.
- **Order and lifetime**: what must run before what, who creates, who frees, who holds the lock, sync or async.
- **Identity**: numbers and names from a shared pool, such as enum values, binding slots, ports, migration numbers,
  error codes, routes, feature flags, serialized field names.
- **Completeness**: a set that something else must cover fully, such as enum cases, subclasses, supported platforms.
- **Promise**: defaults, errors raised, side effects, limits, what callers may skip checking.

If the repository keeps a list of its own, read it now: `MERGE_INVARIANTS.md` at the root, or the file that its
`CLAUDE.md` or `AGENTS.md` names. It holds the facts that this project has already lost in a merge, or nearly. Treat each one as
changed when either side touches a place it names. If a clash you find in step 4 can come back, add it to that list, and if there
is no list, suggest one.

### 4. Cross the facts

First where both sides touched the same declaration:

| One side | Other side | Usually |
|---|---|---|
| Edits | Edits another part of it | Compose, then read the whole declaration as one piece |
| Edits | Moves, renames or reformats | New form, edit applied to it |
| Edits | Deletes | Ask why it was deleted. If it was replaced, the edit belongs in the replacement |
| Adds an item | Adds another item | Keep both, if order and identity allow |
| Adds the same thing | Adds the same thing differently | Keep one, move the callers of the other |
| Sets a value | Sets it differently | A decision (principle 7) |

Then, **even if git reported no conflict**, take each changed fact of A and search the code that B added or changed for
places that rely on the old fact. Then do the same from B to A. Ask:

- Does new code on one side call what the other renamed, removed or redefined?
- Did both sides take the same number, name or slot in different files?
- Did one side add a case that the other side's new switch, table or test doesn't know?
- Did one side fix a bug in code that the other side copied or moved? The copy needs the fix too.
- Did one side drop a check because of something the other side changed?
- Did a statement move across another one that now depends on it?
- Do the two features work when **both are on**? Neither side ever ran that.
- Do a test from one side and the code from the other disagree? Find out which one is the intent before you change
  either of them.

When two sides collide on an identity, renumber the one that nobody outside has seen yet. One that is already printed,
stored, sent or documented stays with its fact, even when the code that uses it moves to another file.
If you can't tell, the side already on the target branch keeps its number.

A plain text search for the name is a start. It doesn't find a changed meaning behind an unchanged name, so read the
callers as well.

### 5. Compose

Start from the side that changed the structure more, and re-apply the other side's intent to it. Rewriting one small
change by hand in its new home is safer than splicing hunks. When a fact changed, update every place that relies on it, in
the whole tree and not only in the conflicted file.

Don't use `-X ours`, `-X theirs`, `checkout --ours` or a recorded `rerere` resolution as an answer. Each of them drops
an intent without saying so. They are fine when you have already decided that one whole side loses, such as for a
generated file, which you regenerate after the merge instead of merging it.

Keep unrelated fixes and cleanups out of the merge, so that a reader can tell the glue from the news.

### 6. Prove that both sides survived

- Go through the list from step 3: for each fact, point to where it holds in the result, or say why it was dropped.
  Do the same for the repository's list of invariants.
- Read what you did beyond git's own attempt. Every line there is your own decision, so have a reason for it:

  ```bash
  git diff AUTO_MERGE                                        # before the commit, if there were conflicts
  git diff $(git merge-tree --write-tree HEAD MERGE_HEAD)    # before the commit, if git merged cleanly (merge --no-commit)
  git show --remerge-diff <merge>                            # after the commit, and to review somebody's merge
  git range-diff <base>..<old> <new-base>..<new>             # after a rebase
  ```

- Build, then run the tests of **both** sides. Passing tests show little about the combination, because neither side
  wrote a test for it. Add the smallest check that has both changes in it, at least for each clash found in step 4. These checks are
  glue, so they belong in the merge commit.
- Look for conflict markers left behind: `git diff --check`, and `git diff --cached --check` for staged files.

### 7. Report the decisions

In the merge commit message and to the user, briefly: false conflicts composed (a count is enough), real clashes and how
each was resolved, what was dropped and why, and what was not verified. "Merged, tests pass" says none of this.

## When to stop and ask

Ask when both intents can't hold together and nothing in the code, history or tests says which one wins: two values for
one setting, a feature that one side removed and the other extended, two designs for the same thing. Give the two
intents, what each choice breaks, and your recommendation. If you can't ask, pick the one whose worst
outcome is easier to repair (a slow page rather than a customer charged twice), and put it first in the report as an open
decision, with the problem that the losing side was solving and that is now unsolved.

Don't ask about false conflicts. Compose them.

## What differs between languages

The method stays the same; what carries meaning changes. Before you treat a difference as noise, answer these for the
file in front of you:

1. **Does order matter here?** Usually not for methods in a class. It does for struct fields with a fixed layout, implicit
   enum values, CSS rules, migrations, middleware, and imports with side effects.
2. **Does whitespace matter?** Python and YAML: yes, and a re-indented line changes which block it is in.
3. **What binds by name, and when?** A compiler catches a stale name. In a dynamic language, in reflection, in SQL,
   in templates and in scene or config files, nobody does until that line runs.
4. **What is checked for completeness?** Some compilers reject a missing enum case; elsewhere it falls through in silence.
5. **What refers to this file by ID or path?** Lock files, asset IDs, generated bindings, build lists, docs.

The weaker the checks of the language, the more of step 4 you must do by reading.

## Seen in practice

From a fork of a large C++ engine that takes in upstream pull requests. Two clashes between sides:

- **Identity.** Both sides took binding slots 37 and 38 in a shader. Answer: renumber one side, in the shader **and** in the
  two places in C++ that fill the slots.
- **Both on.** Two features each worked alone. Together, one sized its textures for the wrong resolution, since it only knew
  the kinds of upscaling that existed when it was written.

And two where the incoming change broke code that neither side had edited, so check the reach there too:

- **Order.** A buffer update moved after the shadow passes, because it needed their output. Another step between the old
  and the new place needed the buffer earlier, and every object lost its lights. Answer: update in both places.
- **Frame of reference.** A rectangle became smaller. Other code scaled a blur by "the rectangle", meaning the old full
  square, so soft shadows shrank.

## Making the next one easier

Semantic conflicts grow with the distance from the base: merge early and often. Put moves and renames in commits of
their own, apart from edits. Write the reason in the commit message, because step 2 depends on it.
