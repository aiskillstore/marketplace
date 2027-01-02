// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import * as Optics from './optics.js';
import {X, Z} from './sand.js';
const {program,lens}=Optics;
const vertex=`
  layout(location=0) in vec4 cell;
  layout(location=1) in vec4 motion;
  uniform float scalePx,fraction;
  flat out vec3 center;

  void main(){
    center=cell.xyz-motion.xyz*(1.-fraction);
    gl_Position=screenPoint(center);
    gl_PointSize=ceil(1.74*scalePx+1.);

  }`;
const volume=`
  flat in vec3 center;
  uniform vec2 sizePx;
  out vec4 pixel;
  // 与原始网格共用视线。相邻水格在格面相接，完全不穿过水的射线不会留下颜色。
  vec2 intersect(out vec3 hit,out vec3 face){
    vec2 st=gl_FragCoord.xy*2./sizePx-1.;
    vec3 delta=center-eye;
    vec3 offset=right*(st.x/proj.x-dot(delta,right))+up*((st.y-proj.w)/proj.y-dot(delta,up));
    vec3 inv=mix(vec3(1.e6),sign(front)/max(abs(front),vec3(1.e-6)),greaterThan(abs(front),vec3(1.e-6)));
    vec3 a=(-.5-offset)*inv,b=(.5-offset)*inv;
    vec3 enter=min(a,b),leave=max(a,b);
    float lo=max(enter.x,max(enter.y,enter.z));
    float hi=min(leave.x,min(leave.y,leave.z));
    if(lo>=hi)discard;
    face=-sign(front)*step(vec3(lo-1.e-5),enter);
    hit=center+offset+lo*front;
    return vec2(lo,hi);
  }`;
const tint=`
  void main(){
    vec3 hit,face;
    vec2 interval=intersect(hit,face);
    vec3 density=vec3(.201,.071,.059);
    pixel=vec4(1.-exp(-density*(interval.y-interval.x)),1.);
  }`;
const finish=`
  ${Optics.particleShadows}
  uniform highp sampler2D surface;
  uniform highp sampler2D passing;
  uniform float fraction;
  float pointAt(ivec2 i){
    if(i.x<0||i.y<0||i.x>=${X}||i.y>=${Z})return 0.;
    vec2 h=texelFetch(surface,i,0).rg;
    return mix(h.r,h.g,fraction);
  }
  float sampleH(vec2 p){
    ivec2 i=ivec2(floor(p));
    vec2 w=fract(p);
    float a=mix(pointAt(i),pointAt(i+ivec2(1,0)),w.x);
    float b=mix(pointAt(i+ivec2(0,1)),pointAt(i+ivec2(1,1)),w.x);
    return mix(a,b,w.y);
  }
  void main(){
    vec3 pos,face;
    intersect(pos,face);
    gl_FragDepth=dot(pos-eye,front)/880.;
    vec3 through=texelFetch(passing,ivec2(gl_FragCoord.xy),0).rgb;
    vec2 at=pos.xz+vec2(${X/2}.,${Z/2}.)-.5;
    float h=sampleH(at);
    float air=smoothstep(.45,2.1,center.y-h);
    float x0=sampleH(at-vec2(1.,0.)),x1=sampleH(at+vec2(1.,0.));
    float z0=sampleH(at-vec2(0.,1.)),z1=sampleH(at+vec2(0.,1.));
    float dx=x0-x1,dz=z0-z1;
    vec3 slope=normalize(vec3(dx,1.84,dz));
    // 由真实堆高梯度估算反光方向。法线只影响明暗，不能形成额外表面。
    vec3 normal=normalize(mix(slope,face,mix(.013,.43,air)));
    if(face.y<.5)normal=normalize(mix(normal,face,.105));
    // 直接观察光在真实水面的反射。光源只影响颜色，空位不产生倒影。
    vec3 key=normalize(vec3(-74.,102.,-163.)-pos);
    float sunlit=transmission(pos);
    float incidence=clamp(dot(key,normal),0.,1.);
    float rim=pow(1.-clamp(dot(-front,normal),0.,1.),3.);
    vec3 color=mix(vec3(.016,.253,.383),vec3(.977,.995,.879),through);
    color+=vec3(.0,.057,.047)*(1.-through.r);
    color*=mix(vec3(.5,.64,.82),vec3(1.085,1.106,1.078),(.34+.66*incidence)*sunlit);
    color*=mix(.917,1.,max(face.y,air*.70));
    vec3 halfVector=normalize(key-front);
    float lobe=clamp(dot(normal,halfVector),0.,1.);
    float curvature=4.*h-x0-x1-z0-z1;
    float crest=clamp(max(curvature,0.)*2.55,0.,1.);
    float gloss=pow(lobe,37.);
    float shine=pow(lobe,390.);
    float facets=clamp(crest+air+2.*length(slope.xz),0.,1.);
    float blend=rim*.44+sunlit*(gloss*.125+shine*mix(.39,1.7,facets));
    color=mix(color,vec3(1.,1.,.95),min(.985,blend));
    // 凸起处和浅水边界更容易看出表面转折。只使用同一轮的真实水深与曲率。
    color+=sunlit*vec3(.93,1.,.93)*crest*(.103+.78*gloss);
    pixel=vec4(color,1.);
  }`;
export class Liquid {
  constructor(gl){
    this.gl=gl;
    this.absorb=program(gl,lens+vertex,lens+volume+tint);
    this.surface=program(gl,lens+vertex,lens+volume+finish);
    this.transmittance=gl.createTexture();
    this.buffer=gl.createFramebuffer();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,this.transmittance);
    for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D,f,gl.NEAREST);
  }
  draw(canvas,vars,count){
    const {gl}=this;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,this.transmittance);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.buffer);
    if(this.w!==canvas.width||this.h!==canvas.height){
      this.w=canvas.width;this.h=canvas.height;
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,this.w,this.h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.transmittance,0);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('无法计算水层厚度');
    }
    gl.disable(gl.DEPTH_TEST);
    gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ZERO,gl.ONE_MINUS_SRC_COLOR);
    vars.sizePx=[canvas.width,canvas.height];
    this.absorb(vars);gl.drawArrays(gl.POINTS,0,count);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.enable(gl.DEPTH_TEST);
    this.surface({...vars,passing:1});
    gl.drawArrays(gl.POINTS,0,count);
  }
}
