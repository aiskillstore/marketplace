import hashlib
import json
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile
from PIL import Image, ImageStat

ROOT=Path(__file__).resolve().parents[1]
WORK=ROOT/"output/v8"
SOURCE=WORK/"sources"
BAKES=WORK/"baked"
OUTPUT=ROOT/"templates/materials"
stones={"Amber":"Amber.png","Malachite":"Malachite.png","Aquamarine":"Marble.jpg",
        "Amethyst":"Onyx006_4K-JPG_Color.jpg","Obsidian":"Onyx013_4K-JPG_Color.jpg"}


def prepare():
    project=WORK/"Strata"
    library=ROOT/"tools/unreal"
    files=json.loads((library/"sources.json").read_text("utf8"))
    for name,entry in files.items():
        path=SOURCE/name
        if hashlib.sha256(path.read_bytes()).hexdigest()!=entry["sha256"]:
            raise ValueError("Source failed verification: "+name)
        if name.endswith(".zip"):
            color=path.stem+"_4K-JPG_Color.jpg"
            with ZipFile(path) as archive:
                content=archive.read(color)
            target=SOURCE/color
            if target.exists():
                if target.read_bytes()!=content:
                    raise ValueError("Unexpected local color map: "+color)
            else:
                target.write_bytes(content)
    print("Verified five source downloads and two extracted color maps.")
    if "--verify-sources" in sys.argv:
        return
    for rel in ["Strata.uproject","Config/DefaultEngine.ini","Content/Python/bake.py"]:
        dest=project/rel
        dest.parent.mkdir(parents=True,exist_ok=True)
        if not dest.exists() or dest.suffix==".py":
            dest.write_bytes((library/dest.name).read_bytes())
    print(project/"Strata.uproject")


def pack():
    study="--study" in sys.argv
    engine=None
    if not study:
        exported=json.loads((BAKES/"export.json").read_text("utf8"))
        engine=exported["engine"]
        assert set(exported["outputs"])==set(stones)
    target=WORK/"study" if study else OUTPUT
    target.mkdir(exist_ok=True,parents=True)
    fingerprints=set()
    result={}
    for name,original in stones.items():
        src=SOURCE/original if study else BAKES/(name+".png")
        digest=hashlib.sha256(src.read_bytes()).hexdigest()
        assert digest not in fingerprints,name
        fingerprints.add(digest)
        if not study:
            with Image.open(src) as image:
                assert image.size==(2048,2048)
                stats=ImageStat.Stat(image)
                assert max(stats.stddev[:3])>6,(name,stats.stddev)
                assert max(stats.mean[:3])-min(stats.mean[:3])>3,(name,stats.mean)
        dest=target/(name+".webp")
        subprocess.run(["cwebp","-quiet","-mt","-noalpha","-q","91","-m","5","-resize","2048","2048",
                        "-sharp_yuv","-metadata","none",str(src),"-o",str(dest)],check=True)
        with Image.open(dest) as encoded:
            assert encoded.size==(2048,2048) and encoded.mode=="RGB",name
            if not study:
                decoded=ImageStat.Stat(encoded)
                assert max(abs(a-b) for a,b in zip(decoded.mean,stats.mean))<3,name
        result[name]=dict(source=original,sha256=digest,webp=hashlib.sha256(dest.read_bytes()).hexdigest(),
                          bytes=dest.stat().st_size)
        print(name,dest.stat().st_size,flush=True)
    dest=WORK/("study.json" if study else "baked.json")
    dest.write_text(json.dumps(dict(engine=engine,maps=result),indent=2),encoding="utf8")


if __name__=="__main__":
    if "--prepare" in sys.argv or "--verify-sources" in sys.argv:
        prepare()
    else:
        pack()
