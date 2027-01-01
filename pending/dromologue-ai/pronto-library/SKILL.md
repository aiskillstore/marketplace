---
name: pronto-library
description: Search Dromopronto's library, collect the practices and measures you want, check the collection and deliver it into your project as a signed bundle, from the command line or over MCP.
---

# Dromopronto library

This skill needs one of two things, and works with either. The first is the `pronto-hub` command, from the `pronto-hub` Python package (`pip install pronto-hub`); sign in once with its `login` operation, which opens the browser and keeps the sign-in for this user only. The second is the hub's MCP server at `https://dromopronto.ai/mcp`, connected as a remote MCP server; the person signs in and consents when it is first used. When both are present, prefer the MCP server for searching and collecting, and the command for installing, because only the command writes files and checks them on this machine. The section at the end names the command and the tool for every operation.

Dromopronto holds practices (what a team does, each with its tests) and measures (how a practice is shown to be working). They are published in libraries, each a versioned pack with an owner, a licence and a SHA-256 digest. Dromologue's libraries and community libraries are free to deliver with a free account. Anyone may search; a visitor who has not signed in sees a preview of each item.

## Find what the person needs

Search with the person's own words first, then narrow by kind (practice, measure or skill), discipline, perspective, domain, owner, licence or library. Skills carry tags under three categories, people, processes and platforms: narrow by `category`, and by `tag` for a finer tag such as `managers`, `meetings` or `excel`, in the words the person uses for their role, task or tool. Every result carries its item's version. Read a result in full before proposing it. When the person asks for something proved, keep only practices a measure proves. When the person has not signed in, say which results are previews and that a free account reads and delivers them in full; do not describe a preview as the whole practice.

## Keep what the person holds up to date

Every skill, practice and measure has a version, and each skill's download carries `pronto.json` saying its library, version and tags. When the person asks whether their skills are current, read the `pronto.json` files in their skills folder and ask with `update_check`, or run `pronto-hub updates FOLDER`. Tell them which have a newer version and give the download for each; install a new version only when they say so. When the person owns a skill and asks to change its tags, set them with `skill_tag` or `pronto-hub tag`: Dromopronto publishes the pack's next version with the same files, and the skill keeps its version.

## Gather a collection

A collection is a named list of picks kept in the person's workspace. A pick is `LIBRARY/ITEM` or `LIBRARY/ITEM@VERSION`, where the item is a practice, a discipline (all of its practices) or a measure. A collection includes measures or excludes them, as the person chooses; `LIBRARY/proving` picks every measure of a measure library that proves a picked practice. Create the collection, add and remove picks as the person decides, and export it when they want to keep the list beside their project. A delivery that includes measures also carries the `pronto-measure-setup` skill: once it is installed, follow that skill to connect each measure to the person's own data and result store, which happens on their machine and never through the hub.

## Check it before delivery

Resolve the collection before every delivery. A collection that does not resolve lists every fault: a version that no longer exists, a pack that fails the core's checks, two versions of one library, a measure that proves a practice only in versions the collection does not hold, or libraries that clash. Report each fault in the person's terms and fix it with them; never deliver around one. A pack the workspace may not deliver says why, and how to change that. A pick behind the latest version says whether the newer one is a major, minor or patch change; move a library's picks to its latest version only when the person agrees, and resolve again afterwards.

## Deliver it

Install into the person's project folder unless they ask for a file. Installing checks Dromopronto's signature over the bundle before writing anything: a changed, added or missing file, or a signature by any key not published with Dromopronto, refuses the whole bundle. It refuses to overwrite a file that an earlier install did not write unless the person says so, removes files an earlier install wrote that the new bundle no longer holds, merges a short block into `AGENTS.md` between its markers, and records what it wrote in `pronto/installed.json`. When the person's tools read skills from a folder of their own, name that folder too, so the delivered skills are copied there. A delivery is recorded at the hub whether it goes ahead or is refused, and the list of deliveries is the person's proof of what they received and under which licence.

Through the MCP server, a delivery returns a link that works once, for ten minutes. To install from it, download the zip, unpack it into a new empty folder outside the project, and verify the signature over its `pronto/` folder with the release check of the `pronto` runtime (named at the end). Stop and say so if the check refuses it. Only then copy `pronto/` into the project and merge the block in `AGENTS.md` between its markers.

After installing, check the libraries against `pronto/practices.lock.json` with the lock check of the `pronto` runtime, when it is present (named at the end). Report what was written, what was removed and the delivery number. Never print or store a sign-in token, and never pass one to another tool.

## Add the person's own packs

Every pack names its licence in its manifest, chosen by its owner: CC BY 4.0 by default, any licence on the SPDX list by its identifier, or terms of the owner's own named `LicenseRef-OWNER-NAME` with their full text in `licence_text`. Ask the person which licence they want before adding a pack, and tell them the default if they have no view. A private pack can be offered to every registered user by submitting one of its versions for publication, which is free. Show the person the submitter's grant, word for word, and send its version only when they accept it; never accept it for them. A reviewer approves or rejects the submission, and a rejection gives its reason; a correction is a new version, submitted again. Withdrawing takes a version out of search and new collections, and everyone who received it keeps their copy and its licence.

In an organisation's workspace a submission is a request. It waits until an administrator has turned publication on and the organisation's one approver approves it, accepting the grant for the organisation; the hub's reviewer then decides as for anyone. Only the approver or an administrator withdraws an organisation's published version, which stays in its private marketplace.

A person may rate a practice or measure of a community pack once it has been delivered to them, from one to five stars, with no text; never one of their own workspace's packs. Rate only when they ask, with the stars they choose, and never on their behalf otherwise. Search can sort by rating (`sort` rating) and keep only items rated at least so many stars (`min_rating`); each match shows its average and how many ratings it rests on, so say when an average rests on few.

When the skills, practices and measures a person publishes have received 50 diamonds in ratings from other people, they get a year of the plan free, once per person; if they already pay, the year is added. A rating counts while the version it rates is still published; the person's own ratings and ratings from members of the pack's workspace never count, and one rater counts for at most 5 diamonds, so the 50 come from at least ten people. The year is given automatically when they next sign in or open their account or rewards page. Show them their total with `reward_status` (`pronto-hub rewards`), which gives each pack's diamonds and never who rated; never suggest ways around the rules, and never rate on anyone's behalf to help them reach 50.

When a person finds a published community pack that looks unlawful, breaches the terms or carries a licence it may not, they can report it with a reason. Send the report only in their words and only when they ask; the pack stays visible until one of the hub's reviewers dismisses the report or hides the pack, and a hidden pack's submitter is told why.

A person who keeps their own practices and measures in a GitHub repository links it to their workspace instead of adding packs one by one. Write the repository's publishing file and a first pack folder with `pronto-hub init-source --owner OWNER`, edit the pack there (or declare a folder of skills with `"layout": "skills"`, laid out as `skills/<group>/discipline-<name>/` beside a `manifest.json` that names each skill's perspective, and the hub builds it and sets its version from what changed), and run `pronto-hub check-source` until it passes: it reads and checks the repository exactly as the hub's sync does. Link the repository once, as an administrator of the workspace who may push to it, after the hub's GitHub App is installed on it. Each sync reads the branch at its newest commit, stores each changed pack as a new version that records the commit, skips an unchanged one, and refuses a change that keeps a stored version number; the result appears on the commit in GitHub as a check run, with each fault's file. A pack whose `sync` is `auto` in the publishing file is synced when the person pushes to the linked branch, at most thirty times an hour; any other pack waits for a sync by hand. While a repository is linked, its packs change only through a sync from it. A pack whose `publish` is `on-tag` is submitted for publication when the person pushes a tag `<pack id>-v<version>` naming a version a sync has stored; it needs `"grant"` in the publishing file set to the version of the submitter's grant, which only the person may add after reading the grant with `pronto-hub submit --status`, never you. The tag submits as the person who linked the repository, under the same rules as any submission: a paid plan, and in an organisation a request for its approver. A refused tag, or one naming no stored version, appears with the repository's syncs.

A workspace adds packs under its own owner identifier: two to 31 lowercase letters and digits, the prefix of every pack it adds. It is registered once and never changes, so ask the person for it rather than choosing one. Check a pack locally with the `pronto-authoring` skill first; the hub reruns the same submission tests and refuses the pack with every failure, or stores it private to the workspace. A private pack is the workspace's own to view, collect and deliver without a plan, and nobody else can find it. In an organisation's workspace the label is the owner identifier, and its packs go into the organisation's private marketplace, which only its registered people can find. Act in the workspace the person means: the command and each token act in one, named when the person signed in or consented. Never change a pack's owner to have it accepted, and never describe a private pack as published.

## Every operation, by command

Each operation has a command and an MCP tool, backed by the same hub operation; either is enough. `ID` is a collection's number, `PICK` is `LIBRARY/ITEM[@VERSION]`, and `--hub URL` points either command at another hub.

| Operation | Command | MCP tool |
|---|---|---|
| sign in | `pronto-hub login` | consent when first connected |
| who am I | `pronto-hub status` | not needed: each tool acts for the person who consented |
| sign out | `pronto-hub logout` | end the grant on the hub's account page |
| search | `pronto-hub search WORDS --kind practice --discipline DISCIPLINE --proved yes` | `library_search` |
| view | `pronto-hub search` prints each result as far as the plan allows | `library_view`, or the `pronto://practice/...` and `pronto://measure/...` resources |
| list collections | `pronto-hub collection list` | `collection_list` |
| create a collection | `pronto-hub collection create NAME --measures include --pick PICK` | `collection_create` |
| show a collection | `pronto-hub collection export ID` | `collection_show` |
| add picks | `pronto-hub collection add ID PICK` | `collection_change` with `add` |
| remove picks | `pronto-hub collection remove ID PICK` | `collection_change` with `remove` |
| rename | `pronto-hub collection rename ID NAME` | `collection_change` with `name` |
| include or exclude measures | `pronto-hub collection measures ID include` | `collection_change` with `measures` |
| import a pick list | `pronto-hub collection import FILE --name NAME` | `collection_create` with its picks |
| copy | `pronto-hub collection copy ID NAME` | `collection_copy` |
| delete | `pronto-hub collection delete ID` | `collection_delete` |
| resolve | `pronto-hub collection resolve ID` | `collection_resolve` |
| move to the latest version | `pronto-hub collection upgrade ID LIBRARY` | `collection_change` with `upgrade` |
| install into a folder | `pronto-hub install ID --into FOLDER --skills FOLDER` (add `--force` only when the person says so) | `collection_deliver` with target `folder` |
| deliver as a file | `pronto-hub deliver ID --file FILE` | `collection_deliver` with target `file` |
| list deliveries | `pronto-hub deliveries` | `delivery_list` |
| list your workspaces | `pronto-hub workspace list` | `workspace_list` |
| show an organisation's profile | `pronto-hub workspace show WORKSPACE` | `workspace_show` |
| create an organisation workspace | `pronto-hub workspace create ORG --name NAME --label LABEL` | `workspace_create` |
| register the owner identifier | `pronto-hub owner OWNER` | `workspace_owner` |
| add a pack of your own, or a new version of one | `pronto-hub add FILE` | `pack_add` |
| add a new version and submit it for the library in one step | `pronto-hub add FILE --accept-grant GRANT` | `pack_add` with `grant` |
| list your own packs and where each version stands | `pronto-hub packs` | `pack_list` |
| remove a version of your own pack, or the whole pack (ask the person first) | `pronto-hub remove LIBRARY [VERSION]` | `pack_remove` |
| start a source repository | `pronto-hub init-source --owner OWNER --into FOLDER` | (on the person's machine only) |
| check a source repository | `pronto-hub check-source FOLDER` | (on the person's machine only) |
| list linked repositories | `pronto-hub source list` | `source_list` |
| link a repository | `pronto-hub source link OWNER/NAME` | `source_link` |
| unlink a repository | `pronto-hub source unlink ID` | `source_unlink` |
| sync a repository now | `pronto-hub sync ID` | `source_sync` |
| read a repository's syncs | `pronto-hub sync ID --status` | `source_syncs` |
| read the grant and your submissions | `pronto-hub submit --status` | `submission_list` |
| submit a version for publication | `pronto-hub submit LIBRARY VERSION --accept-grant GRANT` | `submission_create` |
| withdraw a submission or a published version | `pronto-hub withdraw ID` | `submission_withdraw` |
| rate an item delivered to you, or change the rating | `pronto-hub rate LIBRARY VERSION ITEM STARS` | `rating_set` |
| withdraw a rating | `pronto-hub rate LIBRARY ITEM --withdraw` | `rating_withdraw` |
| list your favourite skills | `pronto-hub favourite --list` | `favourite_list` |
| add a skill to your favourites | `pronto-hub favourite LIBRARY SKILL` | `favourite_add` |
| take a skill off your favourites | `pronto-hub favourite LIBRARY SKILL --remove` | `favourite_remove` |
| list your ratings | `pronto-hub rate --list` | `rating_list` |
| get a link to buy the workspace's plan for a year | `pronto-hub plan checkout organisation --seats 5` | `plan_checkout` |
| get a link to manage or cancel the plan | `pronto-hub plan manage` | `plan_manage` |
| see your diamonds towards the contributor's reward | `pronto-hub rewards` | `reward_status` |
| check which held items have a newer version | `pronto-hub updates FOLDER` | `update_check` |
| set the tags of a skill you own | `pronto-hub tag LIBRARY SKILL "people/managers, processes/hiring"` | `skill_tag` |
| report a published community pack | `pronto-hub report LIBRARY VERSION --reason TEXT` | `library_report` |
| decide an organisation's publication request, as its approver | `pronto-hub publication ID approve --accept-grant GRANT` | `submission_decide` |
| turn an organisation's publication on and assign its approver | `pronto-hub workspace settings WORKSPACE --publication on --approver LOGIN` | `workspace_settings` |
| check the lock | `pronto library verify-lock --repo FOLDER` | none: run it where the files are |
| check the signature | `pronto release verify FOLDER` | none: run it where the files are |
