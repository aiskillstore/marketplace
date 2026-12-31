# qoo10-jqsm-seller

Agent skill (SKILL.md) for Qoo10 JQSM seller automation: bulk Excel product upload via Playwright, receipt-based success proof, cookie/session refresh over CDP, and the traps that make uploads look successful when they are not.

## Install (3 lines)

```bash
myskill init <your-login> --token msk_... --base https://<your-login>.myskill.cloud
myskill pull --on-conflict=keep-existing
# then load the skill in Hermes (or any SKILL.md-capable agent): it triggers on Qoo10/jqsm upload tasks
```

You provide your own seller account and cookies in a local chmod-600 file — none ship with the skill.
