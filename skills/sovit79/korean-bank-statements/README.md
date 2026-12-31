# korean-bank-statements

Agent skill (SKILL.md + portal maps) for exporting Korean corporate bank transaction statements: NPKI certificate preflight, security-module install, frameset portal navigation, Excel export naming, and verified Gmail delivery.

## Install (3 lines)

```bash
myskill init <your-login> --token msk_... --base https://<your-login>.myskill.cloud
myskill pull --on-conflict=keep-existing
# then load the skill in Hermes (or any SKILL.md-capable agent): it triggers on Korean bank statement export tasks
```

Windows only (NPKI certificate store + Korean bank security modules). Credentials and statements stay on your machine.
