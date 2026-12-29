"""Build one deliberately selected still, motion test or video shot."""
from hashlib import sha256
from auth import require
from safety import picture, dimensions

BEATS = ('Notice a small change at eye level.', 'Make a careful physical attempt with believable weight.', 'Hold one quiet reaction and let the material settle.', 'Resolve the wish through a visible gesture.')
LENGTHS = [6, 8, 7, 9]
LOOK = 'Tactile 3D miniature, consistent animal markings, grounded paws and soft contact shadows.'

def options(sub):
    sub.add_parser("review",allow_abbrev=False).add_argument("image")

def review(args):
    data = picture(args.image)
    return dict(size=dimensions(data),revision=sha256(data).hexdigest(),generation_tasks=0)

def prepare(spec):
    action = spec.get("action")
    require(action in ("image","video") and isinstance(spec.get("prompt"),str) and spec["prompt"].strip(),
            "Choose image or video and describe the shot.")
    beat = spec.get("beat",1)
    require(type(beat) is int and 1 <= beat <= len(BEATS), "Choose one existing beat number.")
    fields={"beat","action","prompt","model"}
    refs=[]
    revision=None
    prompt=spec["prompt"].strip()
    if action=="image":
        fields.update(("aspect_ratio","refs"))
        selected=spec.get("refs",[])
        require(isinstance(selected,list) and len(selected)<=3,"Select up to three authorized images.")
        for i,path in enumerate(selected,1):
            tag="r"+str(i)
            require("@"+tag in prompt,"Describe the role of each @r1, @r2 or @r3.")
            refs.append(("refer_image",tag,picture(path)))
        prompt=LOOK+"\n"+prompt
    else:
        fields.update(("duration","resolution"))
        spec.setdefault("duration",LENGTHS[beat-1])
        if len(BEATS)==1:
            require(spec["duration"] in (5,10,15),"Choose 5, 10 or 15 seconds.")
        if "anchor" in spec:
            fields.update(("anchor","approved","last"))
            raw=picture(spec["anchor"])
            revision=sha256(raw).hexdigest()
            require(spec.get("approved")==revision,"Confirm the current starting frame before using its revision.")
            refs.append(("first_frame","start",raw))
            prompt="Begin on @start. "+prompt
            if "last" in spec:
                refs.append(("last_frame","end",picture(spec["last"])))
                prompt+=" End on @end."
        else:
            fields.add("aspect_ratio")
        prompt=BEATS[beat-1]+"\n"+prompt
    require(set(spec)<=fields,"Unexpected field for the selected operation.")
    return action,prompt,refs,revision
