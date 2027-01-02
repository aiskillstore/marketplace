// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,mkdir,writeFile,chmod,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {runInNewContext} from 'node:vm';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';

const root=path.resolve(import.meta.dirname,'..');
const context={process,AbortSignal};
runInNewContext(await readFile(path.join(root,'catalog/export.js'),'utf8'),context);
const {installPackage,packageInstaller}=context.MotionExport;
const version=JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version;
const dependencies={react:'19.3.0','react-dom':'19.3.0',remotion:'4.0.532','@remotion/cli':'4.0.532'};
const companion=deps=>['react','react-dom','remotion','@remotion/cli'].map(name=>name+'@'+deps[name]);
const release=v=>'https://github.com/WiseWong6/wise-motion/releases/download/v'+v+'/wise-motion-'+v+'.tgz';
const installed=(version,deps=dependencies)=>({version,dependencies:deps});
const offline=code=>Object.assign(new Error('connect failed'),{cause:Object.assign(new Error('socket'),{code})});

// 子进程异步运行：本机服务需要父进程的事件循环继续应答，同步等待会把请求堵到超时。
const run=(args,{cwd,env,input}={})=>new Promise(resolve=>{
  const child=spawn(process.execPath,args,{cwd,env});
  let stdout='',stderr='';
  child.stdout.setEncoding('utf8').on('data',chunk=>{stdout+=chunk;});
  child.stderr.setEncoding('utf8').on('data',chunk=>{stderr+=chunk;});
  child.on('close',status=>resolve({status,stdout,stderr}));
  child.stdin.end(input);
});

// probes 依次是 GitHub 对各版本包地址 HEAD 请求的回应：状态码，或抛出的连接错误。
function simulate({probes,results=[{status:0}],installed={version:'0.1.10'},config={version:'0.1.11'}}) {
  const calls=[],messages=[];
  const fetchImpl=async()=>{
    assert.ok(probes.length,'出现额外的 GitHub 查询');
    const next=probes.shift();
    if(next instanceof Error)throw next;
    return {status:next};
  };
  const run=(command,args,options)=>{
    calls.push({command,args:Array.from(args),options});
    assert.ok(results.length,'出现额外的 npm 调用');
    return results.shift();
  };
  const execute=()=>installPackage(config,{run,readInstalled:()=>installed,fetchImpl,log:message=>messages.push(message)});
  return {execute,calls,messages};
}

test('版本已发布时安装该版本的 Release 包，再把包内声明的配套依赖固定到工程',async()=>{
  const env=simulate({probes:[302],results:[{status:0},{status:0}],installed:installed('0.1.11')});
  assert.equal(await env.execute(),'0.1.11');
  assert.deepEqual(env.calls.map(call=>call.args),[
    ['install','--save-exact',release('0.1.11')],
    ['install','--save-exact',...companion(dependencies)]
  ]);
  assert.ok(env.calls.every(call=>call.options.stdio==='inherit'));
  assert.ok(env.messages.some(message=>message.includes('实际使用 wise-motion@0.1.11')));
});

test('版本未发布时逐个向前找同系列旧版，自动降级并改用旧版包声明的配套依赖',async()=>{
  const older={...dependencies,react:'19.2.0','react-dom':'19.2.0',remotion:'4.0.529','@remotion/cli':'4.0.529'};
  const env=simulate({probes:[404,404,200],results:[{status:0},{status:0}],installed:installed('0.1.9',older)});
  assert.equal(await env.execute(),'0.1.9');
  assert.deepEqual(env.calls.map(call=>call.args),[
    ['install','--save-exact',release('0.1.9')],
    ['install','--save-exact',...companion(older)]
  ]);
  assert.ok(env.messages.some(message=>message.includes('0.1.11 尚未发布，自动降级为已发布版本 0.1.9')));
});

for(const code of ['ENOTFOUND','EAI_AGAIN','ECONNRESET','ETIMEDOUT','EACCES','E401','E403'])
test('联网或权限错误不触发降级：'+code,async()=>{
  // 连接错误以异常形式出现，HTTP 401、403 以状态码出现；两者都不能被当成“版本尚未发布”。
  const reply=/^\d+$/.test(code.slice(1))?Number(code.slice(1)):offline(code);
  const env=simulate({probes:[reply]});
  await assert.rejects(env.execute,error=>error.code===code);
  assert.equal(env.calls.length,0);
});

test('同系列没有已发布的旧版时停止，不跨版本系列，也不安装预发布版',async()=>{
  const env=simulate({probes:[404,404],config:{version:'0.1.1'}});
  await assert.rejects(env.execute,/0\.1\.1 尚未发布.*没有可降级的稳定版/);
  assert.equal(env.calls.length,0);
});

test('版本号不完整时既不查询 GitHub 也不安装',async()=>{
  const env=simulate({probes:[],config:{version:'0.1.11; echo unsafe'}});
  await assert.rejects(env.execute,/完整的稳定版本号/);
  assert.equal(env.calls.length,0);
});

test('包安装失败不再试旧版，实际版本不符也不能报成功',async()=>{
  const failure=simulate({probes:[302],results:[{status:1}],installed:installed('0.1.11')});
  await assert.rejects(failure.execute,/安装失败/);
  assert.equal(failure.calls.length,1);
  const mismatch=simulate({probes:[302],results:[{status:0},{status:0}]});
  await assert.rejects(mismatch.execute,/实际安装版本/);
  assert.equal(mismatch.calls.length,1);
});

test('包内配套依赖不是固定版本时，不写进目标工程',async()=>{
  for(const declared of [{...dependencies,remotion:'^4.0.532'},{react:'19.3.0'}]) {
    const env=simulate({probes:[302],results:[{status:0},{status:0}],installed:installed('0.1.11',declared)});
    await assert.rejects(env.execute,/配套依赖缺少固定版本：(remotion|react-dom)/);
    assert.equal(env.calls.length,1);
  }
});

test('降级后确认动效和样式存在，缺失时给出明确提示',async()=>{
  for(const [registry,accepted] of [
    [{effects:[{id:'terminal-code',variants:[{id:'command-log'}]}]},true],
    [{effects:[]},false],
    [{effects:[{id:'terminal-code',variants:[{id:'default'}]}]},false]
  ]){
    const env=simulate({config:{version:'0.1.11',effectId:'terminal-code',variantId:'command-log'},
      installed:{...installed('0.1.10'),registry},probes:[404,302],results:[{status:0},{status:0}]});
    if(accepted)assert.equal(await env.execute(),'0.1.10');
    else {await assert.rejects(env.execute,/0\.1\.10.*terminal-code\/command-log/);assert.ok(!env.messages.some(message=>message.includes('安装完成')));}
  }
});

test('浏览器复制命令、导出安装文件和源码命令都可在空工程实际执行',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'wise-package-install-'));
  // 本机服务扮演 GitHub：源码版本还没有 Release，同系列只有 0.1.10 已发布。
  const server=createServer((request,response)=>{
    response.writeHead(/\/v0\.1\.10\/wise-motion-0\.1\.10\.tgz$/.test(request.url)?302:404,{Location:'http://127.0.0.1/asset'});
    response.end();
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const base='http://127.0.0.1:'+server.address().port;
    const bin=path.join(dir,'bin');await mkdir(bin);
    const log=path.join(dir,'calls.jsonl');
    // 用临时 npm 替身走真实子进程及文件读取，不联网或更改本工程依赖。
    const fakeNpm=`#!${process.execPath}
const fs=require('node:fs'),path=require('node:path');
const args=process.argv.slice(2);
fs.appendFileSync(process.env.WISE_INSTALL_TEST_LOG,JSON.stringify(args)+'\\n');
const target=process.env.WISE_INSTALL_TEST_TARGET;
if(args[0]==='install'&&args[2]===target){
  const destination=path.join(process.cwd(),'node_modules/wise-motion');
  fs.mkdirSync(path.join(destination,'dist'),{recursive:true});fs.mkdirSync(path.join(destination,'catalog'),{recursive:true});
  fs.writeFileSync(path.join(destination,'package.json'),JSON.stringify({version:'0.1.10',dependencies:${JSON.stringify(dependencies)},exports:'./dist/index.mjs'}));
  fs.writeFileSync(path.join(destination,'dist/index.mjs'),'');
  fs.writeFileSync(path.join(destination,'catalog/registry.json'),JSON.stringify({effects:[{id:'word-slam'}]}));
}else if(args[0]==='install'&&args.includes('react@19.3.0')){}
else process.exitCode=2;
`;
    await writeFile(path.join(bin,'npm'),fakeNpm);await chmod(path.join(bin,'npm'),0o755);
    // 用预加载模块把子进程里的 GitHub 查询转到本机服务，安装程序本身原样执行，没有可改写的下载地址。
    const preload=path.join(dir,'github.cjs');
    await writeFile(preload,`const fetchOriginal=globalThis.fetch,base=process.env.WISE_INSTALL_TEST_BASE;
globalThis.fetch=(url,options)=>fetchOriginal(String(url).replace('https://github.com/WiseWong6/wise-motion/releases',base),options);
`);
    const env={...process.env,PATH:bin+path.delimiter+process.env.PATH,NODE_OPTIONS:'--require '+preload,
      WISE_INSTALL_TEST_BASE:base,WISE_INSTALL_TEST_LOG:log,WISE_INSTALL_TEST_TARGET:release('0.1.10')};
    const installer=packageInstaller({effectId:'word-slam'});
    assert.ok(installer.includes('fetchImpl=fetch,'),'安装程序必须默认使用全局 fetch');
    const filename=path.join(dir,'install-wise-motion.cjs');await writeFile(filename,installer);
    const standalone=await run([filename],{cwd:dir,env});
    assert.equal(standalone.status,0,standalone.stderr);
    assert.match(standalone.stdout,/自动降级为已发布版本 0\.1\.10/);
    const stdin=await run(['--input-type=commonjs'],{cwd:dir,env,input:installer});
    assert.equal(stdin.status,0,stdin.stderr);
    const cli=await run([path.join(root,'scripts/install-package.mjs'),'word-slam'],{cwd:dir,env});
    assert.equal(cli.status,0,cli.stderr);
    const calls=(await readFile(log,'utf8')).trim().split('\n').map(line=>JSON.parse(line));
    const packages=calls.filter(args=>args[0]==='install'&&args[2]===release('0.1.10'));
    assert.equal(packages.length,3);
    assert.ok(calls.filter(args=>args[0]==='install').every(args=>args[2]===release('0.1.10')||args.includes('react@19.3.0')));
    const source=await run([path.join(root,'scripts/install-package.mjs')],{cwd:root,env});
    assert.equal(source.status,1);assert.match(source.stderr,/不能安装到 Wise Motion 源码目录/);
  }finally{await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});}
});
