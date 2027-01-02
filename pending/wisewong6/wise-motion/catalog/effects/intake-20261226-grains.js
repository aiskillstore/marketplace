/* 积沙与行水 selected drawings (2026-12-26 intake). Apache-2.0; see catalog/assets/intake-20261226/grains. */
(()=>{var Ft=Object.defineProperty;var dt=(t,e)=>{for(var i in e)Ft(t,i,{get:e[i],enumerable:!0})};var mt=Object.freeze([{id:"sand-fall-relief",variant:"original",water:!1,grid:!1,rate:13,end:177,durationMs:13616,previewMs:9923},{id:"sand-fall-grid",variant:"grid",water:!1,grid:!0,rate:13,end:177,durationMs:13616,previewMs:7308},{id:"water-level-spread",variant:"original",water:!0,grid:!1,rate:52,end:324,durationMs:6231,previewMs:3404},{id:"water-level-grid",variant:"grid",water:!0,grid:!0,rate:52,end:324,durationMs:6231,previewMs:2712}]);function pt(t,{width:e,height:i,background:r,durationMs:o},n,s){let c=t.ownerDocument.createElement("canvas");c.width=e,c.height=i,c.style.cssText="display:block;width:100%;height:100%;object-fit:contain;background:"+r;let f=c.getContext("2d",{alpha:!1});if(!f)throw new Error("\u9700\u8981 Canvas 2D \u652F\u6301");let m=s?.();t.appendChild(c);let h=!1,a,u,l;function d(p){if(h)return;let v=Math.max(0,Math.min(o,Number(p)||0));if(!a){u=v;return}if(v!==l){f.save();try{f.beginPath(),a(v/1e3),l=v}finally{f.restore()}}}return d.ready=Promise.resolve(m?.ready).then(()=>{h||(a=n(f,m),u!==void 0&&d(u))}).catch(p=>{if(!h)throw d.destroy(),p}),d.destroy=(p=!1)=>{h||(h=!0,m?.release(),a?.dispose?.(),a=null,p||(c.remove(),c.width=c.height=0))},d}var z={};dt(z,{B:()=>It,LENGTH:()=>W,N:()=>St,Record:()=>D,S:()=>Dt,Snapshot:()=>I,World:()=>k,X:()=>T,Y:()=>Z,Z:()=>g,border:()=>Q,cell:()=>G,coord:()=>Bt,initial:()=>O});var T=176,Z=144,g=160,St=112e3,Dt=178,It=28836,W=4210056,G=(t,e,i)=>(e+1)*28836+(i+1)*178+t+1,Bt=t=>[t%178-1,Math.floor(t/28836)-1,Math.floor(t%28836/178)-1],Nt=(t,e,i)=>t>=0&&t<176&&e>=0&&e<144&&i>=0&&i<160,K=[1,1,0,-1,-1,-1,0,1],J=[0,1,1,1,0,-1,-1,-1],xt=Int32Array.from(K,(t,e)=>t+178*J[e]),L=Int32Array.from([0,-28836,...Array.from(xt,t=>t-28836)]),Xt=t=>t*3&7;function Q(){let t=new Uint8Array(4210056);t.fill(2,0,28836),t.fill(2,4181220);for(let e=1;e<=144;e++){let i=e*28836;t.fill(2,i,i+178),t.fill(2,i+28836-178,i+28836);for(let r=1;r<=160;++r)t[i+r*178]=t[i+r*178+178-1]=2}return t}function O(t){let e=t>>>0||1;function i(){return e^=e<<13,e^=e>>>17,e^=e<<5,(e>>>0)/4294967296}let r=(t^2079987781)>>>0;function o(){return r^=r<<13,r^=r>>>17,r^=r<<5,(r>>>0)/4294967296}let n=Array.from({length:9},()=>({x:25+i()*126,z:23+i()*114,breadth:4.3+i()*8.8,angle:i()*Math.PI,ratio:1+i()*1.5})),s=n.reduce((m,h,a)=>h.end=m+(a===0?3:a<3?1.65:.8),0),c=new Uint8Array(4210056),f=new Int32Array(112e3);for(let m=0;m<112e3;){let h=i()*s,a=0;for(;n[a].end<h;)++a;let u=n[a],l=i()*Math.PI*2,d=Math.sqrt(-2*Math.log(1-i()))*u.breadth,p=d*Math.cos(l)*u.ratio,v=d*Math.sin(l),x=Math.cos(u.angle),E=Math.sin(u.angle),w=Math.floor(u.x+x*p-E*v),A=Math.floor(u.z+E*p+x*v),M=28+Math.floor((.53*i()+.47*o())*116);if(!Nt(w,M,A))continue;let Y=G(w,M,A);c[Y]||(f[m++]=Y,c[Y]=1)}return f}function Lt(t,e,i){let r=e+xt[i];return t[r]||t[r-28836]?!1:!(i&1)||!t[e+K[i]]||!t[e+J[i]*178]}function kt(t,e,i){let r=t[e-28836];if(!r)return 1;if(r===2)return 0;for(let o=0;o<8;++o){let n=o+i&7;if(Lt(t,e,n))return 2+n}return 0}var vt=(t,e)=>t===1?1:2+(t-2-e&7),k=class{constructor(e){this.positions=e.slice(),this.mask=Q(),this.win=new Uint8Array(4210056),this.t=0;for(let i of e){if(this.mask[i]!==0)throw Error("\u521D\u6001\u8D8A\u754C\u6216\u91CD\u53E0");this.mask[i]=1}}step(){let e=this.mask,i=this.win,r=this.positions,o=Xt(this.t),n=new Uint8Array(r.length),s=0,c=0,f=0,m=-1,h=-1;for(let a=0;a<r.length;a++){let u=r[a],l=kt(e,u,o);if(!l)continue;n[a]=l;let d=u+L[l],p=i[d];(!p||vt(l,o)<vt(p,o))&&(i[d]=l)}for(let a=0;a<r.length;a++){let u=n[a];if(!u)continue;let l=r[a],d=l+L[u];i[d]!==u?(n[a]=0,++f,m<0&&(m=l)):(e[l]=0,e[d]=1,r[a]=d,u===1?++s:(++c,h<0&&(h=l)))}for(let a=0;a<r.length;a++)n[a]&&(i[r[a]]=0);return this.t++,{move:n,falling:s,sliding:c,waiting:f,sample:m,example:h}}},D=class{constructor(e){this.seed=e,this.shift=L,this.vectors=[[0,0,0],[0,-1,0],...K.map((i,r)=>[i,-1,J[r]])],this.start=O(e),this.world=new k(this.start),this.frames=[],this.stamps=[this.start],this.end=null,this.high=0,this.highAt=0,this.impact=null}advance(){if(this.end!==null)return!1;let e=this.world.step();if(!e.falling&&!e.sliding)return this.end=this.frames.length,this.world=null,!1;this.frames.push(e);let i=this.frames.length,r=this.world.mask,o=this.high;for(let n=0;n<160;n++)for(let s=0;s<176;s++){let c=G(s,0,n);if(r[c+this.high*28836]!==1||r[c]!==1)continue;let f=1;for(;r[c+f*28836]===1;)f++;f>this.high&&(this.high=f)}if(this.high>o&&(this.highAt=i,this.impact===null&&(this.impact=i)),i%16||this.stamps.push(this.world.positions.slice()),i>=576)throw Error("\u8F6E\u6570\u8D85\u8FC7\u8BB0\u5F55\u4E0A\u9650");return!0}finish(){for(;this.advance(););return this}frame(e){return this.frames[e]??null}positions(e,i=new Int32Array(112e3)){if(!Number.isInteger(e)||e<0||e>this.frames.length)throw Error("\u8F6E\u6B21\u8D85\u754C");i.set(this.stamps[e>>4]);for(let r=e&-16;r<e;r++){let o=this.frames[r].move;for(let n=0;n<112e3;n++)i[n]+=L[o[n]]}return i}},I=class{constructor(){this.cells=Q(),this.pos=new Int32Array(112e3),this.height=new Uint8Array(28160),this.round=-1,this.record=null,this.buffer=new Uint8Array(112e3)}set(e,i){if(this.round===i&&this.record===e)return!1;let{pos:r,cells:o,height:n}=this;if(this.record)for(let a=0;a<112e3;a++)o[r[a]]=0;let s=this.record===e&&this.round+1===i;if(this.before=e.frame(i-1,this.buffer),s){let a=this.before.move,u=e.shift;for(let l=0;l<112e3;l++)r[l]+=u[a[l]]}else e.positions(i,r);for(let a=0;a<112e3;a++)o[r[a]]=1;let c=0,f=0,m=144,h=0;for(let a=0;a<160;a++)for(let u=0;u<176;u++){let l=0,d=G(u,0,a);for(;o[d+l*28836]===1;)l++;n[u+a*176]=l,c+=l,l>f&&(f=l),l<m&&(m=l),l&&h++}return this.solid=c,this.peak=f,this.round=i,this.record=e,this.minimum=m,this.wet=h,!0}};var P={};dt(P,{Relief:()=>N,camera:()=>et,clamp:()=>X,lens:()=>jt,particleBuffers:()=>it,particleShadows:()=>_,program:()=>Ht,quad:()=>Vt});var{X:y,Z:R,Y:pe,S:C,B,N:tt,cell:Gt}=z,X=(t,e,i)=>Math.max(e,Math.min(i,t)),Ot=(t,e,i=1)=>[t[0]+e[0]*i,t[1]+e[1]*i,t[2]+e[2]*i];function Ct(t,e){let i=Math.sin(t),r=Math.cos(t),o=Math.sin(e),n=Math.cos(e);return{right:[r,0,-i],up:[-i*o,n,-r*o],front:[-i*n,-o,-r*n]}}function et(t,e,i,r,o,n,s=!1,c=0){let f=Ct(e,i),m=Ot(t,f.front,-r),{right:h,up:a,front:u}=f,l=o*.5,d=s?1/l:r/l,p={eye:m,right:h,up:a,front:u,proj:[d/n,d,+s,c]};return{...p,aspect:n,uniforms:p,look:t,yaw:e,pitch:i,dist:r,span:o}}function Ht(t,e,i){let r=t.createProgram();function o(s,c){let f=t.createShader(s);if(t.shaderSource(f,`#version 300 es
precision highp float;
precision highp int;
`+c),t.compileShader(f),!t.getShaderParameter(f,t.COMPILE_STATUS))throw Error("\u7740\u8272\u7A0B\u5E8F\u7F16\u8BD1\u5931\u8D25 "+t.getShaderInfoLog(f));t.attachShader(r,f),t.deleteShader(f)}if(o(t.VERTEX_SHADER,e),o(t.FRAGMENT_SHADER,i),t.linkProgram(r),!t.getProgramParameter(r,t.LINK_STATUS))throw Error("\u7ED8\u5236\u7A0B\u5E8F\u94FE\u63A5\u5931\u8D25 "+t.getProgramInfoLog(r));let n={};for(let s=0;s<t.getProgramParameter(r,t.ACTIVE_UNIFORMS);s++){let{name:c,type:f}=t.getActiveUniform(r,s);n[c]={type:f,where:t.getUniformLocation(r,c)}}return(s={})=>{t.useProgram(r);for(let c in s){let f=s[c],m=n[c];if(!m)continue;let{type:h,where:a}=m;h===t.FLOAT?t.uniform1f(a,f):h===t.FLOAT_VEC2?t.uniform2fv(a,f):h===t.FLOAT_VEC3?t.uniform3fv(a,f):h===t.FLOAT_VEC4?t.uniform4fv(a,f):t.uniform1i(a,f)}}}function qt(t,e,i,r,o,n=t.RGBA8,s=t.RGBA,c=t.UNSIGNED_BYTE,f=!1,m=!1,h=!0){let a=t.createTexture(),u=()=>{t.activeTexture(t.TEXTURE0+e),t.bindTexture(t.TEXTURE_2D,a)};u();let l=f?t.REPEAT:t.CLAMP_TO_EDGE;t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,l),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,l);let d=h?t.LINEAR:t.NEAREST;t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,d),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,m?t.LINEAR_MIPMAP_LINEAR:d),t.texImage2D(t.TEXTURE_2D,0,n,i,r,0,s,c,o),m&&t.generateMipmap(t.TEXTURE_2D);function p(v){u(),t.texSubImage2D(t.TEXTURE_2D,0,0,0,i,r,s,c,v)}return{tex:a,bind:u,unit:e,update:p}}function $t(t,e,i){let r=t.createVertexArray(),o=t.createBuffer();t.bindVertexArray(r),t.bindBuffer(t.ARRAY_BUFFER,o),t.bufferData(t.ARRAY_BUFFER,e,t.DYNAMIC_DRAW);for(let[n,s,c,f,m,h=0,a=!1]of i)t.enableVertexAttribArray(n),t.vertexAttribPointer(n,s,c,a,f,m),h&&t.vertexAttribDivisor(n,h);return t.bindVertexArray(null),{vao:r,upload:(n,s=n.length)=>{s&&(t.bindBuffer(t.ARRAY_BUFFER,o),t.bufferSubData(t.ARRAY_BUFFER,0,n,0,s))}}}var jt=`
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
`,Vt=`
  out vec2 uv;
  void main(){
    vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
    uv=p;
    gl_Position=vec4(p*2.-1.,.999999,1.);
  }`,F=y*R;function wt(t,e,i){let r=t;for(let o=0;o<3;o++){for(let n=0;n<R;n++)for(let s=0,c=n*y;s<y;s++,c++)i[c]=((s>1?r[c-2]:0)+4*(s?r[c-1]:0)+6*r[c]+4*(s<y-1?r[c+1]:0)+(s<y-2?r[c+2]:0))/16;for(let n=0;n<R;n++)for(let s=0,c=n*y;s<y;s++,c++)e[c]=((n>1?i[c-y-y]:0)+4*(n?i[c-y]:0)+6*i[c]+4*(n<R-1?i[c+y]:0)+(n<R-2?i[c+y+y]:0))/16;r=e}}var _=`
  uniform highp sampler3D densityMap;
  float transmission(vec3 p) {
    vec2 floorPoint=p.xz+p.y*vec2(2.,1.04);
    vec2 st=(floorPoint+vec2(112.,94.))/vec2(512.,352.);
    float density=textureLod(densityMap,vec3(st,(p.y/8.+.5)/19.),0.).r;
    return exp(-2.94*density);
  }
`;function Yt(t){let e=t.createTexture();t.activeTexture(t.TEXTURE3),t.bindTexture(t.TEXTURE_3D,e),t.texImage3D(t.TEXTURE_3D,0,t.R8,256,176,19,0,t.RED,t.UNSIGNED_BYTE,null);for(let i of[t.TEXTURE_MIN_FILTER,t.TEXTURE_MAG_FILTER])t.texParameteri(t.TEXTURE_3D,i,t.LINEAR);for(let i of[t.TEXTURE_WRAP_S,t.TEXTURE_WRAP_T,t.TEXTURE_WRAP_R])t.texParameteri(t.TEXTURE_3D,i,t.CLAMP_TO_EDGE);return i=>{t.activeTexture(t.TEXTURE3),t.bindTexture(t.TEXTURE_3D,e),t.texSubImage3D(t.TEXTURE_3D,0,0,0,0,256,176,19,t.RED,t.UNSIGNED_BYTE,i)}}function it(t,e){let i=Yt(t),r=qt(t,0,y,R,null,t.RG32F,t.RG,t.FLOAT,!1,!1,!1),o=$t(t,tt*32,[[0,4,t.FLOAT,32,0],[1,4,t.FLOAT,32,16]]);function n(){i(e.occlusion),r.update(e.pairs),o.upload(e.particles,e.count*8)}return{vao:o.vao,update:n}}var N=class{constructor(){this.occlusion=new Uint8Array(256*176*19),this.raw=new Uint8Array(F),this.old=new Float32Array(F),this.now=new Float32Array(F),this.temp=new Float32Array(F),this.pairs=new Float32Array(F*2),this.particles=new Float32Array(tt*8),this.count=0,this.t=-1,this.record=null}update(e){let{pos:i,height:r,round:o,record:n,before:s,cells:c}=e,{old:f,now:m,temp:h,pairs:a,raw:u,particles:l}=this;if(this.record===n&&this.t===o)return!1;if(this.record===n&&this.t+1===o)f.set(m);else if(o===0)f.fill(0);else{this.previous||(this.previous=new Int32Array(tt));let p=this.previous;for(let x=0;x<i.length;x++)p[x]=i[x]-n.shift[s.move[x]];this.oldGrid||(this.oldGrid=new Uint8Array(4210056));let v=this.oldGrid;for(let x=0;x<p.length;x++)v[p[x]]=1;for(let x=0;x<R;x++)for(let E=0;E<y;E++){let w=Gt(E,0,x),A=0;for(;v[w];)w+=B,A++;u[E+x*y]=A}for(let x=0;x<p.length;x++)v[p[x]]=0;wt(u,f,h)}wt(r,m,h);for(let p=0;p<F;p++)a[p*2]=f[p],a[p*2+1]=m[p];let d=s?.move;for(let p=0;p<i.length;p++){let v=i[p],x=d?d[p]:0,E=8*p;l[E]=v%C-.5-y*.5,l[E+1]=(v/B|0)-.5,l[E+2]=(v%B/C|0)-.5-R*.5,l[E+3]=x;let w=x?n.vectors[x]:null;l[E+4]=w?w[0]:0,l[E+5]=w?w[1]:0,l[E+6]=w?w[2]:0,l[E+7]=(c[v+1]&1)+(c[v-1]&1)+(c[v+C]&1)+(c[v-C]&1)+(c[v+B]&1)+(c[v-B]&1)}return this.count=i.length,this.peak=e.peak,this.t=o,this.record=n,this.shadow(r),!0}shadow(e){let{particles:i,occlusion:r,count:o}=this,n=256*176;r.fill(0);for(let s=0;s<o*8;s+=8){let c=i[s+1],f=Math.floor(i[s]+y*.5)+y*Math.floor(i[s+2]+R*.5);if(c<e[f])continue;let m=(i[s]+112+c*2)*.5-.5,h=(i[s+2]+94+c*1.04)*.5-.5,a=(m|0)+(h|0)*256+n*(c/8|0),u=m-(m|0),l=h-(h|0);r[a]=Math.min(255,r[a]+Math.round(14*(1-u)*(1-l))),r[a+1]=Math.min(255,r[a+1]+Math.round(14*u*(1-l))),r[a+256]=Math.min(255,r[a+256]+Math.round(14*(1-u)*l)),r[a+257]=Math.min(255,r[a+257]+Math.round(14*u*l))}for(let s=r.length-n-1;s>=0;s--)r[s]=Math.min(255,r[s]+r[s+n])}};function Et(t,e,i){let r=t.high,o=t.impact??28,n=X((e-o)/(128-o),0,1),s=1-n*n*(3-2*n),c=.228,f=i,m=Math.abs(Math.cos(c)),h=Math.abs(Math.sin(c)),a=X(.685-.66*(f-.935),.37,.72),u=X(a-s*(a-.43),.105,1.51),l=176*m+160*h,d=160*m+176*h,p=r+(144-r)*s,v=Math.max((l+15)/f,d*Math.sin(u)+p*Math.cos(u)+16),x=[0,p*(.39+.11*s),0];return et(x,c,u,350,v,f,!0)}var{program:yt,lens:H}=P,Tt=`
  layout(location=0) in vec4 cell;
  layout(location=1) in vec4 motion;
  uniform float scalePx,fraction;
  flat out vec3 center;

  void main(){
    center=cell.xyz-motion.xyz*(1.-fraction);
    gl_Position=screenPoint(center);
    gl_PointSize=ceil(1.74*scalePx+1.);

  }`,gt=`
  flat in vec3 center;
  uniform vec2 sizePx;
  out vec4 pixel;
  // \u4E0E\u539F\u59CB\u7F51\u683C\u5171\u7528\u89C6\u7EBF\u3002\u76F8\u90BB\u6C34\u683C\u5728\u683C\u9762\u76F8\u63A5\uFF0C\u5B8C\u5168\u4E0D\u7A7F\u8FC7\u6C34\u7684\u5C04\u7EBF\u4E0D\u4F1A\u7559\u4E0B\u989C\u8272\u3002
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
  }`,Zt=`
  void main(){
    vec3 hit,face;
    vec2 interval=intersect(hit,face);
    vec3 density=vec3(.201,.071,.059);
    pixel=vec4(1.-exp(-density*(interval.y-interval.x)),1.);
  }`,Wt=`
  ${_}
  uniform highp sampler2D surface;
  uniform highp sampler2D passing;
  uniform float fraction;
  float pointAt(ivec2 i){
    if(i.x<0||i.y<0||i.x>=${176}||i.y>=${160})return 0.;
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
    vec2 at=pos.xz+vec2(${176/2}.,${160/2}.)-.5;
    float h=sampleH(at);
    float air=smoothstep(.45,2.1,center.y-h);
    float x0=sampleH(at-vec2(1.,0.)),x1=sampleH(at+vec2(1.,0.));
    float z0=sampleH(at-vec2(0.,1.)),z1=sampleH(at+vec2(0.,1.));
    float dx=x0-x1,dz=z0-z1;
    vec3 slope=normalize(vec3(dx,1.84,dz));
    // \u7531\u771F\u5B9E\u5806\u9AD8\u68AF\u5EA6\u4F30\u7B97\u53CD\u5149\u65B9\u5411\u3002\u6CD5\u7EBF\u53EA\u5F71\u54CD\u660E\u6697\uFF0C\u4E0D\u80FD\u5F62\u6210\u989D\u5916\u8868\u9762\u3002
    vec3 normal=normalize(mix(slope,face,mix(.013,.43,air)));
    if(face.y<.5)normal=normalize(mix(normal,face,.105));
    // \u76F4\u63A5\u89C2\u5BDF\u5149\u5728\u771F\u5B9E\u6C34\u9762\u7684\u53CD\u5C04\u3002\u5149\u6E90\u53EA\u5F71\u54CD\u989C\u8272\uFF0C\u7A7A\u4F4D\u4E0D\u4EA7\u751F\u5012\u5F71\u3002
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
    // \u51F8\u8D77\u5904\u548C\u6D45\u6C34\u8FB9\u754C\u66F4\u5BB9\u6613\u770B\u51FA\u8868\u9762\u8F6C\u6298\u3002\u53EA\u4F7F\u7528\u540C\u4E00\u8F6E\u7684\u771F\u5B9E\u6C34\u6DF1\u4E0E\u66F2\u7387\u3002
    color+=sunlit*vec3(.93,1.,.93)*crest*(.103+.78*gloss);
    pixel=vec4(color,1.);
  }`,q=class{constructor(e){this.gl=e,this.absorb=yt(e,H+Tt,H+gt+Zt),this.surface=yt(e,H+Tt,H+gt+Wt),this.transmittance=e.createTexture(),this.buffer=e.createFramebuffer(),e.activeTexture(e.TEXTURE1),e.bindTexture(e.TEXTURE_2D,this.transmittance);for(let i of[e.TEXTURE_MIN_FILTER,e.TEXTURE_MAG_FILTER])e.texParameteri(e.TEXTURE_2D,i,e.NEAREST)}draw(e,i,r){let{gl:o}=this;if(o.activeTexture(o.TEXTURE1),o.bindTexture(o.TEXTURE_2D,this.transmittance),o.bindFramebuffer(o.FRAMEBUFFER,this.buffer),(this.w!==e.width||this.h!==e.height)&&(this.w=e.width,this.h=e.height,o.texImage2D(o.TEXTURE_2D,0,o.RGBA8,this.w,this.h,0,o.RGBA,o.UNSIGNED_BYTE,null),o.framebufferTexture2D(o.FRAMEBUFFER,o.COLOR_ATTACHMENT0,o.TEXTURE_2D,this.transmittance,0),o.checkFramebufferStatus(o.FRAMEBUFFER)!==o.FRAMEBUFFER_COMPLETE))throw Error("\u65E0\u6CD5\u8BA1\u7B97\u6C34\u5C42\u539A\u5EA6");o.disable(o.DEPTH_TEST),o.clearColor(1,1,1,1),o.clear(o.COLOR_BUFFER_BIT),o.enable(o.BLEND),o.blendFunc(o.ZERO,o.ONE_MINUS_SRC_COLOR),i.sizePx=[e.width,e.height],this.absorb(i),o.drawArrays(o.POINTS,0,r),o.disable(o.BLEND),o.bindFramebuffer(o.FRAMEBUFFER,null),o.enable(o.DEPTH_TEST),this.surface({...i,passing:1}),o.drawArrays(o.POINTS,0,r)}};var{program:Kt,lens:bt,particleBuffers:Jt}=P,Qt=.5,At=`
  const float radius=${Qt};
  const vec3 key=vec3(-.811107,.405554,-.421776);
`,te=`
  layout(location=0) in vec4 cell;
  layout(location=1) in vec4 motion;
  uniform highp sampler2D surface;
  uniform float fraction,scalePx;
  ${_}
  flat out vec3 pigment;
  flat out vec3 bounds;
  float heightAt(ivec2 i){
    if(i.x<0||i.y<0||i.x>=${176}||i.y>=${160})return 0.;
    vec2 h=texelFetch(surface,i,0).rg;
    return mix(h.r,h.g,fraction);
  }
  void main(){
    vec3 p=cell.xyz-motion.xyz*(1.-fraction);
    gl_Position=screenPoint(p);
    float diameter=scalePx*(2.*radius);
    gl_PointSize=ceil(diameter+1.);
    // \u6240\u6709\u660E\u6697\u90FD\u9650\u5B9A\u5728\u8FD9\u7C92\u6C99\u7684\u8F6E\u5ED3\u5185\u3002\u7A7A\u683C\u6CA1\u6709\u51E0\u4F55\u4F53\u3002
    ivec2 at=ivec2(p.xz+vec2(${176/2}.,${160/2}.));
    float h=heightAt(at);
    float l=heightAt(at-ivec2(2,0)),r=heightAt(at+ivec2(2,0));
    float b=heightAt(at-ivec2(0,2)),f=heightAt(at+ivec2(0,2));
    vec3 normal=normalize(vec3(l-r,4.,b-f));
    float airborne=smoothstep(.3,3.2,p.y-h);
    float diffuse=mix(dot(normal,key),.52,airborne);
    float direct=transmission(p);
    float shadow=0.;
    // \u6CBF\u5149\u6E90\u65B9\u5411\u91C7\u6837\u771F\u5B9E\u5806\u9AD8\uFF0C\u786E\u5B9A\u54EA\u4E9B\u9897\u7C92\u5904\u4E8E\u80CC\u5149\u9762\u3002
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
`,ee=`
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
`,$=class{constructor(e,i,r){this.gl=i,this.canvas=e,this.relief=r,this.grain=Kt(i,bt+At+te,bt+At+ee),this.points=Jt(i,r)}update(){this.points.update()}render(e,i,r=!1){let{canvas:o,gl:n}=this;n.viewport(0,0,o.width,o.height),n.clearColor(247/255,247/255,241/255,1),n.clear(n.COLOR_BUFFER_BIT|n.DEPTH_BUFFER_BIT),n.enable(n.DEPTH_TEST),n.bindVertexArray(this.points.vao);let s={...e.uniforms,surface:0,densityMap:3,fraction:i,scalePx:o.height/e.span};if(r){this.liquid??=new q(n),this.liquid.draw(o,s,this.relief.count);return}this.grain(s),n.drawArrays(n.POINTS,0,this.relief.count)}};var{program:Rt,quad:ie,lens:rt}=P,re=`
  ${_}
  in vec2 uv;
  out vec4 pixel;
  uniform highp sampler2D surface;
  uniform float fraction;
  uniform float scalePx;
  float layer(vec2 p){
    vec2 q=p+vec2(${176*.5},${160*.5});
    if(any(lessThan(q,vec2(0.)))||any(greaterThanEqual(q,vec2(${176},${160}))))return 0.;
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
    vec2 q=p+vec2(${176*.5},${160*.5});
    vec2 edge=abs(p)-vec2(${176*.5},${160*.5});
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
    // \u5730\u677F\u63A5\u89E6\u9634\u5F71\uFF0C\u7F51\u683C\u4E0E\u771F\u5B9E\u5360\u636E\u683C\u4FDD\u7559\u539F\u4F4D\u3002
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
  }`,oe=`
  layout(location=0) in vec4 a;
  layout(location=1) in vec4 b;
  uniform float scalePx;
  uniform float fraction;
  ${_}
  uniform highp sampler2D surface;
  float hAt(ivec2 i){
    if(i.x<0||i.y<0||i.x>=${176}||i.y>=${160})return 0.;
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
    ivec2 at=ivec2(a.xz+vec2(${176/2}.,${160/2}.));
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
  }`,ne=`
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
  }`,j=class{constructor(e,i,r){this.gl=i,this.canvas=e,this.relief=r,this.floor=Rt(i,ie,rt+re),this.xyz=Rt(i,rt+oe,rt+ne),this.points=it(i,r),this.empty=i.createVertexArray()}update(){this.points.update()}render(e,i,r){let{gl:o,canvas:n}=this;o.viewport(0,0,n.width,n.height),o.disable(o.DEPTH_TEST),o.clear(o.DEPTH_BUFFER_BIT);let s={...e.uniforms,surface:0,densityMap:3,fraction:i,scalePx:n.height/e.span,selected:r,referenceH:Math.max(17,this.relief.peak)};o.bindVertexArray(this.empty),this.floor(s),o.drawArrays(o.TRIANGLES,0,3),o.enable(o.DEPTH_TEST),o.bindVertexArray(this.points.vao),this.xyz(s),o.drawArrays(o.POINTS,0,this.relief.count)}};var{X:st,Y:se,Z:at,S,B:b,N:_t,LENGTH:ot,border:ae}=z,ct=[1,S,-1,-S],U=Int32Array.of(0,-b,...ct),ce=[[0,0,0],[0,-1,0],[1,0,0],[0,0,1],[-1,0,0],[0,0,-1]],Mt=65535,ft=class{constructor(e){this.positions=Int32Array.from(e),this.mask=ae(),this.t=0;for(let i of this.positions){if(this.mask[i]!==0)throw Error("\u521D\u6001\u8D8A\u754C\u6216\u91CD\u53E0");this.mask[i]=1}this.height=new Uint8Array(b),this.distance=new Uint16Array(ot),this.queue=new Int32Array(e.length),this.incoming=new Uint8Array(ot),this.outgoing=new Uint8Array(ot),this.move=new Uint8Array(e.length)}signal(){let{mask:e,height:i,distance:r,queue:o}=this,n=se,s=0,c=0,f=0;for(let m=1;m<=at;m++)for(let h=m*S+1,a=h+st;h<a;h++){let u=0;for(;e[h+(1+u)*b]===1;)u++;i[h]=u,u&&c++,u>s&&(s=u),u<n&&(n=u)}if(this.low=n,this.high=s,this.wet=c,s-n<2)return 0;r.fill(0,(n+1)*b,s*b);for(let m=1;m<=at;m++)for(let h=m*S+1,a=h+st;h<a;h++){let u=Math.min(i[h],s-1);for(let l=n,d=h+(1+n)*b;l<u;l++,d+=b)!e[d-1]||!e[d+1]||!e[d-S]||!e[d+S]?(r[d]=1,o[f++]=d):r[d]=Mt}for(let m=0;m<f;m++){let h=o[m],a=r[h]+1;for(let u=0;u<4;u++){let l=h+ct[u];r[l]===Mt&&(r[l]=a,o[f++]=l)}}return f}step(e){let{mask:i,positions:r,distance:o,queue:n,incoming:s,outgoing:c}=this,f=this.signal(),m=this.t&3;for(let d=0;d<f;d++){let p=n[d],v=p+b;if(i[v]===1)for(let x=0;x<4;x++){let E=m+x&3,w=v+ct[E],A=w-b;if(o[A]!==o[p]-1||!o[A]&&i[A]||(i[w]===1?!c[w]:i[w]||i[w+b]===1))continue;let M=s[w];(!M||(M-2-m&3)>x)&&(M&&(c[w-U[M]]=0),s[w]=E+2,c[v]=E+2);break}}let h=e||new Uint8Array(r.length),a=0,u=0,l=0;for(let d=0;d<r.length;d++){let p=r[d],v=c[p];if(i[p]!==1){h[d]=0;continue}i[p-b]?(h[d]=v,v&&(u++,i[p+U[v]]&&l++,c[p]=0)):(h[d]=1,a++)}for(let d=0;d<r.length;d++)h[d]&&(i[r[d]]=0);for(let d=0;d<r.length;d++)if(h[d]){let p=r[d]+=U[h[d]];if(s[p]=0,i[p])throw Error("\u76EE\u6807\u91CD\u590D\u6216\u8D8A\u8FC7\u8FB9\u754C");i[p]=1}return this.t++,{move:h,falling:a,flowing:u,relays:l}}};function fe(t,e){if(8*e<t.length){let r=new Uint32Array(e);for(let o=0,n=0;o<t.length;o++)t[o]&&(r[n++]=o<<3|t[o]);return r}let i=new Uint8Array(t.length/2);for(let r=0;r<i.length;r++)i[r]=t[2*r]|t[2*r+1]<<4;return i}var nt=32,V=class{constructor(e){this.seed=e,this.start=O(e),this.shift=U,this.vectors=ce,this.world=new ft(this.start),this.frames=[],this.stamps=[this.start],this.end=null,this.impact=null,this.spread=null,this.high=0,this.highAt=0}advance(){if(this.end!==null)return!1;let e=this.world,i=this.frames.length,{move:r,falling:o,flowing:n,relays:s}=e.step(e.move);return e.wet&&this.impact===null&&(this.impact=i),e.wet===st*at&&this.spread===null&&(this.spread=i),e.high>this.high&&(this.high=e.high,this.highAt=i),!o&&!n?(this.end=i,this.world=null,!1):(this.frames.push({data:fe(r,o+n),falling:o,flowing:n,relays:s}),(i+1)%nt||this.stamps.push(e.positions.slice()),!0)}finish(){for(;this.advance(););return this}frame(e,i=new Uint8Array(_t)){let r=this.frames[e];if(!r)return null;let{data:o,falling:n,flowing:s,relays:c}=r;if(o instanceof Uint32Array){i.fill(0);for(let f=0;f<o.length;f++)i[o[f]>>3]=o[f]&7}else for(let f=0;f<o.length;f++)i[2*f]=o[f]&15,i[2*f+1]=o[f]>>4;return{move:i,falling:n,flowing:s,relays:c}}positions(e,i=new Int32Array(_t)){if(!Number.isInteger(e)||e<0||e>this.frames.length)throw Error("\u8F6E\u6B21\u8D85\u754C");let r=Math.floor(e/nt);i.set(this.stamps[r]);for(let o=r*nt;o<e;o++){let n=this.frames[o].data;if(n instanceof Uint32Array)for(let s=0;s<n.length;s++)i[n[s]>>3]+=U[n[s]&7];else for(let s=0;s<n.length;s++)i[2*s]+=U[n[s]&15],i[2*s+1]+=U[n[s]>>4]}return i}};var lt=new Map,Pt=()=>typeof globalThis.scheduler?.yield=="function"?globalThis.scheduler.yield():new Promise(t=>setTimeout(t,0));async function le(t,e){if(await Pt(),!t.refs)return;let i=e.water?V:D,r=new i(5189);for(;t.refs;){let o=Math.min(r.frames.length+(e.water?2:4),e.end+1);for(;r.frames.length<o&&r.advance(););if(r.frames.length>e.end||r.end!==null){if(e.water?r.spread!==e.end:r.end!==e.end)throw new Error("\u6F14\u5316\u7EC8\u70B9\u4E0E\u6240\u9009\u955C\u5934\u4E0D\u7B26");r.world=null,t.record=r;return}await Pt()}}function Ut(t){let e=t.water?"water":"sand",i=lt.get(e);i||(i={refs:0,record:null},lt.set(e,i),i.ready=le(i,t)),i.refs++;let r=!1;return{ready:i.ready,get record(){return i.record},release(){r||(r=!0,--i.refs===0&&(lt.delete(e),i.record=null))}}}var ht=1080,ut=1080;function zt(t,e){return pt(t,{width:ht,height:ut,background:"#f7f7f1",durationMs:e.durationMs},(r,o)=>{let n=t.ownerDocument.createElement("canvas");n.width=ht,n.height=ut;let s=n.getContext("webgl2",{alpha:!1,antialias:!e.grid,depth:!0,premultipliedAlpha:!1});if(!s)throw new Error("\u9897\u7C92\u52A8\u6548\u9700\u8981 WebGL 2\u3002\u65E0\u663E\u5361\u5BFC\u51FA\u8BF7\u4F7F\u7528 Remotion \u7684 --gl=swangle\u3002");let c=()=>{s.getExtension("WEBGL_lose_context")?.loseContext(),n.width=n.height=0};try{let l=function(d){let p=Math.min(e.end,e.rate*d),v=Math.ceil(p);m.set(f,v)&&h.update(m)&&u.update();let x=Et(f,p,ht/ut);if(u.render(x,1+p-v,e.grid?-1:e.water),s.isContextLost())throw new Error("\u9897\u7C92\u7ED8\u5236\u4E0A\u4E0B\u6587\u5DF2\u4E2D\u65AD");r.drawImage(n,0,0)},f=o.record,m=new I,h=new N,a=e.grid?j:$,u=new a(n,s,h);return l.dispose=c,l}catch(f){throw c(),f}},()=>Ut(e))}var he=globalThis.MotionFactories||={};for(let t of mt)he[t.id]=e=>zt(e,t);})();
