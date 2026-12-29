# Evidence interview

The crawl finds what is public; the interview finds what matters: ownership, the real numbers and what they measure, and the stories that make an interviewer believe the resume. Most of a strong resume's best lines come from here.

## How to ask

- Batch 5–8 questions per round, most valuable first. Number them so the person can answer "1: …, 2: …".
- Ask specific questions tied to a project or claim, never "tell me about your work".
- Accept short, informal answers in any language and turn them into precise facts yourself; read back anything you're unsure of.
- When the person doesn't remember, record that: the fact stays `pending` and off resumes, or gets softer wording they can defend.

## Question bank (pick what's missing)

**Ownership**
- What part of <project> did you personally build or decide? What did teammates own?
- Did you lead it (scoping, client contact, deadlines) or contribute to it?

**Numbers**
- <metric>: what exactly does it count, over what period, measured how?
- Scale: users, requests, calls, documents, data size, concurrency?
- Before/after: latency, cost, accuracy, time saved? Compared to what baseline?

**Stories (STAR)**
- What broke in production, how did you notice, what did you change, what happened after?
- A trade-off you made and why (speed vs cost, build vs buy, model choice).
- Something you'd do differently now.

**Status and privacy**
- Did it ship to real users, or stay a pilot, prototype or research?
- Can the client/employer/product be named? Any number that must stay private?
- Are there public links (repo, demo, model weights, samples)?

**Field-specific follow-ups (ask the ones that fit)**
- ML/models: base model and size, data (source, size, languages), training method, hardware, evaluation (metric, score, baseline), where it's used.
- Design: research done, the person's part (research, interaction, visual), constraints, measured outcome after launch.
- Product/business: goal, decision the person drove, stakeholders, metric before and after, time frame.
- Sales/marketing: quota or target, attainment, deal sizes, channel, budget, attribution method.
- Research/teaching: venue, contribution, citations or reach, students taught, outcomes.

## Recording answers

- Each answer becomes a fact in `profile.json` with `status: stated`, the person's wording in `source` ("person, 2025-04-02: …"), and `measures` for numbers.
- Stories go into `stories.md`:

```markdown
## <Short title>, <project>
- **Situation:** …
- **Task:** …
- **Action:** what *they* did, specifically
- **Result:** number or observable outcome
- **Use for:** questions like "a time you debugged production", "a hard trade-off"
```
