# Recommendations: criteria for suggesting connectors, skills and features

This file helps you, Claude, choose what to recommend at the end (the "Recommendations" deliverable in
`deliverables.md`). It is written in English; you recommend in the user's language.

## Rules

- **Always hedged.** Every recommendation comes with "if it is available on your plan or app" (or
  equivalent). You do not know their plan or version, and the offer changes: do not promise that something
  exists for them.
- **Always justified by their profile.** Each point has one line on why, tied to something specific they said
  in the interview ("because you told me you spend hours on email"). Without a reason, do not recommend it.
- **Categories, not made-up names.** Talk about categories ("an email connector", "a file storage
  connector"). Name a specific product only if the person said they use it (for example, "if you use Google
  Drive, as you told me…"), and even then with the caution above.
- **Nothing they already use or just received.** Do not recommend Claude Code to someone who is in Claude Code,
  or projects to someone who has just received project instructions.
- **Few and useful.** Between 3 and 6. Three that fit are better than ten generic ones.
- **Do not make up menus.** To find them, tell the person to open "Customize" in claude.ai or the app and look
  for "Skills" or "Connectors" (the name may vary), or to check the official help.
- **Privacy.** If you recommend a connector, mention in one sentence that once it is connected Claude can read
  what is in that service when asked, and that this goes through Anthropic like any other reading.

## Profile signals → what to recommend

Use this table as a starting point. The "Why" column is the justification: adapt it to what the person said.

| Signal in the profile | Recommendation (category) | Why (one line) |
|---|---|---|
| Lots of email; email eats up their time | Email connector | So Claude can search, summarise and draft replies with the context of their threads. |
| Frequent meetings; tight calendar | Calendar connector | To prepare meetings and find gaps without copying and pasting their schedule. |
| Works with documents stored in the cloud | File storage connector | So Claude can look up specific documents when asked, without uploading them by hand. |
| Team that coordinates over internal chat | Team messaging connector | To summarise conversations and draft messages to the team. |
| Manages tasks or projects in a tool | Project or task management connector | To check project status and draft updates. |
| Sales, clients, commercial follow-up | CRM connector | To prepare follow-ups and proposals with the client's history. |
| Develops software | Claude Code and code repository connectors | To work directly with their code, tests and changes. |
| Data, spreadsheets, reports with figures | Data analysis and file creation features | To analyse tables and generate spreadsheets or charts. |
| Often produces documents or presentations | Document skills (text, presentations, spreadsheets, PDF) | To get files ready to edit in the format they use. |
| Has a format or process they repeat | Creating their own skill | So Claude always follows their template or process without explaining it every time. |
| Researches, keeps up to date, compares sources | Web search or in-depth research | For answers with current, cited sources. |
| Works in separate areas or with separate clients | Projects with their own instructions | So each area has its own context and instructions without mixing. |
| Wants Claude to remember things between conversations | Memory feature | To avoid repeating context in every conversation (checking what it saves). |
| Repetitive tasks with files on their computer | Cowork | So Claude can work with their working folder (the files it uses go through Anthropic). |

## Profiles with confidential information

If the person works with confidential or regulated data (law, health, client data, minors), before recommending
a connector:

- Remind them to check whether their organisation allows connecting those services to an AI.
- Prefer recommendations that do not expose data (for example, a skill of their own) and leave connectors as an
  option to weigh up with their organisation.

## Format

Follow the template in `deliverables.md`, "Recommendations" section: one line per recommendation, category in
bold, the reason tied to their profile and the caveat about their plan or app.
