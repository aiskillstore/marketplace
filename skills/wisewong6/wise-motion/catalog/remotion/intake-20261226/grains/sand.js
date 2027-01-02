// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
const X = 176, Y = 144, Z = 160, N = 112000;
// 四周、底部各加一层不可进入的哨兵。0 空、1 占据，2 只用于边界。
const S = X + 2, B = S * (Z + 2), LENGTH = B * (Y + 2);
const cell = (x, y, z) => (y + 1) * B + (z + 1) * S + x + 1;
const coord = p => [p % S - 1, Math.floor(p / B) - 1, Math.floor(p % B / S) - 1];
const valid = (x,y,z) => x >= 0 && x < X && y >= 0 && y < Y && z >= 0 && z < Z;
const DX = [1,1,0,-1,-1,-1,0,1], DZ = [0,1,1,1,0,-1,-1,-1];
const offset = Int32Array.from(DX,(dx,i) => dx + S*DZ[i]);
// 0 等待，1 直下，2–9 对应实际方位；相位只改变比较先后。
const SHIFT = Int32Array.from([0,-B,...Array.from(offset,d => d-B)]);
const phase = t => (t*3) & 7;
function border() {
  const a = new Uint8Array(LENGTH);
  a.fill(2,0,B); a.fill(2,LENGTH-B);
  for (let y = 1; y <= Y; y++) {
    const b = y*B;
    a.fill(2,b,b+S); a.fill(2,b+B-S,b+B);
    for (let z=1; z<=Z; ++z) a[b+z*S] = a[b+z*S+S-1] = 2;
  }
  return a;
}

function initial(seed) {
  let q = (seed >>> 0) || 1;
  function rand() {
    q ^= q<<13; q ^= q>>>17; q ^= q<<5;
    return (q>>>0) / 4294967296;
  }
  let vq=(seed^0x7bfa1845)>>>0;
  function altitude(){
    vq^=vq<<13;vq^=vq>>>17;vq^=vq<<5;
    return (vq>>>0)/4294967296;
  }
  const spots = Array.from({length:9}, () => ({
    x: 25 + rand()*(X-50), z: 23 + rand()*(Z-46),
    breadth: 4.3 + rand()*8.8, angle: rand()*Math.PI,
    ratio: 1 + rand()*1.5
  }));
  // 只抽起点。不同点源的粒数由权重决定，所有点源共享高度分布。
  const sum = spots.reduce((a,spot,i) => spot.end=a+(i===0?3:i<3?1.65:0.8),0);
  const occ = new Uint8Array(LENGTH), out = new Int32Array(N);
  for (let i=0;i<N;) {
    const k = rand()*sum;
    let j=0; while(spots[j].end < k) ++j;
    const spot=spots[j], a=rand()*Math.PI*2;
    const r=Math.sqrt(-2*Math.log(1-rand()))*spot.breadth;
    const u=r*Math.cos(a)*spot.ratio, v=r*Math.sin(a);
    const c=Math.cos(spot.angle), s=Math.sin(spot.angle);
    const x=Math.floor(spot.x+c*u-s*v), z=Math.floor(spot.z+s*u+c*v);
    const y=28+Math.floor((.53*rand()+.47*altitude())*(Y-28));
    if (!valid(x,y,z)) continue;
    const p=cell(x,y,z);
    if (!occ[p]) {out[i++]=p; occ[p]=1}
  }
  return out;
}
function allowed(a,p,d) {
  const side=p+offset[d];
  if (a[side] || a[side-B]) return false;
  return !(d&1) || !a[p+DX[d]] || !a[p+DZ[d]*S];
}
function propose(a,p,f) {
  const support=a[p-B];
  if (!support) return 1;
  if (support===2) return 0;
  for(let i=0; i<8; ++i) {
    const d=(i+f)&7;
    if (allowed(a,p,d)) return 2+d;
  }
  return 0;
}
const rank = (code,f) => code===1?1:2+((code-2-f)&7);
class World {
  constructor(positions) {
    this.positions=positions.slice();
    this.mask=border(); this.win=new Uint8Array(LENGTH);
    this.t=0;
    for(const p of positions) {
      if(this.mask[p]!==0) throw Error('初态越界或重叠');
      this.mask[p]=1;
    }
  }
  step() {
    const a=this.mask, w=this.win, pos=this.positions, f=phase(this.t);
    const move=new Uint8Array(pos.length);
    let falling=0,sliding=0,waiting=0,sample=-1,example=-1;
    // 一格一份申请。对于指定终点及方向，源格唯一，所以赢家只需一个字节。
    for (let i=0;i<pos.length;i++) {
      const p=pos[i],code=propose(a,p,f);
      if(!code) continue;
      move[i]=code;
      const dest=p+SHIFT[code], prev=w[dest];
      if(!prev || rank(code,f)<rank(prev,f)) w[dest]=code;
    }
    // 全部目标在旧网格为空，和源格不相交，故可就地提交。
    for(let i=0;i<pos.length;i++) {
      const code=move[i]; if (!code) continue;
      const p=pos[i],dest=p+SHIFT[code];
      if(w[dest]!==code) {
        move[i]=0; ++waiting; if (sample<0) sample=p;
      } else {
        a[p]=0; a[dest]=1; pos[i]=dest;
        if(code===1) ++falling;
        else {++sliding; if(example<0)example=p}
      }
    }
    for (let i=0;i<pos.length;i++) if(move[i]) w[pos[i]]=0;
    this.t++;
    return {move,falling,sliding,waiting,sample,example};
  }
}
// 每 16 轮存一份坐标，其他轮次只存每粒的迁移码。零移动即为固定点。
class Record {
  constructor(seed) {
    this.seed=seed;
    this.shift=SHIFT;
    this.vectors=[[0,0,0],[0,-1,0],...DX.map((v,i)=>[v,-1,DZ[i]])];
    this.start=initial(seed);
    this.world=new World(this.start);
    this.frames=[]; this.stamps=[this.start]; this.end=null;
    this.high=0; this.highAt=0; this.impact=null;
  }
  advance() {
    if(this.end!==null) return false;
    const data=this.world.step();
    if(!data.falling && !data.sliding) {
      this.end=this.frames.length; this.world=null; return false;
    }
    this.frames.push(data);
    const n=this.frames.length;
    // 在当前快照读出第一次触底和第一次达到最高连续柱的轮次。
    const a=this.world.mask;
    const prev=this.high;
    for(let z=0;z<Z;z++)for(let x=0;x<X;x++){
      const p=cell(x,0,z);
      if(a[p+this.high*B]!==1||a[p]!==1)continue;
      let h=1;while(a[p+h*B]===1)h++;
      if(h>this.high)this.high=h;
    }
    if(this.high>prev){
      this.highAt=n;
      if(this.impact===null)this.impact=n;
    }
    if(!(n%16)) this.stamps.push(this.world.positions.slice());
    if(n>=Y*4)throw Error('轮数超过记录上限');
    return true;
  }
  finish() {while(this.advance()){} return this}
  frame(t){return this.frames[t]??null}
  positions(t,out=new Int32Array(N)) {
    if (!Number.isInteger(t)|| t<0 || t>this.frames.length) throw Error('轮次超界');
    out.set(this.stamps[t>>4]);
    for(let k=t&~15;k<t;k++) {
      const moves=this.frames[k].move;
      for(let i=0;i<N;i++) out[i]+=SHIFT[moves[i]];
    }
    return out;
  }
}

// 前台只保留当前一帧的占据和高度，不需要反查颗粒编号。
class Snapshot {
  constructor(){
    this.cells=border();
    this.pos=new Int32Array(N); this.height=new Uint8Array(X*Z);
    this.round=-1; this.record=null;
    // 水的回放记录按轮压缩。仅需解开上一轮移动。
    this.buffer=new Uint8Array(N);
  }
  set(record,t) {
    if (this.round===t && this.record===record) return false;
    const {pos,cells,height}=this;
    if(this.record) for(let i=0;i<N;i++){cells[pos[i]]=0;}
    const consecutive=this.record===record&&this.round+1===t;
    this.before=record.frame(t-1,this.buffer);
    if(consecutive){
      const moves=this.before.move,shift=record.shift;
      for(let i=0;i<N;i++) pos[i]+=shift[moves[i]];
    }else record.positions(t,pos);
    for(let i=0;i<N;i++){cells[pos[i]]=1;}
    let count=0,peak=0,minimum=Y,wet=0;
    for(let z=0;z<Z;z++)for(let x=0;x<X;x++){
      let h=0; const p=cell(x,0,z);
      while(cells[p+h*B]===1) h++;
      height[x+z*X]=h; count+=h; if(h>peak)peak=h;
      if(h<minimum)minimum=h;
      if(h)wet++;
    }
    this.solid=count;this.peak=peak;this.round=t;this.record=record;
    this.minimum=minimum;this.wet=wet;
    return true;
  }
}

export {X,Y,Z,N,S,B,LENGTH,cell,coord,border,initial,World,Record,Snapshot};
