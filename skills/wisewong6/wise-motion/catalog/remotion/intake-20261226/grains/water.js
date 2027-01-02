// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import * as M from './sand.js';
const {X,Y,Z,S,B,N,LENGTH,border}=M;
const side=[1,S,-1,-S];
const SHIFT=Int32Array.of(0,-B,...side);
const vectors=[[0,0,0],[0,-1,0],[1,0,0],[0,0,1],[-1,0,0],[0,0,-1]];
const INF=65535; // 一层最多 X×Z 个格子，有限距离小于这个数。
class World {
  constructor(positions){
    this.positions=Int32Array.from(positions);
    this.mask=border();
    this.t=0;
    for(const p of this.positions){
      if(this.mask[p]!==0)throw Error('初态越界或重叠');
      this.mask[p]=1;
    }
    this.height=new Uint8Array(B);
    this.distance=new Uint16Array(LENGTH);
    this.queue=new Int32Array(positions.length);
    this.incoming=new Uint8Array(LENGTH);
    this.outgoing=new Uint8Array(LENGTH);
    this.move=new Uint8Array(positions.length);
  }
  signal(){
    const {mask:a,height:h,distance:d,queue}=this;
    let low=Y,high=0,wet=0,tail=0;
    // 连续触底的水才能支撑水平流动。高度只是三维支持标志的紧凑索引。
    for(let z=1;z<=Z;z++)for(let k=z*S+1,end=k+X;k<end;k++){
      let y=0;
      while(a[k+(1+y)*B]===1)y++;
      h[k]=y;
      if(y)wet++;
      if(y>high)high=y;
      if(y<low)low=y;
    }
    this.low=low;this.high=high;this.wet=wet;
    // 全满的截面没有缺口，最高层上没有受支撑的水。两者都不必扫描。
    if(high-low<2)return 0;
    d.fill(0,(low+1)*B,high*B);
    for(let z=1;z<=Z;z++)for(let k=z*S+1,end=k+X;k<end;k++){
      const stop=Math.min(h[k],high-1);
      for(let y=low,p=k+(1+low)*B;y<stop;y++,p+=B){
        if(!a[p-1]||!a[p+1]||!a[p-S]||!a[p+S]){
          d[p]=1;queue[tail++]=p;
        }else d[p]=INF;
      }
    }
    // 每一波只读相邻的四个面，相同距离的格子对下一波的作用完全相同。
    for(let j=0;j<tail;j++){
      const p=queue[j],next=d[p]+1;
      for(let dir=0;dir<4;dir++){
        const q=p+side[dir];
        if(d[q]===INF){d[q]=next;queue[tail++]=q}
      }
    }
    return tail;
  }
  step(buffer){
    const {mask:a,positions:pos,distance:d,queue,incoming,outgoing}=this;
    const count=this.signal(),f=this.t&3;
    // 从缺口向外依次处理。只准沿距离减一的方向申请，也可接替本轮已确定流走的水。
    // 同距离的格子只能争同一批目标。整波竞争定下来后，下一波才会读它。
    for(let i=0;i<count;i++){
      const base=queue[i],p=base+B;
      if(a[p]!==1)continue;
      for(let r=0;r<4;r++){
        const dir=(f+r)&3,q=p+side[dir],b=q-B;
        if(d[b]!==d[base]-1||(!d[b]&&a[b]))continue;
        if(a[q]===1 ? !outgoing[q] : a[q]||a[q+B]===1)continue;
        const prev=incoming[q];
        if(!prev||((prev-2-f)&3)>r){
          if(prev)outgoing[q-SHIFT[prev]]=0;
          incoming[q]=dir+2;outgoing[p]=dir+2;
        }
        break;
      }
    }
    const move=buffer||new Uint8Array(pos.length);
    let falling=0,flowing=0,relays=0;
    for(let i=0;i<pos.length;i++){
      const p=pos[i],c=outgoing[p];
      if(a[p]!==1){move[i]=0;continue} // 水汽仍保留原编号，由回雨子步移动。
      if(!a[p-B]){move[i]=1;falling++}
      else {
        move[i]=c;
        if(c){
          flowing++;
          if(a[p+SHIFT[c]])relays++;
          outgoing[p]=0;
        }
      }
    }
    // 所有申请与计数已经确定，统一清源，再统一写入。
    for(let i=0;i<pos.length;i++)if(move[i])a[pos[i]]=0;
    for(let i=0;i<pos.length;i++)if(move[i]){
      const q=pos[i]+=SHIFT[move[i]];
      incoming[q]=0;
      if(a[q])throw Error('目标重复或越过边界');
      a[q]=1;
    }
    this.t++;
    return {move,falling,flowing,relays};
  }
}

// 空中近乎全员移动时，每份水占半字节。稀疏时仅记录有移动的编号与方向。
function pack(move,count){
  if(8*count<move.length){
    const data=new Uint32Array(count);
    for(let i=0,k=0;i<move.length;i++)if(move[i])data[k++]=(i<<3)|move[i];
    return data;
  }
  const data=new Uint8Array(move.length/2);
  for(let i=0;i<data.length;i++)data[i]=move[2*i]|(move[2*i+1]<<4);
  return data;
}
const stride=32;
class Record {
  constructor(seed){
    this.seed=seed;this.start=M.initial(seed);
    this.shift=SHIFT;this.vectors=vectors;
    this.world=new World(this.start);
    this.frames=[];this.stamps=[this.start];
    this.end=null;this.impact=null;this.spread=null;this.high=0;this.highAt=0;
  }
  advance(){
    if(this.end!==null)return false;
    const w=this.world,t=this.frames.length;
    const {move,falling,flowing,relays}=w.step(w.move);
    // signal 在提交前统计，所以这些值描述的是第 t 轮。
    if(w.wet&&this.impact===null)this.impact=t;
    if(w.wet===X*Z&&this.spread===null)this.spread=t;
    if(w.high>this.high){this.high=w.high;this.highAt=t}
    if(!falling&&!flowing){
      this.end=t;this.world=null;
      return false;
    }
    this.frames.push({data:pack(move,falling+flowing),falling,flowing,relays});
    if(!((t+1)%stride))this.stamps.push(w.positions.slice());
    return true;
  }
  finish(){while(this.advance()){}return this}
  frame(t,out=new Uint8Array(N)){
    const frame=this.frames[t];
    if(!frame)return null;
    const {data,falling,flowing,relays}=frame;
    if(data instanceof Uint32Array){
      out.fill(0);
      for(let i=0;i<data.length;i++)out[data[i]>>3]=data[i]&7;
    }else{
      for(let i=0;i<data.length;i++){out[2*i]=data[i]&15;out[2*i+1]=data[i]>>4}
    }
    return {move:out,falling,flowing,relays};
  }
  positions(t,out=new Int32Array(N)){
    if(!Number.isInteger(t)||t<0||t>this.frames.length)throw Error('轮次超界');
    const page=Math.floor(t/stride);
    out.set(this.stamps[page]);
    for(let j=page*stride;j<t;j++){
      const data=this.frames[j].data;
      if(data instanceof Uint32Array){
        for(let i=0;i<data.length;i++)out[data[i]>>3]+=SHIFT[data[i]&7];
      }else{
        for(let i=0;i<data.length;i++){
          out[2*i]+=SHIFT[data[i]&15];
          out[2*i+1]+=SHIFT[data[i]>>4];
        }
      }
    }
    return out;
  }
}


export {World,Record};
