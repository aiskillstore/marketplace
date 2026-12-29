"""Offline shot planner. Reads only project JSON and this skill's template. No generation."""
import argparse, json, csv, re, html
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def stamp(t):
 return f'{t//3600:02}:{t//60%60:02}:{t%60:02},000'
LENGTHS=(15,30,45)
def allocate(items,length):
 if len(items)>length:
  raise ValueError('每个节拍至少一秒，先合并相邻动作再输出此档。')
 weights=[r['秒数'] for r in items]
 if any(type(w)!=int or not 1<=w<=600 for w in weights):raise ValueError('秒数须为 1 至 600 的整数')
 if sum(weights)==length:return weights
 # Preserve the share of each shot while reserving at least a second per row.
 total=sum(weights);rest=length-len(weights);acc=last=0;times=[]
 for w in weights:
  acc+=w
  edge=round(acc*rest/total)
  times.append(1+edge-last);last=edge
 return times

def render(d, file, out, change, seconds=None):
 cols=d["columns"]
 kind=d['slug']
 inp=json.loads(file.read_text(encoding='utf-8-sig'))
 items=inp['shots']
 if not isinstance(items,list) or not 1<=len(items)<=300:raise ValueError('需要 1–300 行')
 if any(not isinstance(row,dict) for row in items):raise ValueError('镜头须为对象')
 choices={str(n):allocate(items,n) for n in LENGTHS if n>=len(items)}
 if seconds is not None:
  if seconds not in LENGTHS:raise ValueError('请选择 15、30 或 45 秒')
  times=allocate(items,seconds)
  items=[dict(row,秒数=w) for row,w in zip(items,times)]
 elapsed=0; issues=[]; table=[]; cues=[]; slides=[]; ids=set()
 for i,row in enumerate(items):
  n=row['id']; duration=row['秒数']
  if not isinstance(n,str) or not re.fullmatch('[A-Za-z0-9_-]{1,36}',n) or n in ids:raise ValueError('编号重复或无效')
  ids.add(n)
  if type(duration)!=int or not 1<=duration<=600:raise ValueError('每行时长需为 1 至 600 整秒')
  fields=[row.get(c,'') for c in cols]
  if not all(isinstance(a,str) for a in fields):raise ValueError('内容字段须为文字')
  missing=[c for c,a in zip(cols,fields) if not a.strip() or a.strip() in ('待核','待补','未知','无依据')]
  if missing:issues.append(n+' 待核对 '+'、'.join(missing))
  if '起始状态' in cols and i and row.get('起始状态')!=items[i-1].get('结束状态'):issues.append(n+' 前后镜状态不连续')
  if '造型锚点' in cols and i and row.get('造型锚点')!=items[0].get('造型锚点'):issues.append(n+' 造型变动待核')
  if '道具核对' in cols and not row.get('道具核对','').strip():issues.append(n+' 补充持有人与左右手')
  if row.get('资料类型')=='情景重现':issues.append(n+' 画面须标注情景重现')
  if '改编处理' in cols and row.get('改编处理')=='新增':issues.append(n+' 新增内容需作者确认')
  if '结尾钩子' in cols and len(row.get('对白',''))>5*duration:issues.append(n+' 台词过长，按每秒五字初筛，需试读')
  start=elapsed;elapsed+=duration
  if '图别' in cols:start=0;elapsed=duration
  table.append([n,start,elapsed,duration,*fields])
  if '颜色' in cols:
   color=row['颜色']
   if not re.fullmatch('#[0-9a-fA-F]{6}',color):raise ValueError('需要六位十六进制色值')
   slides.append(f'<section data-end="{elapsed}" style="background:{color}"><h1>{html.escape(row["标题"])}</h1><p>{html.escape(row["正文"])}</p></section>')
  text=row.get('旁白') or row.get('口播')
  if text:
   if len(text)>5*duration:issues.append(n+" 口播较密，请缩短文案或延长该镜并重新试读")
   if '依据' in missing or '来源' in missing:issues.append(n+' 缺少出处，已跳过字幕');continue
   if row.get('资料类型')=='情景重现':text='[情景重现] '+text
   cues.append(f'{len(cues)+1}\n{stamp(start)} --> {stamp(elapsed)}\n'+html.escape(' '.join(text.splitlines()))+'\n')
 if '结尾钩子' in cols and elapsed!=90:issues.append('与默认 90 秒目标相差 '+str(elapsed-90)+' 秒')
 if '特效' in cols and items[-1]['秒数']!=1:issues.append('节拍对比按最后一秒定格计算')
 if '特效' in cols and items[-1].get('节拍')!='定格':issues.append('缺少结尾定格')
 if change and change not in ids:raise ValueError('找不到要修改的编号')
 if change:
  pos=[r[0] for r in table].index(change)
  issues.append('修改 '+change+'，建议复查 '+('、'.join(r[0] for r in table[max(0,pos-1):pos+2]) if '图别' not in cols else change))
 out.mkdir(parents=True,exist_ok=False)
 with (out/'plan.csv').open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.writer(f);w.writerow(['编号','起始秒','结束秒','时长',*cols])
  for r in table:w.writerow([("'"+a if isinstance(a,str) and a.lstrip().startswith(('=','+','-','@')) else a) for a in r])
 if cues:(out/'timeline.srt').write_text('\n'.join(cues),encoding='utf-8')
 if slides:
  page='''<!doctype html><html lang="zh"><meta charset=utf-8><title>图文动效预览</title><style>body{margin:4vw;background:#111;color:white;font:18px system-ui}section{aspect-ratio:16/9;display:none;place-content:center;text-align:center;border-radius:16px}section.active{display:grid}h1{font-size:6vw;margin:0;animation:enter .4s ease-out}p{font-size:3vw}@keyframes enter{from{opacity:0;transform:translateY(20px)}}button,input{margin-top:20px;accent-color:lime}input{width:60%}</style>'''+''.join(slides)+'''<button>播放</button><input type=range min=0 step=0.05 value=0><output></output><script>
const scenes=[...document.querySelectorAll("section")],bar=document.querySelector("input"),btn=document.querySelector("button"),end=+scenes.at(-1).dataset.end;
bar.max=end;let start=0,playing=false;
function draw(){const s=scenes.find(e=>+bar.value<+e.dataset.end)||scenes.at(-1);scenes.forEach(e=>e.classList.toggle("active",s===e));document.querySelector("output").textContent=(+bar.value).toFixed(1)+" / "+end+" 秒"}
function tick(){if(!playing)return;bar.value=(performance.now()-start)/1000;draw();if(+bar.value>=end){playing=false;btn.textContent="重播"}else requestAnimationFrame(tick)}
bar.oninput=()=>{start=performance.now()-bar.value*1000;draw()};btn.onclick=()=>{playing=!playing;btn.textContent=playing?"暂停":"播放";if(playing){if(+bar.value>=end)bar.value=0;start=performance.now()-bar.value*1000;tick()}};draw()</script></html>'''
  (out/'preview.html').write_text(page,encoding='utf-8')
 variants={dur:{row["id"]:n for row,n in zip(items,slots)} for dur,slots in choices.items()}
 for sec in LENGTHS:
  if str(sec) not in variants:issues.append(f'{sec} 秒版需要合并镜头')
 result={'条目':len(table),'核对':issues,'节拍备选秒数':variants,'提交数':0}
 if '图别' not in cols:result['总秒数']=elapsed
 (out/'checks.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
 return result
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('file',type=Path);ap.add_argument('output',type=Path);ap.add_argument('--changed');ap.add_argument('--seconds',type=int,choices=LENGTHS)
 a=ap.parse_args()
 try: print(json.dumps(render(json.loads((ROOT/'references/plan.json').read_text(encoding='utf8')),a.file,a.output,a.changed,a.seconds),ensure_ascii=False))
 except (KeyError,ValueError,TypeError,OSError) as e:ap.error('核对输入字段、秒数及输出目录，避免覆盖已有文件。'+str(e))
