# profile.json schema

The profile is the single source of truth and doubles as the fact ledger: anything that can appear on a resume lives here with a source and a status. Keep it valid JSON; run `scripts/validate_profile.py` after edits.

## Fact objects

Anything a resume might state (a metric, a highlight, a skill claim) is either a plain string inside an object that has `source`/`status`, or a fact object:

```json
{ "text": "Checkout service handled 40,000+ orders a day at peak",
  "source": "resume 2025-03; confirmed by person 2025-04-02",
  "status": "verified",
  "scope": "team",
  "measures": "orders completed per day, peak season",
  "checked": "2025-04-02" }
```

`status` is one of `verified`, `stated`, `pending`, `forbidden`, `conflict`. `scope` is `individual` or `team`. `measures` says what a number counts; a number nobody can define should stay `pending`.

## Top level

```json
{
  "name": "", "alias": "", "location": "",
  "contact": { "email": "", "phone": "", "linkedin": "", "website": "", "github": "", "portfolio": "", "scholar": "" },
  "headline": "",
  "summary": "",
  "field": "e.g. software engineering | product design | marketing | research",
  "targetRoles": ["senior-product-designer", "ux-researcher"],

  "settings": { "pageLimit": 1, "passScore": 85, "paper": "A4", "language": "en",
                "dateFormat": "Mon YYYY", "currency": "INR (LPA)", "template": "assets/resume_template.tex",
                "headerLinks": ["linkedin", "portfolio"] },

  "rules": {
    "forbiddenTerms": ["ClientName", "InternalCodename"],
    "hideLinks": ["oldportfolio.example"],
    "notes": ["94% is a team-level figure; don't credit it to one feature"]
  },

  "experience": [{
    "title": "", "company": "", "formerName": "", "companyUrl": "",
    "employmentType": "full-time | contract | internship | freelance",
    "startDate": "YYYY-MM", "endDate": "YYYY-MM | Present",
    "teamContext": "team size, what the person owned",
    "highlights": [ /* fact objects */ ],
    "projects": [ "project-slug" ],
    "relevantRoles": []
  }],

  "projects": [{
    "slug": "", "name": "", "type": "code | product | design | research | writing | campaign | sales | operations | teaching | other",
    "context": "employer | client | open-source | freelance | academic | personal",
    "role": "sole author | lead | contributor (what they owned)",
    "links": { "repo": "", "live": "", "caseStudy": "", "paper": "", "article": "", "demo": "" },
    "period": { "start": "YYYY-MM", "end": "YYYY-MM" },
    "stack": [],
    "evidence": [ /* fact objects: users, revenue, conversion, citations, tests, downloads, awards… */ ],
    "highlights": [ /* fact objects */ ],
    "dossier": "projects/<slug>.md",
    "relevantRoles": []
  }],

  "skills": { "<group>": { "items": [], "evidence": ["project-slug or experience index"] } },
  "education": [{ "degree": "", "field": "", "institution": "", "year": "", "grade": "" }],
  "certifications": [{ "name": "", "issuer": "", "year": "", "credentialUrl": "", "status": "" }],
  "achievements": [ /* fact objects */ ],
  "publicFootprint": { "checked": "YYYY-MM-DD", "accounts": [{ "site": "", "url": "", "confirmedOwner": true, "stats": {} }] },
  "openQuestions": [ "" ],
  "history": [ { "date": "YYYY-MM-DD", "change": "", "reason": "" } ]
}
```

## Rules

- Never delete a fact because it's inconvenient; change its status and record why in `history`.
- Skills need `evidence`; a skill with none is not resume material.
- Keep the person's own words for `stated` facts, with the date they said it.
- Keep private things out of any copy of the profile that goes public (phone, internal notes, code names). If the person publishes their profile, make a redacted copy.
