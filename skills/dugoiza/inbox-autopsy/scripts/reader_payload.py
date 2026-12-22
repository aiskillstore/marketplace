import base64
from contextlib import closing
import functools
import gzip
import json
import sqlite3
import tarfile
from pathlib import Path


def _data(name, content):
    encoded = base64.b64encode(content).decode("ascii")
    return f'<script type="application/octet-stream" id="ia-{name}">{encoded}</script>'


@functools.lru_cache(maxsize=1)
def language_files(directory):
    with tarfile.open(directory / "bergamot-0.4.9.tgz", "r:gz") as source:
        def member(name):
            return source.extractfile("package/worker/" + name).read()

        js = member("translator-worker.js").decode()
        glue = member("bergamot-translator-worker.js").decode()
        wasm = member("bergamot-translator-worker.wasm")
    js = js.replace("await self.fetch(new URL('./bergamot-translator-worker.wasm', self.location))",
                    "new Response(this.options.binary,{headers:{'Content-Type':'application/wasm'}})")
    js = js.replace("self.importScripts('bergamot-translator-worker.js');", "startEngine.call(self,Module);")
    hook = "const result = await Promise.resolve(Reflect.apply(worker[name], worker, args));"
    if hook not in js:
        raise ValueError("Unexpected Bergamot worker version")
    js = js.replace(hook, """
        async function unpack(data) {
            if (typeof data !== 'string') return data;
            const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(data) :
                Uint8Array.from(atob(data), c => c.charCodeAt(0));
            return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        }
        if (name === 'initialize') args[0].binary = await unpack(args[0].binary);
        if (name === 'loadTranslationModel') {
            const a = args[1];
            [a.model, a.shortlist, a.vocabs] = await Promise.all([
                unpack(a.model), unpack(a.shortlist), Promise.all(a.vocabs.map(unpack))
            ]);
        }
        """ + hook)
    js = "function startEngine(Module){\n" + glue + "\n}\n" + js
    fragments = [_data("worker", gzip.compress(js.encode(), mtime=0)),
                 _data("wasm", gzip.compress(wasm, mtime=0))]
    for pair in ("enru", "ruen"):
        for part, filename in (("model", f"model.{pair}.intgemm.alphas.bin.gz"),
                               ("lex", f"lex.50.50.{pair}.s2t.bin.gz"), ("vocab", f"vocab.{pair}.spm.gz")):
            fragments.append(_data(pair + "-" + part, (directory / filename).read_bytes()))
    return "\n".join(fragments)


def reader_payload(payload, database: Path, root: Path, *, include_translation=True):
    if payload.get("anonymous") or not payload.get("stratigraphy", {}).get("letters"):
        return ""
    archive = payload["stratigraphy"]
    fragments = []
    if database.is_file():
        raw = base64.b64decode(archive["index"], validate=True)
        letters = archive["letters"]
        with closing(sqlite3.connect(database.resolve().as_uri()+"?mode=ro", uri=True)) as db:
            for start in range(0, len(letters), 64):
                keys = [raw[i:i+8][::-1].hex() for i in range(start*16, min(len(raw), (start+64)*16), 16)]
                params = ",".join("?" for _ in keys)
                rows = {key: (subject, snippet, body) for key, subject, snippet, body in db.execute(
                    f"SELECT msg_key,subject,snippet,clean_body FROM messages WHERE msg_key IN ({params})", keys)}
                block = []
                for i, key in enumerate(keys, start):
                    row = rows.get(key)
                    if not row or list(letters[i][1:3]) != [row[0][:140], row[1][:280]]:
                        block.append(None)
                    else:
                        block.append(row[2])
                packed = json.dumps(block, ensure_ascii=False, separators=(",", ":")).encode("utf8")
                fragments.append(_data(f"mail-{start//64}", gzip.compress(packed, compresslevel=2, mtime=0)))
    if include_translation:
        fragments.append(language_files(root / "translation"))
    return "\n".join(fragments)
