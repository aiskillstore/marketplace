# naver-smartstore-seller

Agent skill (SKILL.md) for running a Naver Smartstore seller center over a real browser session: product registration wizard mechanics, Angular form traps, eco-certification gates, storefront price monitoring and post-listing price/stock sync.

## Install (3 lines)

```bash
myskill init <your-login> --token msk_... --base https://<your-login>.myskill.cloud
myskill pull --on-conflict=keep-existing
# then load the skill in Hermes (or any SKILL.md-capable agent): it triggers on Smartstore listing/order tasks
```

Requires a Chrome/Chromium profile you can drive over a CDP remote-debugging endpoint. Keep your own credentials in your local vault — nothing sensitive ships in this skill.
