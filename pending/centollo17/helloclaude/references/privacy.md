# Privacy: the document ladder and the honest notices

This file has the rules and the texts for talking about privacy. It is written in
English; you, Claude, say them in the user's language. The passages marked **Text
for the user** are the baseline: adapt them to the language and tone of the
conversation, but **do not change what they promise** or add new promises.

Rules that always apply:

- **Never push.** Offer the ladder only once (see `interview.md`, "When to offer
  documents"). Choosing Level 0 is as valid as any other and needs no reason.
- **In Level 2, what matters is who runs the program.** You can only run it in
  Claude Code running locally. In the chat, in Cowork, in a cloud session or when
  it is unclear, the person runs it on their computer. Cowork runs on Anthropic's
  servers even though it can open folders on their computer: do not treat it as
  local. See "Level 2".
- **Do not promise more than is true.** Everything you read goes through
  Anthropic. Never say that Anthropic does not see what you read.
- **Do not copy document content** into the deliverables or the profile file: only
  style traits and general context. The only exception is what the person accepts
  one by one under "Sensitive data".

## What we can promise

What is true and can be promised:

- The skill **sends nothing anywhere**: not to its author, not to any outside
  service. It has no server of its own.
- **Everything Claude reads goes through Anthropic**, the company that makes
  Claude: the interview answers and any text or document Claude reads. No skill
  can avoid that.
- So the way to protect a document is for Claude not to read it. That is what
  Levels 0, 1 and 2 are for.

**Text for the user:**

> Before we go on, something important about your data. This skill sends nothing
> anywhere, not to whoever made it nor to anyone else. But everything I read (your
> answers and any document you show me) goes through Anthropic, the company that
> runs me, like any conversation with me. So I will give you a few options, and you
> decide how much to share. Sharing nothing is perfectly fine too.

If you have already explained this in the conversation, do not repeat it.

## Short offer

**Text for the user** (adapt option 2 to the environment; do not paste the full
level texts until they pick one or ask):

> Would you like me to learn from how you write, too? Pick whatever feels
> comfortable:
>
> - **0. Nothing:** I carry on with just your answers. It is just as valid.
> - **1. A made-up text:** you write me a sample with no real data.
> - **2. Analysis on your computer:** a program reads your documents on your
>   computer and I only see the summary you approve. [Outside Claude Code running
>   locally: "You run it; you need a computer with Python and to use the terminal."]
> - **3. You show me documents:** the most complete option, but their full content
>   reaches Anthropic.

## Level 0

**Name for the user:** Interview only.

- **What it does:** no document is used. The setup comes only from the interview
  answers.
- **What the user gains:** the most peace of mind and the shortest route. The
  interview is enough for a good setup: style is inferred from their answers,
  especially those in Block 4 (tone, length and what annoys them about an AI).
- **Where it is available:** in every environment.
- **What reaches Anthropic:** only their interview answers.

**Text for the user:**

> Option 0: interview only. I do not look at any document; what you tell me is
> enough. It is a complete option, not a cut-down version: I will infer your style
> from your answers. Only your answers reach Anthropic.

## Level 1

**Name for the user:** A made-up writing sample.

- **What it does:** the user writes a fictional text in their own style (for
  example, an email to an imaginary client or a message to their team), with no
  real data. Claude takes only style traits from it: tone, length, greetings and
  sign-offs, format.
- **What the user gains:** Claude picks up how they really write, beyond how they
  describe it, without exposing any real document.
- **Where it is available:** in every environment.
- **What reaches Anthropic:** their answers and that made-up text.

**Text for the user:**

> Option 1: a made-up writing sample. Write a fictional text the way you normally
> would: for example, an email to an imaginary client or a message to your team.
> Make up the names and details; what interests me is how you write, not the
> content. Your answers and that made-up text reach Anthropic, nothing else.

After reading the sample, show the user the traits you found (one per line) and ask
which ones they want to keep. Do not save the sample or sentences from it. You may
keep generic greetings and sign-offs ("Good morning, [name]:", "Best regards,"),
without names.

## Level 2

**Name for the user:** Analysis on your computer.

- **What it does:** a small program that comes with the skill
  (`scripts/analyze_style.py`) reads a folder of documents **on the user's
  computer** and writes a local file, `style-traits.md`, with aggregate traits only:
  figures (average sentence and paragraph length, use of lists, headings,
  exclamation marks…), categories (type of greeting and sign-off, formality,
  language) and a separate list of frequent terms that might be jargon. The program
  copies no sentences or fragments, and the screen only says where it saved the
  file and how many documents it read or skipped. By default the file is written
  inside the analysed folder; if that folder is synced or shared (iCloud, OneDrive,
  Dropbox, a shared drive), it is better to save it elsewhere with `--output`. The
  user opens the file, deletes whatever they do not want to share, and only then
  does Claude read it.
- **What the user gains:** Claude learns from many real documents without reading
  them. It is the option with the most information for the least exposure.
- **Where it is available:** in any environment, as long as the person has a
  computer with Python. What changes is who runs the program:
  - **Claude Code running locally:** you run it ("Level 2 step by step").
  - **Chat, Cowork, cloud sessions (for example, Claude Code on the web) or unclear
    environment:** the person runs it ("Level 2 on your own"). If you ran it, the
    documents would reach an Anthropic environment and the promise would be false.
    **Do not do it, even if you can open their folder.**
- **Be clear about the effort:** outside Claude Code they have to download the
  program and copy a command into the terminal. If the person does not feel like it
  or is on their phone, Level 1 is the simple alternative.
- **What reaches Anthropic:** their answers; if you run it, also the folder path and
  the file counts; and whatever the user leaves in `style-traits.md` after
  reviewing it: aggregate traits and single terms, with no sentences or fragments
  from their documents. Careful: those single terms may include names of people or
  clients, or a repeated password; that is why they are reviewed first.
- **What it ignores:** quotes, forwards and earlier messages in an email thread, in
  the most common formats. It does not recognise all of them, so it is best to pick
  a folder of their own writing.
- **Formats it reads:** `.txt`, `.md`, `.docx` and `.eml`. PDFs only if the computer
  already has a PDF reader installed; otherwise it skips them and says so. Scanned
  PDFs (images with no text) cannot be read.

**Text for the user in Claude Code running locally:**

> Option 2: analysis on your computer. If you like, I run a small program that reads
> a folder of your documents here, on your computer, and writes a file with general
> traits of your style: figures such as the average length of your sentences,
> whether you use lists, how you usually greet people, and a list of words from your
> field. It does not copy sentences from your documents, and at that point I have
> not seen your documents or the result: I will tell you where the file is, you open
> it, delete whatever you do not want to share and let me know. Only then do I read
> it. Watch the word list: it may include names of people or clients, or even a
> repeated password, so check it carefully before sharing it. Your answers, the
> folder path, how many files were read and whatever you leave in that file reach
> Anthropic.

## Level 3

**Name for the user:** I read the documents you choose.

- **What it does:** Claude reads the files the user chooses. It extracts only style
  traits and general context, shows them with the same review as in Level 2 (one
  per line, the user deletes any they do not want) and **does not copy content**
  into any deliverable or the profile.
- **What the user gains:** the richest understanding of their work and how they
  write, with no program to run.
- **Where it is available:** in every environment.
- **What reaches Anthropic:** their answers and **the full content of those files**.
  Tell them clearly before they share anything.

**Text for the user:**

> Option 3: I read the documents you choose. It is how I can learn the most about
> your work, but you should know one thing: the full content of those files will
> reach Anthropic, like anything you share with me. Choose only documents you do not
> mind sharing, ideally without other people's personal data or confidential
> information. I will only take style traits and general context, I will show them to
> you so you can delete any, and I will not copy their content into your setup. The
> only exception: specific names (of clients, projects or internal terms) that you
> accept one by one.

If the person works with confidential information (for example, law or health),
gently remind them that Level 0 or Level 1 gives good results without that risk.
Mention Level 2 only if they are on a computer. Do not push: the decision is
theirs.

## Level 2 step by step

**Only in Claude Code running locally.** In the chat, in Cowork, in a cloud session
(for example, Claude Code on the web) or when it is unclear, do not follow these
steps: use "Level 2 on your own".

1. **Ask for the folder.** Ask which folder they want to analyse, and whether it is
   synced or shared. Suggest one with documents the person wrote (emails, reports,
   proposals). Do not open, list or read the files in that folder: never, at this
   level.
2. **Run the program** with the path to this skill and the user's folder:

   ```
   python3 <path-to-this-skill>/scripts/analyze_style.py "<folder>" --lang <es|en|pt>
   ```

   - If `python3` does not start (not found, or it opens an installer or an app
     store, which is common on Windows), try `python` and then `py`. If none works,
     tell the user simply that Level 2 is not available on their computer and offer
     Levels 0, 1 or 3.
   - `--lang`: the language the report is written in. Use `es`, `en` or `pt` to match
     the user's language; for any other, use `en` (or whichever the person
     understands best) and tell them the report will come in that language.
   - By default the report is saved as `style-traits.md` inside the analysed folder.
     With `--output PATH` it is saved elsewhere. If the analysed folder is synced or
     shared (iCloud, OneDrive, Dropbox, a shared drive), suggest using `--output`
     with a location that is not, so the report is not copied to other computers or
     people before it is reviewed. If there is already a `style-traits.md` at that
     path, **it is overwritten**. Before running, check only that file, without
     listing the folder (file names can be client names), for example with
     `test -e "<folder>/style-traits.md"`. If it exists, say so and offer another
     path with `--output`.
   - The screen only shows the report path and how many files were read or skipped
     (and why). It shows no traits.
3. **Interpret the result:**
   - Code 0: all good. Go to step 4.
   - Code 1: no document could be read (empty folder or no compatible formats).
     There is no report. Explain it simply and offer another folder or another
     level.
   - Code 2: the folder does not exist, or the program was called incorrectly (usage
     error; in that case check the command). If it is the folder, ask them to check
     the path.
   - Code 3: the report cannot be written there. Run it again with `--output`
     pointing to a folder where it can be written (for example, their documents
     folder).
   - Code 4: unexpected error. The program deliberately gives no details, so as not
     to reveal content or file names. Say so simply and offer to try another folder
     or another level. Do not try to find the cause by opening or listing their
     documents.
   - If the file limit was reached (200 by default), say so; it can be changed with
     `--max-files N`.
4. **Ask the user to open the file.** Give them the exact path and this text:

   > Done. I saved the result at: `<path>`. I have not read it yet. Open it with your
   > text editor: each trait is on its own line, so you can delete any you do not want
   > to share. The frequent terms are in a separate section because they may include
   > names of clients or projects, or even a repeated password; take your time with
   > them. When you finish, save the file and tell me "done".

5. **Wait for an explicit "done".** Do not read the file until the person clearly
   says they have reviewed it ("done", "ready", "you can read it" or the equivalent
   in their language). If they answer something else or have questions, sort them out
   and wait again. If they change their mind, do not read it and carry on with the
   interview; tell them they can delete the file.
6. **Read the file and confirm.** Read only `style-traits.md` (nothing else in the
   folder). Summarise in plain language what you understood. If names of clients,
   projects or internal terms remain in the terms section, apply "Sensitive data"
   after Block 6, not now. Use the traits for texts Claude writes on their behalf,
   not to decide how they want to be spoken to. Tell them they can now delete the
   report.

## Level 2 on your own

For the chat, Cowork, cloud sessions and any unclear environment. The person runs the
program on their computer, not you.

**Text for the user when offering it:**

> Option 2: analysis on your computer. You run a small program on your computer. It
> reads a folder of documents and creates a file with general traits of your style,
> without copying sentences. You review it, delete whatever you like and paste the
> rest here. Only what you paste reaches Anthropic. You need a computer with Python
> and to copy a command into the terminal; I will guide you step by step. If that
> sounds like a hassle, option 1 is simpler.

If they pick it, first ask: **"Are you on a computer with Python?"**. If they are on
their phone, they can open this same conversation on the computer. If they do not
have Python, or do not know and would rather not check, offer Level 1. Then give **one
step per message** and wait until they complete it:

1. **Download.** At https://github.com/centollo17/helloclaude, the "Code" button and
   then "Download ZIP". Ask them to unzip it in Downloads.
2. **Choose the folder** with documents the person wrote. Ask them to copy its path:
   on Windows, Shift + right-click > "Copy as path" (it already comes with quotation
   marks; they should not add them twice); on Mac, dragging the folder into the
   terminal types the path (no quotation marks needed). If there is already a
   `style-traits.md` inside, it will be overwritten. If the folder is synced (on
   Windows, often with OneDrive), add `--output "PATH TO ANOTHER FOLDER"` at the end of
   the command. Do not ask them to upload the folder, connect it or tell you its path.
   In Cowork, warn them that it should not be a folder Cowork has access to.
3. **Run it.** Ask them to open the terminal (Windows: Start menu, "PowerShell"; Mac:
   "Terminal") and run it with the path to their folder:
   - Mac or Linux:
     `python3 ~/Downloads/helloclaude-main/skills/helloclaude/scripts/analyze_style.py "PATH TO THE FOLDER" --lang en`
   - Windows (PowerShell):
     `py "$HOME\Downloads\helloclaude-main\skills\helloclaude\scripts\analyze_style.py" "PATH TO THE FOLDER" --lang en`

   Change `en` to `es` or `pt` to match their language. If something fails:
   - "No such file or directory": unzipping often leaves one folder inside another.
     Try `helloclaude-main` twice in a row in the path.
   - `py` or `python3` not found: try `python`. If that fails too, do not push them to
     install it: offer Level 1.
4. **Review.** The program says where it saved `style-traits.md`. Ask them to open it,
   delete whatever they do not want to share and look closely at the frequent terms:
   there may be names or even a repeated password.
5. **Paste** what is left into the conversation. Carry on with step 6 of "Level 2 step
   by step" (summarise, and set names aside for "Sensitive data").

If something fails, ask only for the error message, never the documents, and remind
them to cover their path if it contains names.

## Sensitive data

Names of clients, projects and terms used only inside their organisation. **Names of
patients, minors or people linked to health data: never offer to save them**; use
only the general category. Commercial software, public bodies, regulations and public
acronyms are not sensitive data: those go to tools or context without asking.

Sensitive data **may** be saved in the deliverables and the profile file **only if the
user accepts each item separately**, whether it comes from the interview or from the
documents.

1. **Once, after Block 6 and before the profile review**, give this notice:

   > Some specific names have come up (clients, projects or internal terms). If I save
   > them, they will be written in the settings you are going to paste or save and in
   > your profile file, and anyone who sees those texts can read them. The ones you
   > turn down will not be in your setup, although they are already part of this
   > conversation. I will ask you one by one: tell me which ones you want me to save.
   > The rest I will save only as a general description (for example, "clients in the
   > logistics sector") or not at all.

2. **Ask one by one**, in separate messages or in a list where the person answers yes
   or no to each name. Never take a name as accepted because another one was. After
   each "yes", ask in one line what it is or what Claude should know: a name without
   context is no use.
3. **What is accepted** goes in its own section titled **"Sensitive data"** (translated
   into the user's language), separate from the rest of the profile and the
   deliverables, so they can easily delete it or leave it out.
4. **What is not accepted** is saved only as a general category or not at all. Do not
   mention it anywhere else.

## Account privacy settings

Beyond what this skill does, the user's Claude account has its own privacy settings
(for example, whether their conversations may be used to improve the models). You can
mention it once, without pushing.

- **Do not make up menu paths.** If you are not sure where a setting is, say so. At
  most, say that it is usually in the account settings, in a privacy section, and that
  Anthropic's official information explains it.
- Do not state what the user's current setting is: you cannot see it.

**Text for the user:**

> One note in case it is useful: your Claude account has its own privacy settings, for
> example on whether your conversations may be used to improve the models. I am not
> sure which menu they are in for your version, but they are usually in your account
> settings, in the privacy section. This skill does not change any of that.
