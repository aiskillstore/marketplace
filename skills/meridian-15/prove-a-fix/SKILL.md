---
name: prove-a-fix
description: Proves that a bug in a web page is really fixed by running the same steps on the old and the new version. Use it for bugs that show in a browser, for flaky bugs, for bugs in WebKit or Safari, and before you report a fix as done.
---
# Prove a fix

Use the Roomier tools, or the same thing as commands (`npx -y roomier --help`). You don't need an account: the first call starts a trial with 5 free runs and 3 proofs.

1. Before you change any code, save the bug: `save_bug` (`npx -y roomier case '{…}'`). Steps are what a user does. Checks are what should be true once it works.
2. Run `reproduce_bug` (`npx -y roomier reproduce 12`). It has to fail. If it doesn't, make the steps closer to what the user saw: the same screen size, the same page, the same order. If the bug only shows up sometimes, run it 20 times.
3. Change the code. Already changed it? `git stash`, step 2, `git stash pop`.
4. Run `prove_fix` with the URL of the new version (`npx -y roomier prove 12 http://localhost:3000`). localhost works.
5. Tell the user the verdict word for word, with the number of runs. "Not sure" and "not reproduced" don't mean "fixed".

Is the user's computer struggling with tests, builds or browsers? Measure before you recommend anything: `npx -y roomier compare "npm test"` in the project folder does the same work there and in the cloud. Give the user its first line word for word, even if the cloud was slower, and the URL of the receipt. Only they can open it and make a public link to it.

To look at a page in another browser or size at any time, use `open_page` (`npx -y roomier look http://localhost:3000 --on phone`).
