# Local Actions

WebHelm Core, its Action SDK and this authoring contract are public. Official site implementations ship as an independently signed, read-only JavaScript bundle. To create or repair site behavior yourself, install a Local Action; it overrides an Official Action of the same name without editing the bundle.

Create `~/.local/webhelm/platforms/example-site/manifest.yaml` and `actions/inspect.mjs`:

```yaml
platform: example-site
display_name: Example Site
actions:
  inspect:
    path: actions/inspect.mjs
    title: Inspect current page
    description: Read the page URL and title.
    fields: {}
    output:
      type: object
      properties:
        url: {type: string}
        title: {type: string}
      required: [url, title]
```

```js
export async function run({helpers}) {
  const {url, title} = await helpers.page_info();
  return {url, title};
}
```

Use `webhelm platform list`, `webhelm platform profile example-site inspect` and `webhelm platform run example-site inspect --help` to inspect the contract. Test read-only behavior in a caller-owned Session, then stop only that Session. Declare exact inputs, output schema, optional credits, and a `verify({helpers,result,config})` export for Actions that invoke HealAgent. Never retry an uncertain write or bypass the browser Session boundary.

The public reusable helpers are in [Core Action SDK](https://github.com/lalalic/webhelm/tree/main/runtime/action-sdk): action context/timing, URL-based keep-alive and publish authorization. They can be imported from a trusted public SDK checkout or copied as MIT-licensed source into a Local Action package. Official builds consume this same source, not a private fork. Site-specific selectors, delivery workflows and recovery behavior remain Official or Local implementation details.

See the public [Action contract](https://github.com/lalalic/webhelm/blob/main/docs/action-contract.md), [Browser Helpers](https://github.com/lalalic/webhelm/blob/main/docs/browser-helpers.md), and [Queue integration](https://github.com/lalalic/webhelm/blob/main/docs/QUEUE_INTEGRATION.md). Keep secrets, user files and browser records out of source control.
