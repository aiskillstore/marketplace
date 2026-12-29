// Render the user's actual edited HTML, fixing every CSS animation to the same timestamp.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { access, link, mkdtemp, rm } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [input, output, fpsArg='60'] = process.argv.slice(2);
const fps=Number(fpsArg);
if (!input || !output || !Number.isInteger(fps) || fps<1 || fps>60) throw Error('用法: node scripts/render-html.mjs title.html title.mp4 [fps]');
const dest=resolve(output);
await access(dest).then(()=>{throw Error('输出已存在')},err=>{if(err.code!=='ENOENT')throw err});
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN || undefined});
const tmp=await mkdtemp(join(dirname(dest),'.title-'));
let encoder;
try {
  const page=await browser.newPage();
  await page.goto(pathToFileURL(resolve(input)).href);
  const meta=await page.locator('[data-stage]').evaluate(async el=>{
    await document.fonts.ready;
    const box=el.getBoundingClientRect();
    return [Math.round(box.width),Math.round(box.height),el.getAnimations()[0].effect.getTiming().duration];
  });
  const [width,height,ms]=meta;
  if (!Number.isFinite(ms) || ms<=0) throw Error('找不到片头时长');
  await page.setViewportSize({width,height});
  const file=join(tmp,basename(dest));
  encoder=spawn(process.env.FFMPEG_BIN || 'ffmpeg',['-nostdin','-v','error','-n','-f','image2pipe','-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',file],{stdio:['pipe','ignore','inherit']});
  const completed=once(encoder,'close');
  completed.catch(()=>{});
  encoder.stdin.on('error',()=>{});
  const count=Math.max(2,Math.round(ms*fps/1000));
  for(let i=0;i<count;i++){
    await page.evaluate(t=>document.getAnimations().forEach(a=>{a.pause();a.currentTime=t}),ms*i/(count-1));
    const frame=await page.screenshot({type:'png'});
    await new Promise((done,fail)=>encoder.stdin.write(frame,err=>err?fail(err):done()));
  }
  encoder.stdin.end();
  const [status]=await completed;
  if(status!==0)throw Error('FFmpeg 渲染失败');
  await link(file,dest);
} finally {
  encoder?.kill();
  await browser.close();
  await rm(tmp,{recursive:true,force:true});
}
