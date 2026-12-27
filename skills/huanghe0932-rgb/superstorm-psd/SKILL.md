---
name: superstorm-psd
description: Build layered PSD and PNG previews from local JSON templates, make text or image variants and inspect layer types. Use for repeatable production of new Photoshop documents.
---

Use Python 3.11 and the dependencies in requirements.txt. Run the bundled `superstorm_psd.py` by its full path when outside the repository. For a small test from this directory use

```sh
python superstorm_psd.py build demo/print.json trial.psd --set title=ECHO
python superstorm_psd.py inspect trial.psd
```

Keep images under the manifest directory. Use a new output basename for each variant, including previews. Templates list layers from bottom to top. Start with demo/print.json for a poster, or consult README.md for batch syntax. For new text, check that the font supports the target language and that the box is large enough.

Inspect the resulting PSD and compare canvas, ordered layer names and actual text to the request. Review the PNG for clipping. State which checks ran. Only claim application-level editing when the file was opened and edited in that application. Never use the builder to overwrite a user's existing PSD.
