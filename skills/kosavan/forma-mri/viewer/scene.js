import * as T from 'three';
const $=s=>document.querySelector(s),clamp=T.MathUtils.clamp;
const colors=[[.966,.928,.87],[.26,.84,.83],[.67,.54,.99],[.95,.60,.69]];
export const accents=['#d7cafe','#51dce3','#ae92ff','#ffafbb'];

const vertex=`
 attribute float ao;
 varying vec3 vN; varying vec3 vP; varying float shade;
 void main(){
  vN=normalize(normalMatrix*normal);
  vP=position;
  shade=ao;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }
`;
const fragment=`
 varying vec3 vN; varying vec3 vP; varying float shade;
 uniform float kind, selected, faded;
 uniform vec3 tint;
 float hash(vec3 p){
  p=fract(p*.1031);p+=dot(p,p.zyx+31.32);
  return fract((p.x+p.y)*p.z);
 }
 float noise(vec3 p){
  vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  vec2 s=vec2(0,1);
  return mix(mix(mix(hash(i),hash(i+s.yxx),f.x),mix(hash(i+s.xyx),hash(i+s.yyx),f.x),f.y),
    mix(mix(hash(i+s.xxy),hash(i+s.yxy),f.x),mix(hash(i+s.xyy),hash(i+s.yyy),f.x),f.y),f.z);
 }
 float sat(float x){return clamp(x,0.,1.);}
 void main(){
  vec3 P=vP;
  vec3 N=normalize(vN);
  float large=noise(P*.32)*.65+noise(P*.79)*.35;
  float fine=noise(P*2.35);
  float grain=hash(floor(P*9.));
  float surface=large*.52+fine*.34+grain*.14;
  float strand=noise(vec3(P.x*3.+P.y*.36,P.y*.06,P.z*2.6+P.y*.88));
  if(kind>1.5)surface=surface*.22+strand*.78;
  vec2 bump=vec2(dFdx(surface),dFdy(surface));
  N=normalize(N+vec3(bump,0.)*(kind>1.5?.37:.22));
  vec3 L=normalize(vec3(-.72,.86,.83));
  float lam=sat(.26+.74*dot(N,L));
  float key=pow(sat(dot(normalize(L+vec3(0,0,1)),N)),18.);
  float back=sat(dot(N,normalize(vec3(1.,.52,-.42))));
  float edge=pow(1.-sat(N.z),2.65);
  float sky=sat(.4+N.y*.6);
  float ao=mix(.22,1.,shade);
  if(kind>.5)ao=mix(.52,1.,shade);
  vec3 base=tint;
  vec3 light=vec3(.28,.31,.415)+vec3(.65,.622,.565)*lam
            +vec3(.11,.105,.17)*sky;
  vec3 color=base*light*(1.+(surface-.5)*(kind>1.5?.40:.22));
  color+=vec3(.085,.095,.13)*key + vec3(.22,.24,.46)*back;
  color=mix(color,base*vec3(.32,.33,.52),.08);
  color*=ao;
  color+=vec3(.41,.44,.74)*edge*(.40+.6*ao);
  color+=vec3(.35,.25,.49)*pow(back,3.);
  color+=vec3(.22,.31,.39)*pow(sat(dot(N,normalize(vec3(-1.,-.25,-.28)))),4.);
  color+=selected*vec3(.16,.12,.19);
  color=mix(color,vec3(.17,.18,.28),faded*.55);
  color+=.01*(grain-.5);
  color-=max(vec3(0.),color-vec3(.87))*.55;
  gl_FragColor=vec4(color,1.-faded*.83);
 }
`;
function bytes(s) {return Uint8Array.from(atob(s),x=>x.charCodeAt(0)).buffer}


function surface({p,i,a,kind}){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(new Float32Array(bytes(p)),3));
 g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(i)),1));
 g.setAttribute('ao',new T.BufferAttribute(new Uint8Array(bytes(a)),1,true));
 g.computeVertexNormals();
 const uniforms={
   tint:{value:new T.Vector3(...colors[kind])},
   kind:{value:kind}, selected:{value:0}, faded:{value:0}
 };
 return new T.Mesh(g,new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms}));
}

export function createScene({parts,series,state,t,pick,onFrame,drawSlice,ratio}){
 const root=$('#scene'),lines=$('#leaders'),labels=$('#labels');
 const stack=!parts.length;
 let renderer;
 try{
   const canvas=document.createElement('canvas');
   const context=canvas.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'low-power'});
   if(!context)return null;
   renderer=new T.WebGLRenderer({canvas,context,alpha:true});
 }catch{
   return null;
 }
 root.append(renderer.domElement);
 renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
 const stage=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,1100);
 const meshes=parts.map(surface);
 for(const mesh of meshes)stage.add(mesh);
 const ray=new T.Raycaster();
 const preset=stack?-.73:-.68,tilt=stack?.29:.105;
 let W=1,H=1,zoom=1,az=preset,el=tilt,frame=0,last=0;
 let target={az,el,zoom},showLabels=true;

 // Keep at most eight representative planes on the GPU. Each texture is drawn
 // from its own frame, in stored order. Separation is illustrative.
 let loadId=0;
 async function loadStack(){
   const request=++loadId;
   const {seq,num}=state, s=series[seq];
   const n=Math.min(7,s.count), samples=new Set([num]);
   for(let j=0;j<n;j++)samples.add(1+Math.round(j*(s.count-1)/Math.max(1,n-1)));
   const frames=await Promise.all([...samples].map(async i=>{
     const image=document.createElement('canvas');
     await drawSlice(image,seq,i);
     return {i,image};
   }));
   if(request!==loadId)return;
   for(const mesh of meshes){
     stage.remove(mesh);
     mesh.traverse(child=>{
       child.material.map?.dispose();
       child.geometry.dispose();
       child.material.dispose();
     });
   }
   meshes.length=0;
   const aspect=ratio(s),w=116*Math.min(aspect,1),h=w/aspect;
   for(const {i,image} of frames){
     const current=i===num;
     const map=new T.CanvasTexture(image);
     map.colorSpace=T.SRGBColorSpace;
     const mat=new T.MeshBasicMaterial({
       map,side:T.DoubleSide,transparent:!current,depthWrite:current,
       color:current?0xffffff:0xc2cbff,opacity:current?1:.21
     });
     const mesh=new T.Mesh(new T.PlaneGeometry(w,h),mat);
     mesh.position.z=s.count===1?0:104*(.5-(i-1)/(s.count-1));
     mesh.userData.slice=i;
     const edge=new T.LineSegments(
       new T.EdgesGeometry(mesh.geometry),
       new T.LineBasicMaterial({color:current?0x85f3fa:0xb6b6ff,transparent:true,opacity:current?1:.42})
     );
     mesh.add(edge);
     meshes.push(mesh);
     stage.add(mesh);
   }
   draw();
 }

 function update(){
   if(stack){loadStack();return}
   const focus=state.panel==='layers'?state.part:-1;
   lines.replaceChildren();
   labels.replaceChildren();
   let markCount=0;
   parts.forEach(({title,kind,point},i)=>{
     const mesh=meshes[i], u=mesh.material.uniforms;
     mesh.visible=!state.hidden.has(i);
     const active=i===focus;
     u.selected.value=active?.7:0;
     u.faded.value=(focus<0||active)?0:1;
     mesh.material.transparent=!!u.faded.value;
     mesh.material.depthWrite=!mesh.material.transparent;
     mesh.renderOrder=mesh.material.transparent?1:0;
     if(!mesh.visible||!point||(!active&&(focus>=0||markCount>=6)))return;
     markCount++;
     const b=document.createElement('button'),dot=document.createElement('button');
     b.className='callout';
     dot.className='pin anatomical';
     dot.setAttribute('aria-label',title);
     b.textContent=title;
     b.title=title;
     const color=accents[kind];
     for(const node of [b,dot]){
       node.style.setProperty('--c',color);
       node.classList.toggle('chosen',active);
       node.onclick=()=>pick(i);
     }
     const line=document.createElementNS('http://www.w3.org/2000/svg','path');
     line.setAttribute('stroke',color);
     line.style.opacity=active?.9:.7;
     lines.append(line);
     labels.append(b,dot);
     b.mark={pos:new T.Vector3(...point),dot,line,mesh,active};
   });
   draw();
 }

 function position(){
   const groups=[[],[]], compact=W<620;
   const toward=new T.Vector3(0,0,1).applyQuaternion(camera.quaternion);
   const visible=meshes.filter(m=>m.visible);
   for(const b of labels.querySelectorAll('.callout')){
     const {pos,dot,line,mesh,active}=b.mark;
     const p=pos.clone().project(camera),x=(p.x+1)*W/2,y=(1-p.y)*H/2;
     dot.hidden=!showLabels||x<4||x>W-4||y<7||y>H-8;
     dot.style.left=x+'px';
     dot.style.top=y+'px';
     if(!dot.hidden&&!active){
       ray.set(pos.clone().addScaledVector(toward,150),toward.clone().negate());
       const hit=ray.intersectObjects(visible,false)[0];
       if(hit&&hit.object!==mesh&&hit.distance<147)dot.hidden=true;
     }
     b.hidden=dot.hidden||(compact&&!active);
     line.style.display=b.hidden||compact?'none':'';
     if(b.hidden)continue;
     groups[x>W/2?1:0].push({b,x,y,t:clamp(y,125,H-105),line});
   }
   for(const [side,arr] of groups.entries()){
     arr.sort((a,b)=>a.t-b.t);
     for(let j=1;j<arr.length;j++)arr[j].t=Math.max(arr[j].t,arr[j-1].t+44);
     for(let j=arr.length-1;j>=0;j--){
       const d=arr[j];
       d.t=Math.min(d.t,arr[j+1]?arr[j+1].t-44:H-90);
       const {b,x,y,t,line}=d,w=b.offsetWidth;
       const inset=compact?10:Math.max(20,Math.min(W*.1,(W-H*.51)/2-w-22));
       let left=side?W-w-inset:inset;
       if(compact){left=side?10:W-w-10;d.t=y<H*.5?H-28:32}
       b.style.left=left+'px';
       b.style.top=d.t+'px';
       if(compact)continue;
       const edge=side?left:left+w;
       const bend=edge+(x-edge)*.54;
       line.setAttribute('d',`M${x} ${y} L${bend} ${t} L${edge} ${t}`);
     }
   }
 }

 function draw(){
   if(!root.clientWidth||state.mode!=='model')return;
   const h=Math.max(stack?217:181,(stack?186:151)*H/W)/zoom,w=h*W/H;
   const up=W<620?0:-h*.025;
   camera.left=-w/2;camera.right=w/2;camera.bottom=up-h/2;camera.top=up+h/2;
   camera.position.set(380*Math.sin(az)*Math.cos(el),380*Math.sin(el),380*Math.cos(az)*Math.cos(el));
   camera.lookAt(0,0,0);
   camera.updateProjectionMatrix();
   camera.updateMatrixWorld();
   renderer.render(stage,camera);
   if(!stack)position();
 }
 function resize(){
   W=root.clientWidth;
   H=root.clientHeight;
   if(!W||!H)return;
   renderer.setSize(W,H);
   draw();
 }
 function animate(now){
  const k=matchMedia('(prefers-reduced-motion: reduce)').matches?1:1-Math.exp(-Math.min((now-last)||16,48)*.013);
  last=now;az+=(target.az-az)*k;el+=(target.el-el)*k;zoom+=(target.zoom-zoom)*k;
  draw();frame=0;
  if(Math.abs(target.az-az)+Math.abs(target.el-el)+Math.abs(target.zoom-zoom)>.001)frame=requestAnimationFrame(animate)
 }
 function move(a,e,z){
  target={az:az+Math.atan2(Math.sin(a-az),Math.cos(a-az)),el:clamp(e,-1.25,1.25),zoom:clamp(z,.62,3.4)};
  if(!frame)frame=requestAnimationFrame(animate)
 }
 function angle(a,label=t('Overview','Обзор'),e=tilt,z=1){$('#angle span').textContent=label;move(a,e,z)}
 function action(key){
  if(key==='reset')angle(preset);
  if(key==='plus'||key==='minus')move(az,el,target.zoom*(key==='plus'?1.2:1/1.2));
  if(key==='labels'){showLabels=!showLabels;$('#labelsBtn').setAttribute('aria-pressed',showLabels);draw()}
 }
 const pointers=new Map();let start=null,dist=0;
 function sep(){const [a,b]=[...pointers.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
 root.onpointerdown=e=>{
  root.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);
  start={x:e.x,y:e.y};if(pointers.size===2){dist=sep();start=null}
 };
 root.onpointermove=e=>{
  const prev=pointers.get(e.pointerId);if(!prev)return;
  pointers.set(e.pointerId,e);
  if(start&&Math.hypot(e.x-start.x,e.y-start.y)>4)start=null;
  if(frame){cancelAnimationFrame(frame);frame=0}
  if(pointers.size===2){const next=sep();zoom=clamp(zoom*next/Math.max(1,dist),.62,3.4);dist=next}
  else {az-=(e.x-prev.x)*.009;el=clamp(el+(e.y-prev.y)*.009,-1.25,1.25)}
  target={az,el,zoom};$('#angle span').textContent=t('Custom','Свободно');draw()
 };
 root.onpointerup=e=>{
  pointers.delete(e.pointerId);
  if(!start)return;
  const rect=root.getBoundingClientRect();
  ray.setFromCamera(new T.Vector2((e.x-rect.x)/W*2-1,1-(e.y-rect.y)/H*2),camera);
  const hit=ray.intersectObjects(meshes.filter(m=>m.visible),false)[0];
  if(hit){
    if(stack)onFrame(hit.object.userData.slice);
    else pick(meshes.indexOf(hit.object));
  }
  start=null
 };
 root.onpointercancel=e=>{pointers.delete(e.pointerId);start=null};
 root.onwheel=e=>{e.preventDefault();move(az,el,target.zoom*Math.exp(-e.deltaY*.0012))};
 root.onkeydown=e=>{
  const delta={ArrowLeft:[-.19,0],ArrowRight:[.19,0],ArrowUp:[0,.16],ArrowDown:[0,-.16]}[e.key];
  if(delta){e.preventDefault();move(target.az+delta[0],target.el+delta[1],target.zoom)}
  if(['+','=','-','Home'].includes(e.key))action(e.key==='Home'?'reset':e.key==='-'?'minus':'plus')
 };

 new ResizeObserver(resize).observe(root);
 resize();
 return {update,resize,angle,action,preset};
}
