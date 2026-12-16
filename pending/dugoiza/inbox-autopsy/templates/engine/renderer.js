async function createQuartz(canvas,SHADERS,smallScreen,materialData){
  const gl=canvas.getContext("webgl2",{alpha:true,premultipliedAlpha:true,antialias:false,depth:false});
  if(!gl)throw new Error("WebGL2 unavailable");
  const cleanup=[];
  function resource(make,dispose){
    const object=gl[make]();
    cleanup.push(()=>gl[dispose](object));
    return object;
  }
  function program(vertex,fragment){
    const p=resource("createProgram","deleteProgram");
    for(const [type,file] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,SHADERS[file]);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){
        const log=gl.getShaderInfoLog(shader);gl.deleteShader(shader);throw Error(file+" "+log);
      }
      gl.attachShader(p,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
    const uniforms={};
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      const name=gl.getActiveUniform(p,i).name;
      uniforms[name]=gl.getUniformLocation(p,name);
    }
    return {p,u:uniforms};
  }
  const destroy=()=>{while(cleanup.length)cleanup.pop()();};
  try{
    const blur=program("post.vert","bloom.frag");
    const composite=program("post.vert","composite.frag");
    const layersProgram=program("post.vert","section.frag");
    function texture(filter){
      const t=resource("createTexture","deleteTexture");
      gl.bindTexture(gl.TEXTURE_2D,t);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
      for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
      return t;
    }
    const lut=texture(gl.NEAREST);
    let lastMap=null;
    const {rocks,shell,specimens}=JSON.parse(materialData);
    const mapNames=["rockMap","normalMap","roughMap","occlusionMap","heightMap","laminaMap",
      ...Object.keys(specimens).map(key=>key+"Map")];
    const aniso=gl.getExtension("EXT_texture_filter_anisotropic");
    const anisotropy=aniso?Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):0;
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    const maps=[];
    const sources=[...rocks,shell.surface,...Object.values(specimens)];
    async function load(src,index){
      const name=mapNames[index],compressed=src.slice(src.indexOf(",")+1);
      const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(compressed):
        Uint8Array.from(atob(compressed),c=>c.charCodeAt(0));
      const options={colorSpaceConversion:"none",premultiplyAlpha:"none"};
      if(smallScreen&&name!=="laminaMap")
        Object.assign(options,{resizeWidth:1024,resizeHeight:1024,resizeQuality:"high"});
      const surface=await createImageBitmap(new Blob([bytes],{type:src.slice(5,src.indexOf(";"))}),options);
      try{
        if(gl.isContextLost())throw Error("WebGL context lost");
        gl.activeTexture(gl.TEXTURE1+index);
        const map=texture(gl.LINEAR);
        const scalar=["roughMap","occlusionMap","heightMap","laminaMap"].includes(name);
        gl.texImage2D(gl.TEXTURE_2D,0,scalar?gl.R8:gl.RGBA8,scalar?gl.RED:gl.RGBA,gl.UNSIGNED_BYTE,surface);
        if(name!=="laminaMap")
          for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,gl.REPEAT);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,anisotropy);
        maps[index]=map;
      }finally{surface.close()}
    }
    for(let i=0;i<sources.length;i+=3)
      await Promise.all(sources.slice(i,i+3).map((src,j)=>load(src,i+j)));
    if(gl.getError()!==gl.NO_ERROR)throw Error("Could not upload mineral textures");
    const targets=[1,2,4].map(div=>({div,fb:resource("createFramebuffer","deleteFramebuffer"),tex:texture(gl.LINEAR)}));
    function resize(w,h){
      canvas.width=w;canvas.height=h;
      for(const t of targets){
        t.w=Math.max(1,Math.ceil(w/t.div));t.h=Math.max(1,Math.ceil(h/t.div));
        gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);gl.bindTexture(gl.TEXTURE_2D,t.tex);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,t.w,t.h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t.tex,0);

        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error("Incomplete quartz framebuffer");
      }
    }
    function draw(scene,sectionImage){
      const {w,h,dpr,reliefLine,yearCount,count,foldTravel,reach,cutBounds,localRange,band,inspection,inspectionSupport,retreat,support}=scene;
      const pw=Math.max(1,Math.round(w*dpr)),ph=Math.max(1,Math.round(h*dpr));
      if(!targets[0].w||pw!==canvas.width||ph!==canvas.height)resize(pw,ph);
      const left=0,right=scene.span*1.3,top=0,bottom=scene.room;
      function postBounds(width,height){
        gl.disable(gl.SCISSOR_TEST);gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.SCISSOR_TEST);
        const x=Math.max(0,Math.floor(left/w*width)-22),y=Math.max(0,Math.floor((1-bottom/h)*height)-22);
        gl.scissor(x,y,Math.max(0,Math.ceil(right/w*width)+22-x),Math.max(0,Math.ceil((1-top/h)*height)+22-y));
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,targets[0].fb);gl.viewport(0,0,pw,ph);
      gl.disable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null);
      if(yearCount){
        gl.useProgram(layersProgram.p);
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,lut);
        if(lastMap!==sectionImage){
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,sectionImage.width,sectionImage.height,0,gl.RGBA,gl.FLOAT,sectionImage.values);
          lastMap=sectionImage;
        }
        const v=layersProgram.u;
        gl.uniform1fv(v["ridge[0]"],reliefLine);
        gl.uniform1i(v.archiveMap,0);gl.uniform2f(v.size,pw,ph);
        gl.uniform2f(v.span,scene.span*dpr,scene.room*dpr);
        gl.uniform2f(v.lens,scene.start,scene.length);
        maps.forEach((map,i)=>{
          gl.activeTexture(gl.TEXTURE1+i);gl.bindTexture(gl.TEXTURE_2D,map);
          gl.uniform1i(v[mapNames[i]],1+i);
        });
        gl.uniform1i(v.yearCount,yearCount);gl.uniform1i(v.mailCount,count);
        gl.uniform1i(v.treeSize,sectionImage.treeSize);
        gl.uniform1f(v.dpr,dpr);
        gl.uniform1f(v.mapSize,smallScreen?1024:2048);
        gl.uniform1f(v.single,scene.single);
        gl.uniform1f(v.travel,foldTravel);
        gl.uniform2f(v.ledgeTop,scene.top,scene.oldTop);
        gl.uniform2fv(v.inspectionSupport,inspectionSupport);gl.uniform3fv(v.retreat,retreat);gl.uniform4fv(v.inspection,inspection);gl.uniform2fv(v.support,support);
        gl.uniform1f(v.reach,reach);gl.uniform2fv(v.cutRange,cutBounds);gl.uniform2fv(v.localRange,localRange);gl.uniform4fv(v.band,band);
        gl.uniform1f(v.opening,scene.opening);
        gl.drawArrays(gl.TRIANGLES,0,3);
      }
      const source=(t,unit,location)=>{
        gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t.tex);gl.uniform1i(location,unit);
      };
      gl.useProgram(blur.p);
      for(let i=1;i<=2;i++){
        const t=targets[i];gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);gl.viewport(0,0,t.w,t.h);
        postBounds(t.w,t.h);source(targets[i-1],0,blur.u.source);gl.uniform2f(blur.u.size,t.w,t.h);
        gl.uniform1i(blur.u.extract,i===1?1:0);gl.drawArrays(gl.TRIANGLES,0,3);
      }
      gl.useProgram(composite.p);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,pw,ph);
      postBounds(pw,ph);source(targets[0],0,composite.u.source);source(targets[1],1,composite.u.nearGlow);
      source(targets[2],2,composite.u.farGlow);gl.uniform2f(composite.u.size,pw,ph);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.disable(gl.SCISSOR_TEST);
    }
    return {draw,destroy};
  }catch(error){destroy();throw error;}
}
function quartzWorker(){
  let gpu,directory;
  self.onmessage=async({data})=>{
    try{
      if(data.canvas){
        data.canvas.addEventListener("webglcontextlost",()=>postMessage("lost"));
        gpu=await createQuartz(data.canvas,data.shaders,data.small,data.materials);
        postMessage("loaded");
      }else{
        if(data.directory)directory=data.directory;
        gpu.draw(data.frame,directory);
        postMessage("painted");
      }
    }catch(error){postMessage({failure:error.message})}
  };
}
function quartzFrame(s){
  return {w:s.w,h:s.h,dpr:s.dpr,room:s.room,span:s.span,reliefLine,yearCount:years.length,count,
    start:offsetLens.x,length:rangeLens.x,single:state.selection?.size===1?1:0,
    foldTravel,reach,cutBounds,localRange,band,inspection,inspectionSupport,retreat,support,
    top:reach?traceY(cutBounds[0],FACE):0,oldTop:retreat[2]?traceY(retreat[0],FACE):0,
    opening:state.searchHits||!state.cut?0:clamp(pull.x)};
}
function initQuartz(base){
  const materials=el("mineral-textures").textContent,small=innerWidth<=760||!!DATA.showcase;
  function reveal(canvas,driver){
    if(!base.isConnected){driver.destroy();return}
    canvas.dataset.engine="webgl2";
    canvas.dataset.material="ready";
    renderer=driver;
    base.replaceWith(canvas);
    if(!reduce.matches){
      base.removeAttribute("id");
      base.style.cssText="position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
      canvas.after(base);
      const fade=base.animate([{opacity:1},{opacity:0}],{duration:420,easing:"ease-in-out"});
      const skip=()=>fade.finish();
      const inputs=["wheel","pointerdown","keydown","resize"];
      for(const type of inputs)window.addEventListener(type,skip,{passive:true});
      fade.onfinish=fade.oncancel=()=>{
        for(const type of inputs)window.removeEventListener(type,skip);
        base.remove();
      };
    }
    performance.mark("quartz-ready");redraw();
  }
  async function local(){
    const canvas=base.cloneNode(false);
    try{
      const gpu=await createQuartz(canvas,SHADERS,small,materials);
      const driver={draw:s=>gpu.draw(quartzFrame(s),sectionImage),destroy:gpu.destroy};
      driver.draw(scene);
      canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();useCanvas()},{once:true});
      reveal(canvas,driver);
    }catch(error){if(error.message!=="WebGL2 unavailable")console.warn(error)}
  }
  if(!base.transferControlToOffscreen||!window.Worker||!window.createImageBitmap){local();return}
  const canvas=base.cloneNode(false);
  let worker,closed=false,pending=false,queued=false,active=false,prior;
  function destroy(){closed=true;worker?.terminate()}
  function fail(){
    if(closed)return;
    if(active)useCanvas();
    else {destroy();local()}
  }
  function draw(s){
    if(closed)return;
    if(pending){queued=true;return}
    pending=true;
    let directory;
    if(prior!==sectionImage){
      prior=sectionImage;
      const {width,height,treeSize,values}=prior;
      directory={width,height,treeSize,values};
    }
    worker.postMessage({frame:quartzFrame(s),directory});
  }
  const url=URL.createObjectURL(new Blob([createQuartz.toString(),"\n(",quartzWorker.toString(),")()"],{type:"text/javascript"}));
  try{
    worker=new Worker(url);
    worker.onerror=fail;
    worker.onmessage=({data})=>{
      if(closed)return;
      if(data==="loaded"){draw(scene);return}
      if(data!=="painted"){fail();return}
      pending=false;
      if(!active){
        active=true;
        canvas.dataset.thread="worker";
        reveal(canvas,{draw,destroy});
      }
      if(queued){queued=false;draw(scene)}
    };
    const offscreen=canvas.transferControlToOffscreen();
    worker.postMessage({canvas:offscreen,shaders:SHADERS,materials,small},[offscreen]);
  }catch{fail()}finally{URL.revokeObjectURL(url)}
}
