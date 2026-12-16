function createFallback(canvas){
  const ctx=canvas.getContext("2d");
  if(!ctx)throw new Error("Canvas2D недоступен");
  let prior="";
  function draw(scene){
    const w=Math.max(1,Math.round(scene.w*scene.dpr)),h=Math.max(1,Math.round(scene.h*scene.dpr));
    const key=[w,h,scene.room,scene.span,reach,retreat,cutBounds,band,inspection,offsetLens.x,rangeLens.x,el("rock-preview").naturalWidth].join(",");
    if(key===prior&&this.image===sectionImage)return;
    this.image=sectionImage;prior=key;
    if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
    ctx.setTransform(scene.dpr,0,0,scene.dpr,0,0);ctx.clearRect(0,0,scene.w,scene.h);
    sectionCanvas(ctx,scene);
  }
  return {draw,destroy(){ctx.clearRect(0,0,canvas.width,canvas.height)}};
}
