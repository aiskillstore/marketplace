// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import * as Matter from './sand.js';
const {X,Z,Y,S,B,N,cell}=Matter;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
function basis(yaw,pitch) {
  const s=Math.sin(yaw), c=Math.cos(yaw), h=Math.sin(pitch), v=Math.cos(pitch);
  return {right:[c,0,-s],up:[-s*h,v,-c*h],front:[-s*v,-h,-c*v]};
}
function camera(look,yaw,pitch,dist,span,aspect,ortho=false,shift=0) {
  const axes=basis(yaw,pitch),eye=add(look,axes.front,-dist);
  const {right,up,front}=axes;
  const half=span*.5, f=ortho ? 1/half : dist/half;
  const uniforms={eye,right,up,front,proj:[f/aspect,f,+ortho,shift]};
  return {...uniforms,aspect,uniforms,look,yaw,pitch,dist,span};
}
function program(gl,vertex,fragment) {
  const handle=gl.createProgram();
  function attach(type,source) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,'#version 300 es\nprecision highp float;\nprecision highp int;\n'+source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
      throw Error('着色程序编译失败 '+gl.getShaderInfoLog(shader));
    }
    gl.attachShader(handle,shader);gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER,vertex);attach(gl.FRAGMENT_SHADER,fragment);
  gl.linkProgram(handle);
  if(!gl.getProgramParameter(handle,gl.LINK_STATUS))throw Error('绘制程序链接失败 '+gl.getProgramInfoLog(handle));
  const locs={};
  for(let i=0;i<gl.getProgramParameter(handle,gl.ACTIVE_UNIFORMS);i++){
    const {name,type}=gl.getActiveUniform(handle,i);
    locs[name]={type,where:gl.getUniformLocation(handle,name)};
  }
  return (values={})=>{
    gl.useProgram(handle);
    for(const name in values) {
      const v=values[name], slot=locs[name];
      if(!slot)continue;
      const {type,where}=slot;
      if(type===gl.FLOAT)gl.uniform1f(where,v);
      else if(type===gl.FLOAT_VEC2)gl.uniform2fv(where,v);
      else if(type===gl.FLOAT_VEC3)gl.uniform3fv(where,v);
      else if(type===gl.FLOAT_VEC4)gl.uniform4fv(where,v);
      else gl.uniform1i(where,v);
    }
  };
}
function texture(gl,unit,w,h,buffer,format=gl.RGBA8,channels=gl.RGBA,type=gl.UNSIGNED_BYTE,
  repeat=false,mipmap=false,linear=true) {
  const tex=gl.createTexture();
  const bind=()=>{gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex)};
  bind();
  const edge=repeat?gl.REPEAT:gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,edge);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,edge);
  const filter=linear?gl.LINEAR:gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mipmap?gl.LINEAR_MIPMAP_LINEAR:filter);
  gl.texImage2D(gl.TEXTURE_2D,0,format,w,h,0,channels,type,buffer);
  if(mipmap)gl.generateMipmap(gl.TEXTURE_2D);
  function update(pixels) {
    bind(); gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,h,channels,type,pixels);
  }
  return {tex,bind,unit,update};
}
function dynamicBuffer(gl,len,attributes) {
  const vao=gl.createVertexArray(),buffer=gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,len,gl.DYNAMIC_DRAW);
  for (const [loc,size,type,stride,offset,divisor=0,norm=false] of attributes) {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc,size,type,norm,stride,offset);
    if(divisor)gl.vertexAttribDivisor(loc,divisor);
  }
  gl.bindVertexArray(null);
  return {vao,upload:(data,used=data.length)=>{
    if(!used)return;
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,used);
  }};
}
// 相机按视平面高度定义，投影/拾取/两边定位使用同一组参数。
const lens=`
  uniform vec3 eye,right,up,front;
  uniform vec4 proj;
  vec4 screenPoint(vec3 p) {
    vec3 delta=p-eye;
    float z=dot(front,delta);
    float w=mix(z,1.,proj.z);
    vec2 xy=vec2(dot(right,delta),dot(up,delta))*proj.xy;
    float depth=mix(1.00125*z-1.0006,(z-440.)/440.,proj.z);
    return vec4(xy.x,xy.y+proj.w*w,depth,w);
  }
`;
const quad=`
  out vec2 uv;
  void main(){
    vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
    uv=p;
    gl_Position=vec4(p*2.-1.,.999999,1.);
  }`;
// 用连续堆高估算局部坡向。平滑量只调节明暗，绝不参与坐标、形状或拾取。
const cells=X*Z;
function smoothHeights(src,out,temp) {
  let input=src;
  for(let k=0;k<3;k++){
    for(let z=0;z<Z;z++)for(let x=0,i=z*X;x<X;x++,i++){
      temp[i]=((x>1?input[i-2]:0)+4*(x?input[i-1]:0)+6*input[i]+4*(x<X-1?input[i+1]:0)+(x<X-2?input[i+2]:0))/16;
    }
    for(let z=0;z<Z;z++)for(let x=0,i=z*X;x<X;x++,i++){
      out[i]=((z>1?temp[i-X-X]:0)+4*(z?temp[i-X]:0)+6*temp[i]+4*(z<Z-1?temp[i+X]:0)+(z<Z-2?temp[i+X+X]:0))/16;
    }
    input=out;
  }
}
const particleShadows=`
  uniform highp sampler3D densityMap;
  float transmission(vec3 p) {
    vec2 floorPoint=p.xz+p.y*vec2(2.,1.04);
    vec2 st=(floorPoint+vec2(112.,94.))/vec2(512.,352.);
    float density=textureLod(densityMap,vec3(st,(p.y/8.+.5)/19.),0.).r;
    return exp(-2.94*density);
  }
`;
function shadowVolume(gl){
  // 沿光源方向将悬空颗粒投到 19 层粗网格，累计上方遮挡。只参与明暗计算。
  const tex=gl.createTexture();
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_3D,tex);
  gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,256,176,19,0,gl.RED,gl.UNSIGNED_BYTE,null);
  for(const a of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_3D,a,gl.LINEAR);
  for(const a of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])
    gl.texParameteri(gl.TEXTURE_3D,a,gl.CLAMP_TO_EDGE);
  return occlusion=>{
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_3D,tex);
    gl.texSubImage3D(gl.TEXTURE_3D,0,0,0,0,256,176,19,gl.RED,gl.UNSIGNED_BYTE,occlusion);
  };
}
// 粒子编号就是顶点编号。
function particleBuffers(gl,relief){
  const light=shadowVolume(gl);
  const heights=texture(gl,0,X,Z,null,gl.RG32F,gl.RG,gl.FLOAT,false,false,false);
  const points=dynamicBuffer(gl,N*32,[[0,4,gl.FLOAT,32,0],[1,4,gl.FLOAT,32,16]]);
  function update(){
    light(relief.occlusion);
    heights.update(relief.pairs);
    points.upload(relief.particles,relief.count*8);
  }
  return {vao:points.vao,update};
}
class Relief {
  constructor(){
    this.occlusion=new Uint8Array(256*176*19);
    this.raw=new Uint8Array(cells); this.old=new Float32Array(cells);
    this.now=new Float32Array(cells); this.temp=new Float32Array(cells);
    this.pairs=new Float32Array(cells*2);
    this.particles=new Float32Array(N*8);this.count=0;
    this.t=-1; this.record=null;
  }
  update(snap){
    const {pos,height,round,record,before,cells:occupied}=snap;
    const {old,now,temp,pairs,raw,particles:d}=this;
    if(this.record===record&&this.t===round)return false;
    if(this.record===record&&this.t+1===round) {
      old.set(now);
    } else if(round===0) {
      old.fill(0);
    } else {
      if(!this.previous)this.previous=new Int32Array(N);
      const prev=this.previous;
      for(let i=0;i<pos.length;i++)prev[i]=pos[i]-record.shift[before.move[i]];
      if(!this.oldGrid)this.oldGrid=new Uint8Array(Matter.LENGTH);
      const map=this.oldGrid;
      for(let i=0;i<prev.length;i++)map[prev[i]]=1;
      for(let z=0;z<Z;z++)for(let x=0;x<X;x++){
        let p=cell(x,0,z),h=0;
        while(map[p]){p+=B;h++}
        raw[x+z*X]=h;
      }
      for(let i=0;i<prev.length;i++)map[prev[i]]=0;
      smoothHeights(raw,old,temp);
    }
    smoothHeights(height,now,temp);
    for(let i=0;i<cells;i++){pairs[i*2]=old[i];pairs[i*2+1]=now[i]}
    // 每个占据格只写一次，中心位置、迁移码、位移和六面相邻数。
    const moves=before?.move;
    for(let i=0;i<pos.length;i++){
      const p=pos[i], code=moves?moves[i]:0, k=8*i;
      d[k]=p%S-.5-X*.5;
      d[k+1]=(p/B|0)-.5;
      d[k+2]=((p%B)/S|0)-.5-Z*.5;
      d[k+3]=code;
      const delta=code?record.vectors[code]:null;
      d[k+4]=delta?delta[0]:0;d[k+5]=delta?delta[1]:0;d[k+6]=delta?delta[2]:0;
      d[k+7]=(occupied[p+1]&1)+(occupied[p-1]&1)+(occupied[p+S]&1)+
        (occupied[p-S]&1)+(occupied[p+B]&1)+(occupied[p-B]&1);
    }
    this.count=pos.length;this.peak=snap.peak;this.t=round;this.record=record;
    this.shadow(height);
    return true;
  }
  shadow(height){
    const {particles,occlusion,count}=this, stride=256*176;
    occlusion.fill(0);
    for(let i=0;i<count*8;i+=8){
      const y=particles[i+1];
      const col=Math.floor(particles[i]+X*.5)+X*Math.floor(particles[i+2]+Z*.5);
      if(y<height[col])continue;
      const x=(particles[i]+112+y*2)*.5-.5;
      const z=(particles[i+2]+94+y*1.04)*.5-.5;
      const j=(x|0)+(z|0)*256+stride*(y/8|0);
      const a=x-(x|0),b=z-(z|0);
      occlusion[j]=Math.min(255,occlusion[j]+Math.round(14*(1.-a)*(1.-b)));
      occlusion[j+1]=Math.min(255,occlusion[j+1]+Math.round(14*a*(1.-b)));
      occlusion[j+256]=Math.min(255,occlusion[j+256]+Math.round(14*(1.-a)*b));
      occlusion[j+257]=Math.min(255,occlusion[j+257]+Math.round(14*a*b));
    }
    for(let j=occlusion.length-stride-1;j>=0;j--)occlusion[j]=Math.min(255,occlusion[j]+occlusion[j+stride]);
  }
}

export {camera,clamp,program,lens,quad,particleBuffers,particleShadows,Relief};
