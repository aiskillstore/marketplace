"""Local review of user-supplied project rows. No network or paid tasks."""
import argparse,csv,json,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def rect(s):
 a,b,c,d=map(float,s.split(','))
 if not (0<=a<c<=100 and 0<=b<d<=100):raise ValueError
 return a,b,c,d
def render(d,file,out,change):
 cols=d['columns']
 kind=d['slug']
 inp=json.loads(file.read_text(encoding='utf-8-sig'))
 if inp.get('slug',kind)!=kind:raise ValueError('模板不匹配')
 items=inp['shots']
 if not isinstance(items,list) or not 1<=len(items)<=300:raise ValueError('需要 1–300 行')
 elapsed=0;issues=[];table=[];ids=set();last={};groups={};keep={};axis=None
 def note(msg):issues.append(n+' '+msg)
 for row in items:
  n=row['id'];duration=row['秒数']
  if not isinstance(n,str) or not re.fullmatch('[A-Za-z0-9_-]{1,36}',n) or n in ids:raise ValueError('编号重复或无效')
  ids.add(n)
  if type(duration)!=int or not 1<=duration<=600:raise ValueError('时长范围为1到600秒')
  fields=[row.get(c,'') for c in cols]
  if not all(isinstance(a,str) for a in fields):raise ValueError('内容字段须为文字')
  missing=[c for c,a in zip(cols,fields) if a.strip() in ('','待核','未知','待补')]
  if missing:note('待核对 '+'、'.join(missing))
  for key,feature in [('角色编号','识别特征'),('场景编号','空间锚点'),('道具编号','起始状态')]:
   if key not in cols or key in missing:continue
   group=row[key]
   groups.setdefault(group,[]).append(n)
   if key=='道具编号':
    if group in last and last[group][0]!=row.get(feature):note('与 '+last[group][1]+' 道具状态不连续')
    last[group]=(row.get('结束状态'),n)
   elif feature not in missing and keep.setdefault(group,row[feature])!=row[feature]:note(feature+'与本组首项不同，需复查')
  if '轴侧' in cols:
   if axis and axis!=row.get('轴侧') and row.get('过渡','').strip() in ('','无','硬切','切近','待核'):note('跨轴未说明过渡')
   if row.get('遮挡') not in ('无','无明显遮挡'):note('检查遮挡')
   axis=row.get('轴侧')
  if '标题框' in cols:
   try:
    a,b,c,e=rect(row.get('标题框',''));f,g,h,j=rect(row.get('主体框',''))
    if min(c,h)>max(a,f) and min(e,j)>max(b,g):note('标题与主体重叠')
   except ValueError:note('坐标范围或顺序错误')
  start=0 if '图别' in cols else elapsed;elapsed=start+duration
  table.append([n,start,elapsed,duration,*fields])
 if kind=='kling-scene-control':
  expected=[r['图别'] for r in d['shots']]
  if [r.get('图别') for r in items]!=expected:issues.append('核对九格数量和机位顺序')
  if len(groups)!=1:issues.append('应保持单一场景编号')
 if change:
  if change not in ids:raise ValueError('找不到修改项')
  adjacent=next((v for v in groups.values() if change in v),[r[0] for r in table])
  k=adjacent.index(change)
  issues.append('修改 '+change+'，建议复查 '+ '、'.join(adjacent if '图别' in cols and groups else adjacent[max(0,k-1):k+2]))
 out.mkdir(parents=True,exist_ok=False)
 with (out/'plan.csv').open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.writer(f);w.writerow(['编号','起始秒','结束秒','时长',*cols])
  for r in table:w.writerow([("'"+a if isinstance(a,str) and a.lstrip().startswith(('=','+','-','@')) else a) for a in r])
 result={'条目':len(table),'核对':issues,'关联编号':groups,'提交数':0}
 if '图别' not in cols:result['总秒数']=elapsed
 (out/'checks.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
 return result
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('file',type=Path);ap.add_argument('output',type=Path);ap.add_argument('--changed')
 a=ap.parse_args()
 try:print(json.dumps(render(json.loads((ROOT/'references/plan.json').read_text(encoding='utf8')),a.file,a.output,a.changed),ensure_ascii=False))
 except (KeyError,ValueError,TypeError,OSError) as e:ap.error('核对输入字段、秒数及输出目录。'+str(e))
