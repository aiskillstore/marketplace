# Offline translation

The neural translation engine and the models are distributed under the Mozilla Public License 2.0. See MPL-2.0.txt. The unmodified npm tarball includes the worker source. The generated report adapts the worker at build time in scripts/reader_payload.py to load local resources from memory. Model weights are unmodified.

- [Bergamot 0.4.9](https://registry.npmjs.org/@browsermt/bergamot-translator/-/bergamot-translator-0.4.9.tgz) and [engine source](https://github.com/browsermt/bergamot-translator).
- [Mozilla Translations](https://github.com/mozilla/translations) and [model registry](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json). The language files below are from the spring 2024 tiny releases. Hashes are SHA-256 of the uncompressed bytes.

- [vocab.enru.spm.gz](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/models/en-ru/spring-2024_CbqKRgg6QKuoGWa8n634Eg/exported/vocab.enru.spm.gz) · 56ee63e14e8cb926c394242adc3ed7cc602644c3d33058cff2ce2959d52a6258
- [vocab.ruen.spm.gz](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/models/ru-en/spring-2024_QrcdYgbwS7e7xbhtOSdoNQ/exported/vocab.ruen.spm.gz) · 93bdc941b16e523695c319f74778bca9fd8b75a25ad75020cdc98aef74cdc0fc
- [lex.50.50.ruen.s2t.bin.gz](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/models/ru-en/spring-2024_QrcdYgbwS7e7xbhtOSdoNQ/exported/lex.50.50.ruen.s2t.bin.gz) · f654693577505fd38b1f3d220cdd4ffffbb45afb900a60cf751f0724eadc74e0
- [lex.50.50.enru.s2t.bin.gz](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/models/en-ru/spring-2024_CbqKRgg6QKuoGWa8n634Eg/exported/lex.50.50.enru.s2t.bin.gz) · 3587f93c10c1d457f874c2ba7ff4d5e2686fdaf7f3fd179cfefeacab3c6990b9
- [model.enru.intgemm.alphas.bin.gz](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/models/en-ru/spring-2024_CbqKRgg6QKuoGWa8n634Eg/exported/model.enru.intgemm.alphas.bin.gz) · 01db60f75a54ef39c617cbdfdd78759a6a216576efa9a9088da8a6433d90af77
- [model.ruen.intgemm.alphas.bin.gz](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/models/ru-en/spring-2024_QrcdYgbwS7e7xbhtOSdoNQ/exported/model.ruen.intgemm.alphas.bin.gz) · b1d85c13cfbb05e1d326dd6f0fb5ef270a2011b547450260f96567a93f446c94
