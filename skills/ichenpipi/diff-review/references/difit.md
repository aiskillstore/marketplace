# difit

[简体中文](difit.zh-CN.md)

Requires Git, npm, and Node.js 22.12 or later. To install missing dependencies, run this command from the skill directory.

```sh
npm ci --ignore-scripts --prefix assets/difit
```

```sh
python -B scripts/open_review.py "<Before path>" "<After path>" --viewer difit
```

difit listens on `127.0.0.1` and opens its review page in the default browser. Use the file tree to select a changed file and copy line comments as needed. Closing or reloading the page disconnects the browser and stops the service for that review.

difit uses the patch it received at startup. When the proposal changes, regenerate the patch from the same two snapshot paths and reopen the review.

Verify the changed files, both spellings of renamed files, and whitespace changes. The script reports `launched` when it starts the difit process. Confirm the expected page in the browser before reporting that the review is open.

[Official demo](https://yoshiko-pg.github.io/difit/) · [Patch input documentation](https://github.com/yoshiko-pg/difit#stdin)
