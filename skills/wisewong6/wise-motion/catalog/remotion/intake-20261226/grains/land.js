// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import * as Optics from './optics.js';
import {Liquid} from './liquid.js';
import {X, Z} from './sand.js';
const {program,lens,particleBuffers}=Optics;
const radius=.5;
const lighting=`
  const float radius=${radius};
  const vec3 key=vec3(-.811107,.405554,-.421776);
`;
const vertex=`
  layout(location=0) in vec4 cell;
  layout(location=1) in vec4 motion;
  uniform highp sampler2D surface;
  uniform float fraction,scalePx;
  ${Optics.particleShadows}
  flat out vec3 pigment;
  flat out vec3 bounds;
  float heightAt(ivec2 i){
    if(i.x<0||i.y<0||i.x>=${X}||i.y>=${Z})return 0.;
    vec2 h=texelFetch(surface,i,0).rg;
    return mix(h.r,h.g,fraction);
  }
  void main(){
    vec3 p=cell.xyz-motion.xyz*(1.-fraction);
    gl_Position=screenPoint(p);
    float diameter=scalePx*(2.*radius);
    gl_PointSize=ceil(diameter+1.);
    // 所有明暗都限定在这粒沙的轮廓内。空格没有几何体。
    ivec2 at=ivec2(p.xz+vec2(${X/2}.,${Z/2}.));
    float h=heightAt(at);
    float l=heightAt(at-ivec2(2,0)),r=heightAt(at+ivec2(2,0));
    float b=heightAt(at-ivec2(0,2)),f=heightAt(at+ivec2(0,2));
    vec3 normal=normalize(vec3(l-r,4.,b-f));
    float airborne=smoothstep(.3,3.2,p.y-h);
    float diffuse=mix(dot(normal,key),.52,airborne);
    float direct=transmission(p);
    float shadow=0.;
    // 沿光源方向采样真实堆高，确定哪些颗粒处于背光面。
    for(int j=1;j<=8;j++){
      float t=float(j*j+1);
      float block=heightAt(at+ivec2(round(key.xz*t)));
      shadow=max(shadow,(block-max(p.y,h)-t*key.y)/(.58+.088*t));
    }
    float lit=direct*(1.-smoothstep(0.,1.,shadow))*smoothstep(-.17,.23,diffuse);
    vec3 umber=vec3(.841,.444,.234),gold=vec3(1.06,.742,.322),cream=vec3(1.12,.966,.742);
    vec3 base=mix(umber,gold,smoothstep(-.10,.52,diffuse));
    base=mix(base,cream,smoothstep(.46,.94,diffuse));
    float facing=.5+.5*dot(normal,vec3(.67,.63,.39));
    vec3 shade=mix(vec3(.359,.274,.320),vec3(.795,.486,.342),.22+.40*direct+.30*facing);
    shade+=vec3(.109,.098,.061)*airborne;
    float valley=max(0.,.25*(l+r+b+f)-h)*(1.-airborne);
    float contact=motion.w/6.;
    pigment=mix(shade,base,lit)*(1.045-.224*contact-.18*min(valley,1.));
    bounds=vec3(gl_PointSize/diameter,gl_Position.z,lit);
  }
`;
const fragment=`
  flat in vec3 pigment;
  flat in vec3 bounds;
  out vec4 pixel;
  void main(){
    vec2 uv=(gl_PointCoord-.5)*vec2(2.,-2.)*bounds.x;
    float rr=dot(uv,uv);
    if(rr>1.)discard;
    float z=sqrt(1.-rr);
    vec3 n=right*uv.x+up*uv.y-front*z;
    float diffuse=max(dot(key,n),0.);
    float ambient=.839+.094*n.y+.141*z;
    vec3 color=pigment*(ambient+.27*diffuse*(.35+.65*bounds.z));
    pixel=vec4(color,1.);
    gl_FragDepth=.5+.5*(bounds.y-radius*z/440.);
  }
`;
export class Land {
  constructor(canvas,gl,relief){
    this.gl=gl;this.canvas=canvas;this.relief=relief;
    this.grain=program(gl,lens+lighting+vertex,lens+lighting+fragment);
    this.points=particleBuffers(gl,relief);
  }
  update(){this.points.update()}
  render(view,fraction,water=false){
    const {canvas,gl}=this;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clearColor(247/255,247/255,241/255,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.points.vao);
    const vars={...view.uniforms,surface:0,densityMap:3,fraction,scalePx:canvas.height/view.span};
    if(water){
      this.liquid??=new Liquid(gl);
      this.liquid.draw(canvas,vars,this.relief.count);
      return;
    }
    this.grain(vars);
    gl.drawArrays(gl.POINTS,0,this.relief.count);
  }
}
