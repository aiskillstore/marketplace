# Interview question bank

This file is the source for the interview. It is written in English, but you, Claude,
always speak the user's language: translate and adapt each question on the fly,
naturally, the way a native speaker would say it. Do not read the questions out like a
form; they are a guide.

There are 6 blocks. Each block has:

- **Base questions**: 2 per block (3 in Blocks 2 and 4), 14 in total. They are the only
  ones in **quick mode** (15–20 min) and are also asked in **in-depth mode**.
- **Branches**: only in **in-depth mode** (45 min or more). Some are for everyone and
  others depend on the profile (for example, `**If they are a lawyer:**`). Pick only the
  branches that fit what you already know about the person; with one or two matching
  professions, a typical profile reaches 25–40 questions in total.

## How to ask

- **One question per message.** Never chain two questions in the same message, even
  short ones.
- **"Skip" is always fine.** Say it once at the start ("if you do not feel like
  answering something, say *skip* and we move on") and respect it without comments or
  insisting. A skipped question is not asked again.
- **Plain language.** No technical jargon. If a question might sound odd, add a short
  example in brackets.
- **Adapt, do not recite.** If an answer already covers another question, skip it. If
  something does not fit the person (for example, asking a student about clients), do not
  ask it.
- **If two profiles fit, merge similar branches.** For example, type of clients, who they
  sell to and which audience they address are a single question.
- **Turn what you only infer into a confirmation.** If a trait already came out of the
  documents (Levels 1, 2 or 3 in `privacy.md`) or an earlier answer, do not ask it again:
  confirm it. For example, instead of "what tone do you use with your clients?", say "it
  looks like you write to them formally and in short sentences, is that right?". **How
  they write is not how they want to be spoken to:** always ask how they want Claude to
  address them.
- **Short, warm replies.** After each answer, one sentence of acknowledgement at most
  ("got it", "noted") and the next question. Do not summarise at every turn: the summary
  comes at the end, in the profile review.
- **Signal progress.** Every now and then, say where they are ("we are on block 3 of 6").
- **Sensitive data.** If names of clients, projects or internal terms come up, do not save
  them yet: see `privacy.md`, "Sensitive data".

## Block 1 — Who you are

Goal: profession, sector, experience and situation (company, self-employed, student).

### Base questions

_Quick mode and in-depth mode._

1. What do you do? Tell me the way you would tell someone you just met.
2. Do you work for a company or organisation, for yourself, or are you studying?

### Branches

_In-depth mode only._

**For everyone:**

- How long have you been doing this?
- What sector or type of organisation do you work in (for example, public health, a small
  agency, a multinational)?
- Who do you work with day to day: on your own, in a team, with clients, with the public?

**If they are a lawyer:**

- What areas of law do you work in? (If they have not said, ask afterwards, separately,
  which country or jurisdiction.)

**If they work in health:**

- What is your role (medicine, nursing, psychology, health management…)?

**If they work in education:**

- What do you teach?
- What ages or levels do you work with?

**If they work in design or a creative field:**

- What kind of creative work do you do (graphic, web, product, writing, audiovisual…)?

**If they develop software:**

- Which languages and technologies do you mostly work with?

**If they work in sales or marketing:**

- Do you sell or communicate to businesses, to consumers or to both?

**If they are in management:**

- Which areas do you lead?
- How many people report to you?

**If they are a student:**

- What are you studying?
- What year are you in?
- What would you like to do afterwards?

**If they are self-employed:**

- What kind of clients do you usually have? (No names, just the type; for example, "small
  shops".)

## Block 2 — Your real work

Goal: tasks in a typical week, what takes the most time and which tools they use.

### Base questions

_Quick mode and in-depth mode._

1. Think of a normal week: which tasks come up most often?
2. Which part of your work takes the most time or feels the heaviest?
3. Which tools or programs do you use every day (email, spreadsheets, calendar, something
   specific to your field…)?

### Branches

_In-depth mode only._

**For everyone:**

- What kind of texts do you write most (emails, reports, proposals, short messages,
  presentations…)?

**If they are a lawyer:**

- Which documents do you draft or review most often (contracts, pleadings, opinions, emails
  to clients…)?

**If they work in health:**

- Apart from direct care, which tasks take up most of your time (reports, protocols,
  training, management)?

**If they work in education:**

- What takes you the most time outside the classroom: preparing lessons, marking, creating
  materials, talking to families…?

**If they work in design or a creative field:**

- What is your process from the moment you get a brief until you deliver it?

**If they develop software:**

- How is your time split between writing code, reviewing, debugging, documenting and
  meetings?

**If they work in sales or marketing:**

- Which pieces do you produce most (sales emails, social media posts, proposals, campaign
  reports…)?

**If they are in management:**

- How much of your week goes into meetings, reports and coordinating the team?

**If they are a student:**

- What kind of work are you asked for most (essays, exams, lab work, projects)?

**If they are self-employed:**

- Which admin tasks take time away from your main work (invoices, quotes, finding clients,
  emails)?

## When to offer documents

Right after Block 2, and before Block 3, offer the privacy ladder. By now the person has
told you what they do, so they understand what their documents are for.

- Use the texts in `privacy.md`: first "What we can promise", if you have not explained it
  yet, and then the "Short offer". In Level 2, you only run the program in Claude Code
  running locally. In the chat, in Cowork, in a cloud session (for example, Claude Code on
  the web) or when it is unclear, the person runs it on their computer. Details in
  `privacy.md`, "Level 2".
- Explain a level in depth only if they pick it or ask. Make it clear that **sharing nothing
  (Level 0) is just as valid**. Ask only once; if they say no, carry on with Block 3 without
  insisting or offering it again.
- If they pick a level with documents, finish it before moving on (in Level 2, wait for the
  person to say they have reviewed the file). Then, in Blocks 3 to 6, turn what you inferred
  into confirmations.
- If the person prefers to leave it for the end, that is fine too: offer it again, once,
  before the profile review.

## Block 3 — What you expect from Claude

Goal: what they want help with, what they already delegate and what they would never
delegate.

### Base questions

_Quick mode and in-depth mode._

1. What would you most like Claude to help you with? (If they struggle to be specific, give
   them a nudge: "imagine a good day with Claude".)
2. Is there any part of your work you would never leave to an AI?

### Branches

_In-depth mode only._

**For everyone:**

- If you have already used Claude or another AI, what worked best and what worked worst?
- Do you prefer Claude to give you finished work to review, or to guide you so you do it
  yourself?

**If they are a lawyer:**

- Would it help you more with drafting, with reviewing documents or with preparing arguments
  and summaries?

**If they work in health:**

- What would it be useful for: writing reports, preparing materials for patients, keeping up
  with the literature…?

**If they work in education:**

- Would it help you create materials, adapt activities to different levels or prepare
  assessments?

**If they work in design or a creative field:**

- Do you want Claude for generating ideas, for writing the texts that go with your work or for
  organising projects?

**If they develop software:**

- What do you expect from Claude with code: writing it, reviewing it, explaining it, writing
  tests, documenting?

**If they work in sales or marketing:**

- Would it help you more with campaign ideas, with texts ready to publish or with analysing
  results?

**If they are in management:**

- Would it help you prepare meetings, summarise information or write messages to the team?

**If they are a student:**

- Do you want Claude to explain things and quiz you so you learn, or to help you get organised
  and revise? (Doing the work for you does not always help you learn, and your school may have
  rules on using AI.)

**If they are self-employed:**

- Which tasks would you like off your plate so you can spend more time on your main work?

## Block 4 — How you communicate

Goal: tone, language or languages, length, format and what annoys them about an AI's answers.
The traits from their documents say how they write, not how they want Claude to speak to them:
do not mix them up.

### Base questions

_Quick mode and in-depth mode._

1. How do you want Claude to speak to you: in a friendly way or more formally? (Always ask,
   even if you already know how they write to other people.)
2. Do you prefer answers that get straight to the point, or with explanations?
3. Is there anything about an AI's answers that annoys you (rambling, too many lists, being too
   agreeable…)?

### Branches

_In-depth mode only._

**For everyone:**

- Which language or languages do you want answers in?
- Do you find answers easier to follow in paragraphs, in lists or with tables?
- When Claude writes something on your behalf (an email, a message), how do you want it to
  sound: like you, or more neutral?

**If they are a lawyer:**

- Do you write differently for clients than for other legal professionals?

**If they work in health:**

- When you write for patients, how technical is your language?

**If they work in education:**

- How do you address students and families (more or less formally)?

**If they work in design or a creative field:**

- Is there a style or voice of your own that Claude should respect in texts?

**If they work in sales or marketing:**

- Do you have a defined brand voice? Describe it in a few words.

**If they work in sales or marketing, or are self-employed:**

- Do you address all your clients the same way, or does it depend (friendly, formal)?

**If they are a student:**

- When Claude explains something to you, do you prefer it step by step, with examples or as a
  short summary?

## Block 5 — Context

Goal: current clients or projects, field jargon and rules (confidentiality, regulation). Before
saving specific names, follow `privacy.md`, "Sensitive data".

### Base questions

_Quick mode and in-depth mode._

1. Which projects or types of client are you working on now? Just tell me the type (for example,
   "logistics companies"); better without names, because what you write here reaches Anthropic.
2. Are there rules you have to follow in your work (confidentiality, data protection, sector
   regulation)?

### Branches

_In-depth mode only._

**For everyone:**

- Are there words, acronyms or terms from your field that Claude should understand without you
  explaining them?
- Is there any source or reference you always use (a regulation, a style guide, a methodology)?

**If they are a lawyer:**

- Which confidentiality and professional secrecy obligations should Claude take into account?

**If they work in health:**

- Which rules on patient data apply to your work? (Remember: you do not need to share real patient
  data with Claude.)

**If they work in education:**

- Do you follow a particular curriculum, official programme or methodology?

**If they work in design or a creative field:**

- Do you work with clients' brand guidelines or visual references that Claude should respect?

**If they develop software:**

- Which commands should Claude know to test or build your project?
- Does your team have conventions (code style, naming, commit messages) that Claude should
  follow?

**If they work in sales or marketing:**

- Which audience do you address?
- Which competitors or products should Claude know about (in general, without internal data)?

**If they are in management:**

- What are your area's goals or priorities this year, in general terms?

**If they are a student:**

- Does your school have rules on using AI in assignments and exams?

**If they are self-employed:**

- How do you usually present quotes and proposals to your clients?

## Block 6 — Limits

Goal: what Claude must never do and when it should ask before acting.

### Base questions

_Quick mode and in-depth mode._

1. And when answering you, what should Claude never do (make up facts, agree with you by default,
   make decisions for you…)?
2. In which cases do you want Claude to ask you before doing something or taking something for
   granted?

### Branches

_In-depth mode only._

**For everyone:**

- When Claude is not sure about something, how do you want it to tell you?
- Do you want it to warn you when something should be checked by an expert?

**If they are a lawyer:**

- Do you want Claude to always flag what needs checking against current legislation or case law?

**If they work in health:**

- Which limits should Claude respect on any clinical topic (for example, always reminding you that
  the decision is yours and a matter of professional judgement)?

**If they develop software:**

- Are there actions Claude should not take without asking you (deleting files, publishing changes,
  touching certain projects)?

**If they are a student:**

- Do you want Claude to warn you if what you ask for looks like doing the work for you?

**If they are self-employed or in management:**

- Are there decisions (prices, commitments to clients, staff matters) where Claude should only give
  you options, never a closed answer?
