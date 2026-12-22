from base64 import b64encode
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output/v8"


def data(path):
    return b64encode(path.read_bytes()).decode("ascii")


document = """<!doctype html>
<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>Археология знаний · Сравнение материалов</title>
<style>
@font-face{font-family:Tenor;src:url(data:font/ttf;base64,FONT) format("truetype")}
*{box-sizing:border-box}body{margin:0;background:#0c1012;color:#f0eee9;font:16px Tenor,sans-serif}
main{width:min(96vw,1440px);margin:0 auto;padding:1.6rem 0}header,footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
h1{font-size:clamp(23px,3vw,38px);font-weight:400;margin:0;letter-spacing:-.045em}
footer{font:14px/1.55 system-ui;color:#bdc4c6;margin-top:1em}
figure{position:relative;isolation:isolate;overflow:hidden;margin:1.25rem 0 0;border-radius:18px;border:1px solid #33393b;--split:25%;background:#0c1012}
img{display:block;width:100%;pointer-events:none;user-select:none}
#old{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--split)) 0 0)}
input{cursor:ew-resize;touch-action:pan-y;position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;z-index:1}
figure:focus-within{outline:2px solid #83d4bb;outline-offset:3px}
#mark{position:absolute;top:0;bottom:0;width:1px;left:var(--split);background:#f2e6cd;pointer-events:none}
#mark:after{content:"‹  ›";display:grid;place-items:center;white-space:pre;position:absolute;top:53%;transform:translate(-50%,-50%);border-radius:50%;background:#20272a;color:white;width:41px;height:41px;border:1px solid #f2e6cd;font:23px Tenor}
button{appearance:none;background:transparent;color:#c3cbcb;border:1px solid #394043;border-radius:2em;padding:10px 17px;font:15px Tenor,sans-serif;cursor:pointer}
button[aria-pressed=true],button:hover{background:#283135;color:white}
button:focus-visible{outline:2px solid #83d4bb;outline-offset:2px}
@media(max-width:640px){main{width:min(94vw,410px);padding:1rem 0}figure{margin-top:1rem}header{justify-content:center;text-align:center}footer{justify-content:center;text-align:center}}
</style>
<main>
<header><h1>Материалы разреза</h1>
<nav aria-label="Сравнение версий">
<button data-pos="100">Версия 7.5</button>
<button data-pos="25" aria-pressed="true">Сравнить</button>
<button data-pos="0">Версия 8</button>
</nav></header>
<figure>
<picture><source media="(max-width:640px)" srcset="data:image/png;base64,NEW_M"><img alt="Пять материалов, версия 8" src="data:image/png;base64,NEW_D"></picture>
<picture id="old"><source media="(max-width:640px)" srcset="data:image/png;base64,OLD_M"><img alt="Тот же архив, версия 7.5" src="data:image/png;base64,OLD_D"></picture>
<div id="mark"></div>
<input type="range" min="0" max="100" value="25" aria-label="Доля старой версии слева">
</figure>
<footer><span>Перетащите разделитель. Слева версия 7.5, справа версия 8.</span><span>Снимки Edge · 10 тестовых писем</span></footer>
</main>
<script>
const input=document.querySelector('input'),keys=document.querySelectorAll('button');
function change(pos){
  input.value=pos;
  document.querySelector('figure').style.setProperty('--split',pos+'%');
  document.querySelector('#mark').hidden=pos==0||pos==100;
  input.setAttribute('aria-valuetext','Версия 7.5 занимает '+pos+'%, версия 8 занимает '+(100-pos)+'%');
  for(const key of keys)key.setAttribute('aria-pressed',String(key.dataset.pos==pos));
}
for(const key of keys)key.onclick=()=>change(key.dataset.pos);
input.oninput=()=>change(input.value);
change(input.value);
</script></html>"""

if __name__=="__main__":
    from re import sub
    parts={"FONT":data(ROOT/"templates/fonts/TenorSans-Regular.ttf")}
    for version,label in [("NEW","after"),("OLD","before")]:
        for suffix,width in [("M",390),("D",1440)]:
            parts[version+"_"+suffix]=data(OUT/f"{label}-{width}-focus.png")
    (OUT/"compare.html").write_text(sub(r"FONT|(?:NEW|OLD)_[MD]",lambda m:parts[m.group()],document),encoding="utf8")
