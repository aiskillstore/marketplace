// Modified 2026-12-15: native credential vault; no secret arguments or stdout.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { log } from './shared/safe_log.mjs';
const regions = {cn:'https://klingai.com',sg:'https://kling.ai'};
const region=process.argv[2];
try {
  if (!Object.hasOwn(regions,region) || !/^[a-f0-9]{64}$/.test(process.env.KLING_GENERATION||'') || !process.env.KLING_PYTHON) throw Error();
  const {runDeviceBindFlow} = await import('./shared/device.mjs');
  await runDeviceBindFlow({bindBase:regions[region],store:(key)=>{
    const proc=spawnSync(process.env.KLING_PYTHON,['-I','-B',fileURLToPath(new URL('vault.py',import.meta.url)),region],{
      input:JSON.stringify({key}),stdio:['pipe','ignore','ignore'],timeout:45000,windowsHide:true
    });
    if (proc.status!==0) throw Error();
  }});
  log('bound');
} catch (err) {
  log(err?.bindCode==='42601'?'updated':'failed');
  process.exitCode=1;
}
