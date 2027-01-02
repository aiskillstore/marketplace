// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import * as Optics from './optics.js';
import {X, Z} from './sand.js';
const {program,quad,lens}=Optics;
const ground=`
  ${Optics.particleShadows}
  in vec2 uv;
  out vec4 pixel;
  uniform highp sampler2D surface;
  uniform float fraction;
  uniform float scalePx;
  float layer(vec2 p){
    vec2 q=p+vec2(${X*.5},${Z*.5});
    if(any(lessThan(q,vec2(0.)))||any(greaterThanEqual(q,vec2(${X},${Z}))))return 0.;
    vec2 h=texelFetch(surface,ivec2(q),0).rg;
    return mix(h.r,h.g,fraction);
  }
  float lineGrid(vec2 p,float period,float weight) {
    vec2 nd=abs(fract(p/period+.5)-.5)*period;
    vec2 m=smoothstep(vec2(.0),fwidth(p)*weight,nd);
    return 1.-min(m.x,m.y);
  }
  void main() {
    vec2 st=2.*uv-1.;
    vec3 o=eye+right*st.x/proj.x+up*(st.y-proj.w)/proj.y;
    vec2 p=(o-front*(o.y/front.y)).xz;
    vec2 q=p+vec2(${X*.5},${Z*.5});
    vec2 edge=abs(p)-vec2(${X*.5},${Z*.5});
    float r=max(edge.x,edge.y);
    float outside=smoothstep(-.6*fwidth(r),.6*fwidth(r),r);
    vec3 field=vec3(.934,.958,.945);
    vec3 base=vec3(247.,247.,241.)/255.;
    float fade=1.-smoothstep(.84,1.09,abs(st.y));
    vec3 col=mix(base,field,fade*(1.-outside)*.71);
    float lines=(lineGrid(q,8.,.89)*.138+lineGrid(q,32.,1.24)*.105);
    lines+=lineGrid(q,1.,.78)*.18*smoothstep(3.,12.,scalePx);
    float outline=1.-smoothstep(0.,fwidth(r)*1.15,abs(r));
    float dotted=step(.51,fract((q.x+q.y)/4.));
    col=mix(col,vec3(.12,.357,.364),
      (lines*(1.-outside)+outline*(.27+.18*dotted))*fade);
    // 地板接触阴影，网格与真实占据格保留原位。
    float shadow=.0;
    for(int i=0;i<10;i++) {
      float t=float(i)*.94;
      vec2 k=p-vec2(.81,.36)*t;
      float h=layer(k);
      shadow=max(shadow,smoothstep(-.09,4.6+t*.6,h-t*.57)*(1.-.083*t));
    }
    col=mix(col,vec3(.114,.364,.388),shadow*.39*(1.-outside));
    col*=1.-(1.-transmission(vec3(p.x,0.,p.y)))*.154*(1.-outside)*fade;
    pixel=vec4(col,1.);
  }`;

const voxelVertex=`
  layout(location=0) in vec4 a;
  layout(location=1) in vec4 b;
  uniform float scalePx;
  uniform float fraction;
  ${Optics.particleShadows}
  uniform highp sampler2D surface;
  float hAt(ivec2 i){
    if(i.x<0||i.y<0||i.x>=${X}||i.y>=${Z})return 0.;
    return texelFetch(surface,i,0).g;
  }
  uniform float selected;
  uniform float referenceH;
  flat out vec4 coloration;
  flat out vec3 info;
  void main() {
    vec3 p=a.xyz-b.xyz*(1.-fraction);
    float size=ceil(1.775*scalePx+1.);
    gl_Position=screenPoint(p);
    gl_PointSize=size;
    float ao=min(1.,b.w/6.);
    float h=sqrt(clamp(p.y/referenceH,0.,1.));
    ivec2 at=ivec2(a.xz+vec2(${X/2}.,${Z/2}.));
    vec3 n=normalize(vec3(hAt(at-ivec2(3,0))-hAt(at+ivec2(3,0)),6.,
                        hAt(at-ivec2(0,3))-hAt(at+ivec2(0,3))));
    float lit=clamp(dot(n,vec3(-.847,.412,-.335)),0.,1.);
    float air=smoothstep(0.,4.,p.y-hAt(at));
    float vis=transmission(p);
    float sh=clamp((.12+lit)*vis,0.,1.);
    vec3 base=vec3(.018,.265,.289);
    vec3 c=mix(base,vec3(.13,.54,.48),h*.84+.09);
    c=mix(c,vec3(.65,.897,.736),sh*sh*h);
    c*=mix(.68,1.,smoothstep(.0,.25,lit));
    c=mix(c,mix(vec3(.035,.292,.349),vec3(.419,.821,.723),vis),air);
    if(a.w==1.)c=mix(vec3(.76,.412,.059),vec3(1.,.78,.323),vis);
    if(a.w>1.)c=mix(vec3(.826,.231,.084),vec3(1.,.409,.18),vis);
    if(float(gl_VertexID)==selected)c=vec3(1.,.16,.042);
    coloration=vec4(c,ao);
    info=vec3(size/scalePx,gl_Position.z,scalePx);
  }`;
const voxelFragment=`
  flat in vec4 coloration;
  flat in vec3 info;
  out vec4 pixel;
  void main(){
    vec2 pt=gl_PointCoord-.5;
    vec3 p=(right*pt.x-up*pt.y)*info.x;
    vec3 inv=sign(front)/max(abs(front),vec3(.00001));
    inv=mix(vec3(100000.),inv,greaterThan(abs(front),vec3(.00001)));
    float extent=.498-.035*smoothstep(2.,11.,info.z);
    vec3 a=(-extent-p)*inv;
    vec3 b=(extent-p)*inv;
    vec3 entry=min(a,b), exitAt=max(a,b);
    float t=max(max(entry.x,entry.z),entry.y);
    if(t>min(min(exitAt.x,exitAt.y),exitAt.z))discard;
    vec3 pos=abs(p+front*t);
    vec3 axis=step(vec3(t-.0001),entry);
    float brightness=dot(axis,vec3(.777,1.18,.944));
    float light=clamp(brightness,.73,1.18);
    vec3 edge=pos*(vec3(1.)-axis);
    float bevel=smoothstep(.351,.48,max(max(edge.x,edge.y),edge.z))*smoothstep(6.,14.,info.z);
    vec3 col=coloration.rgb*(light*(1.06-.279*coloration.a));
    col=mix(col,vec3(.976,1.,.92),axis.y*.11+bevel*.22);
    pixel=vec4(col,1.);
    gl_FragDepth=.5+.5*(info.y+t/440.);
  }`;
export class Grid {
  constructor(canvas,gl,relief){
    this.gl=gl;this.canvas=canvas;this.relief=relief;
    this.floor=program(gl,quad,lens+ground);
    this.xyz=program(gl,lens+voxelVertex,lens+voxelFragment);
    this.points=Optics.particleBuffers(gl,relief);
    this.empty=gl.createVertexArray();
  }
  update(){this.points.update()}
  render(view,fraction,selected){
    const {gl,canvas}=this;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.disable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);
    const vars={...view.uniforms,surface:0,densityMap:3,fraction,scalePx:canvas.height/view.span,selected,referenceH:Math.max(17,this.relief.peak)};
    gl.bindVertexArray(this.empty);this.floor(vars);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.enable(gl.DEPTH_TEST);gl.bindVertexArray(this.points.vao);
    this.xyz(vars);gl.drawArrays(gl.POINTS,0,this.relief.count);
  }
}
