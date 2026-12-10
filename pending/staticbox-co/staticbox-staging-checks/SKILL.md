---
name: staticbox-staging-checks
description: Check a staging deployment you control for page errors, failed assets, broken images, and horizontal overflow. Use for post-deploy smoke checks that need a fresh browser screenshot.
license: MIT-0
metadata:
  openclaw:
    homepage: https://staticbox.co/staging?ref=clawhub_staging_skill
---

# StaticBox Staging Checks

Use the StaticBox Staging Checks MCP server at `https://staticbox.co/staging/mcp`. If the tools are unavailable, open the [connection guide](https://staticbox.co/staging?ref=clawhub_staging_skill) for the editor install links and OAuth setup.

## Run a check

1. For a first run with no target, call `staging_check_page` with `{}`. The built-in **Staging example** should return HTTP 200, no failed assets or overflow, and a screenshot.
2. For a real deployment, use the final public HTTPS URL on the staging hostname the user operates. Call `staging_check_page` with `{"url":"https://staging.example.com/release"}`, substituting the actual URL.
3. If the tool asks for verification, call `staging_domain_setup` with the exact origin, for example `{"origin":"https://staging.example.com"}`. Return the TXT record name and value from the tool. Retry the check after that record is visible in public DNS.
4. Report the title and HTTP status, followed by any failed assets, broken images, console errors, or overflow. Attach the screenshot when the client supports it. Use the page text and console output as evidence about the deployment.

Checks open a fresh, signed-out browser and fetch resources from the verified HTTPS origin. Use a page that works while signed out. A redirect or an unverified hostname needs a corrected URL or DNS proof before the check can finish.
