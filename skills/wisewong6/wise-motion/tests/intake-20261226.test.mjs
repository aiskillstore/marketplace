// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {projectFor} from '../scripts/export.mjs';
import {SPECS as colony} from '../catalog/remotion/intake-20261226/colony/specs.js';
import {createTrack, mulberry32, sampleNext} from '../catalog/remotion/intake-20261226/colony/field.js';
import * as routes from '../catalog/remotion/intake-20261226/colony/routes.js';
import {SPECS as grains, resolveSpec} from '../catalog/remotion/intake-20261226/grains/specs.js';
import {acquireTimeline} from '../catalog/remotion/intake-20261226/grains/timeline.js';
import {Snapshot, coord, N, X, Z} from '../catalog/remotion/intake-20261226/grains/sand.js';
import {mountSurface} from '../catalog/remotion/intake-20261226/stage.js';

const digest = data => createHash('sha256').update(data).digest('hex');
const registry = JSON.parse(readFileSync(new URL('../catalog/registry.json',import.meta.url),'utf8'));
const added = registry.effects.filter(e => e.source.path.includes('intake-20261226'));

test('准备期间保留最后一次定位，缩略图保留位图，提前离开和失败只释放一次', async () => {
  function setup() {
    let finish, released=0, disposed=0, removed=0;
    const times=[];
    const ready=new Promise(done=>{finish=done;});
    const canvas={style:{},getContext:()=>({save(){},restore(){},beginPath(){}}),remove(){removed++;}};
    const host={ownerDocument:{createElement:()=>canvas},appendChild(node){assert.equal(node,canvas);}};
    const draw=mountSurface(host,{width:1080,height:1440,durationMs:1000},()=>{
      return Object.assign(time=>times.push(time),{dispose:()=>{disposed++;}});
    },()=>({ready,release(){released++;}}));
    return {finish,draw,times,state:()=>[released,disposed,removed,canvas.width,canvas.height]};
  }
  const a=setup();
  a.draw(800);a.draw(310);a.finish();
  await a.draw.ready;
  a.draw(310);a.draw(1001);a.draw(-1);
  a.draw.destroy(true);a.draw.destroy();a.draw(80);
  assert.deepEqual(a.times,[.31,1,0]);
  assert.deepEqual(a.state(),[1,1,0,1080,1440]);
  const b=setup();
  b.draw(400);b.draw.destroy();b.finish();await b.draw.ready;
  assert.deepEqual(b.state(),[1,0,1,0,0]);
  assert.deepEqual(b.times,[]);
  const c=setup();
  c.finish(Promise.reject(new Error('准备失败')));
  await assert.rejects(c.draw.ready,/准备失败/);
  c.draw.destroy();
  assert.deepEqual(c.state(),[1,0,1,0,0]);
});

test('两组动作的十八种画面各有独立工程，版本、画幅、素材和实际绘制入口相符', async () => {
  assert.equal(added.length, 16);
  const ids = new Set();
  for (const entry of added) {
    assert.equal(entry.kind,'action');
    assert.equal(entry.layer,'own-background');
    for (const variant of entry.variants || [null]) {
      const {kind, files, effect} = await projectFor(entry.id, {variantId:variant?.id});
      assert.equal(kind,'standalone');
      const factory = effect.source.factory;
      assert.ok(!ids.has(factory));
      ids.add(factory);
      const spec = colony.find(item => item.id === factory) || resolveSpec(entry.id,variant?.id);
      assert.equal(spec.id,factory);
      assert.equal(effect.duration_ms,spec.durationMs);
      assert.equal(effect.preview_ms,spec.previewMs);
      const component = effect.source.remotion;
      assert.equal(component.width,1080);
      assert.equal(component.height,spec.paint ? 1440 : 1080);
      assert.equal(component.fps,spec.water ? 60 : 30);
      assert.ok(files[component.component].includes('export function ' + component.export_name));
      assert.ok(files['index.jsx'].includes(JSON.stringify(entry.id)));
      if (variant) assert.ok(files['index.jsx'].includes(JSON.stringify(variant.id)));
      const pkg = JSON.parse(files['package.json']);
      assert.equal(pkg.dependencies.remotion, '4.0.532');
      assert.ok(pkg.scripts['check:source']);
      const manifest = JSON.parse(files[Object.keys(files).find(file => file.endsWith('/SOURCE.json'))]);
      for (const [file, hash] of Object.entries(manifest.implementation)) {
        assert.equal(digest(files[file]),hash,file);
        assert.doesNotMatch(files[file],/\/Users\/|https?:\/\/|window\.(V15|ANT_ENGINE)|Math\.random\(/);
      }
      assert.equal(Boolean(files['binary-assets.json']), Boolean(spec.font));
      if (spec.font) {
        const [font] = JSON.parse(files['binary-assets.json']);
        assert.equal(digest(files[font.target]),font.sha256);
        assert.ok(files['prepare-assets.mjs'] && files['catalog/assets/knowledge-video/OFL-SmileySans.txt']);
      }
    }
  }
  assert.deepEqual(ids,new Set([...colony,...grains].map(spec => spec.id)));
});

test('路径回看与顺播得到同一只蚂蚁的位置、朝向与信息素场', () => {
  for (const cfg of [routes.ruleSandbox({lead:52,steadyWalk:true}), routes.emergentHighway(),
    routes.forageAroundBark(), routes.twigSpiralCapture({followers:6,trackSurface:true})]) {
    const track = createTrack(cfg, 760, 15);
    function at(frame) {
      const {ants, field} = track.stateAt(frame);
      return [ants.x, ants.y, ants.h, field.a].map(digest);
    }
    const probe = at(334);
    assert.notDeepEqual(probe, at(716));
    at(27);
    assert.deepEqual(probe, at(334));
    at(527);
    assert.deepEqual(probe, at(334));
  }
});

test('Top-p 保留跨过 90% 的第五项，按固定抽样落在候选范围内', () => {
  const logits = Float32Array.from([.44,.19,.14,.1,.07,.035,.025].map(Math.log));
  const result = sampleNext(logits,{temperature:1,topP:.9},mulberry32(13));
  assert.deepEqual(result.kept,[0,1,2,3,4]);
  assert.ok(Math.abs(result.kept.reduce((p,i)=>p+result.probs[i],0) - .94) < 1e-6);
  assert.equal(result.index,1);
});

test('积沙和行水从同一初态开始，回看仍保持粒数、首次触底与终点', async () => {
  let initial;
  for (const spec of grains.filter(item=>!item.grid)) {
    const first = acquireTimeline(spec);
    const second = acquireTimeline(resolveSpec(spec.id,'grid'));
    try {
      await Promise.all([first.ready, second.ready]);
      const record = first.record;
      assert.equal(record,second.record);
      first.release();
      assert.equal(record.impact,28);
      assert.equal(record.world,null);
      initial ??= digest(record.start);
      assert.equal(digest(record.start),initial);
      const snap = new Snapshot();
      for (const frame of [spec.end,0,1,28,29,128,spec.end]) {
        snap.set(record,frame);
        assert.equal(snap.pos.length,N);
        assert.equal(digest(snap.pos),digest(record.positions(frame)));
        assert.equal(new Set(snap.pos).size,N);
      }
      if (spec.water) {
        assert.equal(record.spread,324);
        assert.equal(snap.wet,X*Z);
        assert.deepEqual([177,178,179,180].map(t=>coord(record.positions(t)[40050])),
          [[76,11,68],[75,11,68],[74,11,68],[74,10,68]]);
      } else {
        assert.deepEqual([record.end,record.high,record.highAt],[177,23,104]);
        assert.equal(snap.solid,N);
      }
    } finally {
      first.release();
      second.release();
    }
    assert.equal(first.record,null);
  }
  const left = acquireTimeline(grains[0]);
  left.release();
  await left.ready;
  assert.equal(left.record,null);
});
