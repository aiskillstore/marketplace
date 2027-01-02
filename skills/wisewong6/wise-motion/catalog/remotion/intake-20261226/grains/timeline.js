// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import {Record as SandRecord} from './sand.js';
import {Record as WaterRecord} from './water.js';

const records = new Map();
const pause = () => typeof globalThis.scheduler?.yield === 'function'
  ? globalThis.scheduler.yield()
  : new Promise(done => setTimeout(done, 0));

async function prepare(entry, spec) {
  // 生成记录的快慢不参与时间换算。离开卡片时可在下一批开始前停止求解。
  await pause();
  if (!entry.refs) return;
  const Record = spec.water ? WaterRecord : SandRecord;
  const record = new Record(5189);
  while (entry.refs) {
    const limit = Math.min(record.frames.length + (spec.water ? 2 : 4), spec.end + 1);
    while (record.frames.length < limit) {
      if (!record.advance()) break;
    }
    if (record.frames.length > spec.end || record.end !== null) {
      if (spec.water ? record.spread !== spec.end : record.end !== spec.end) {
        throw new Error('演化终点与所选镜头不符');
      }
      record.world = null;
      entry.record = record;
      return;
    }
    await pause();
  }
}

export function acquireTimeline(spec) {
  const key = spec.water ? 'water' : 'sand';
  let entry = records.get(key);
  if (!entry) {
    entry = {refs: 0, record: null};
    records.set(key, entry);
    entry.ready = prepare(entry, spec);
  }
  entry.refs++;
  let released = false;
  return {
    ready: entry.ready,
    get record() { return entry.record; },
    release() {
      if (released) return;
      released = true;
      if (--entry.refs === 0) {
        records.delete(key);
        entry.record = null;
      }
    }
  };
}
