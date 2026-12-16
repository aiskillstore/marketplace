#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D archiveMap;
uniform sampler2D rockMap,normalMap,roughMap,occlusionMap,heightMap,laminaMap;
uniform sampler2D amberMap,malachiteMap,aquamarineMap,amethystMap,obsidianMap;
uniform float mapSize;
uniform int yearCount,mailCount,treeSize;
uniform float dpr,single;
float driftAt(float v);
uniform vec2 size,span,lens,ledgeTop;
uniform vec4 band;
uniform vec2 cutRange,localRange,support,inspectionSupport;
uniform vec3 retreat;
uniform vec4 inspection;
uniform float opening,travel,reach;
uniform float ridge[96];
out vec4 pixel;
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 v){
 vec2 i=floor(v),f=fract(v);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float roof(float u){
 float x=min(.74,u);
 return .138+.030*x+.013*sin(8.*x+.7)+.005*sin(21.*x)-.094*clamp((u-.74)/.20,0.,1.);
}
float magnify(float q,vec2 expanded,vec2 original,vec2 limits){
 if(q<=limits.x||q>=limits.y)return q;
 if(q<expanded.x)return q+(original.x-expanded.x)*smoothstep(limits.x,expanded.x,q);
 if(q>expanded.y)return q+(original.y-expanded.y)*(1.-smoothstep(expanded.y,limits.y,q));
 return mix(original.x,original.y,(q-expanded.x)/max(1.e-8,expanded.y-expanded.x));
}
float terrain(float u,float v){
 float x=min(.74,u);
 float s=(v-roof(u))/.763;
 float p=driftAt(.14+.763*s);
 float fold=(.021+.21*p)*sin(9.*x+2.2*s+.75)
   +(.012-.16*p)*sin(17.*x-3.8*s+.22)+.005*sin(30.*x+4.*s);
 float taper=sin(3.14159265*clamp(s,0.,1.));
 float q=s+taper*smoothstep(.09,.60,x)*fold;
 float d=(q-band.w)*11.;
 q+=travel*taper*smoothstep(.41,.74,x)*exp(-d*d);
 return q;
}
float depthAt(float q){
 if(band.z>0.)q=magnify(q,band.xy,localRange,support);
 if(inspection.y>inspection.x)q=magnify(q,inspection.xy,inspection.zw,inspectionSupport);
 return lens.x+lens.y*q;
}
float horizon(float u,float v){
 return depthAt(terrain(u,v));
}

vec4 recordAt(int i){
 return texelFetch(archiveMap,ivec2(i%512,i/512),0);
}
vec4 bandAt(float position,int level){
 int stride=1<<level,first=yearCount+2*mailCount+(treeSize>>level);
 float p=clamp(position/float(stride)-.5,0.,float(max(0,(mailCount-1)/stride)));
 int index=int(p);
 return mix(recordAt(first+index),recordAt(first+min(index+1,(mailCount-1)/stride)),fract(p));
}
vec3 unpackInk(float key){
 int k=int(key);
 return vec3(k>>16,(k>>8)&255,k&255)/255.;
}
// Annual bounds in descending depth. Locate a real message before sampling its material.
vec4 row(float t,out float phase,out float pitch,out int slot){
 int lo=0,hi=yearCount-1;
 for(int j=0;j<16;j++){
   if(lo>=hi)break;
   int m=(lo+hi)/2;
   if(recordAt(m).x>t)lo=m+1;
   else hi=m;
 }
 vec4 y=recordAt(lo);
 pitch=max(.00000001,(y.y-y.x)/max(1.,y.z));
 float at=clamp((y.y-t)/pitch,0.,max(0.,y.z-.0001));
 phase=fract(at);
 slot=int(y.w)+max(0,min(int(y.z)-1,int(at)));
 if(y.z<.5)return vec4(0.,-1.,.15,.18);
 return recordAt(slot);
}
float driftAt(float v){
 float j=clamp(v,0.,1.)*95.;
 int i=min(94,int(j));
 return mix(ridge[i],ridge[i+1],j-float(i));
}
float unprojectX(float x,float y,float extra){
 float d=driftAt(y),front=.74+extra;
 if(x<=front+d)return x-d*clamp((x-.267)/(.74+d-.267),0.,1.);
 float rear=driftAt(y+.094);
 if(x>=.94+extra+rear)return x-rear;
 float u=x-mix(d,rear,(x-front-d)/(.20+rear-d));
 for(int j=0;j<7;j++)u=x-driftAt(y+.094*clamp((u-front)/.20,0.,1.));
 return u;
}
vec3 mineral(vec2 coord,float polish,float side,float top,float lod){
 vec3 albedo=textureLod(rockMap,coord,lod).rgb;
 vec3 n=normalize(textureLod(normalMap,coord,lod).rgb*2.-1.);
 float ao=textureLod(occlusionMap,coord,lod).r;
 float grain=textureLod(roughMap,coord,lod).r;
 float h=textureLod(heightMap,coord,lod).r;
 float roughness=clamp(grain*(1.-.44*polish),.24,.97);
 vec3 key=normalize(vec3(.12-.6*side,.92,.32+.46*top));
 vec3 halfVector=normalize(key+vec3(.10,-.25,1.));
 float diffuse=max(0.,dot(key,n));
 float shine=pow(max(0.,dot(halfVector,n)),mix(74.,7.,roughness));
 float luminance=dot(albedo,vec3(.21,.72,.07));
 vec3 rock=mix(vec3(luminance),albedo,.42);
 rock*=vec3(.80,.90,1.03)*(.30+1.16*diffuse)*ao*(.78+.48*h);
 rock+=vec3(.83,.87,.89)*shine*ao*(.48-.35*roughness);
 return rock;
}
vec3 specimen(int kind,vec2 coord,float lod){
 if(kind==1)return textureLod(amberMap,coord,lod).rgb;
 if(kind==2)return textureLod(malachiteMap,coord,lod).rgb;
 if(kind==3)return textureLod(aquamarineMap,coord,lod).rgb;
 if(kind==4)return textureLod(amethystMap,coord,lod).rgb;
 return textureLod(obsidianMap,coord,lod).rgb;
}
vec2 plateUV(vec2 plane,float vertical,float seed){
 vec2 origin=fract(seed*vec2(11.89,7.61));
 return origin+vec2(plane.x+.56*plane.y,.94*plane.y+vertical);
}
vec3 stoneColor(int kind,vec2 position,float lod,vec3 tint,out float inclusion){
 vec3 map=specimen(kind,position,lod);
 float optical=dot(map,vec3(.27,.62,.11));
 float mean=kind==1?.622:kind==2?.477:kind==3?.619:kind==4?.363:.162;
 float intensity=clamp(optical/mean,.06,2.25);
 inclusion=smoothstep(1.05,2.1,intensity);
 vec3 translucent=mix(tint,vec3(1.),.29*inclusion);
 return translucent*(.18+.68*intensity);
}
void main(){
 vec2 uv=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)/span;
 float x=uv.x,y=uv.y;
 if(x>1.30||y>1.)discard;
 x=unprojectX(uv.x,y,0.);
 float q=terrain(x,y);
 float t=depthAt(q);
 float aa=max(.00000004,length(vec2(dFdx(t),dFdy(t))));
 float baseAA=max(.00000004,length(vec2(dFdx(q),dFdy(q))));
 if(band.z>0.){
   float inset=min(q-band.x,band.y-q)/baseAA;
   float slope=(localRange.y-localRange.x)/max(.00000001,band.y-band.x);
   if(inset>0.)aa=max(.00000004,lens.y*baseAA*pow(max(.000001,slope),smoothstep(0.,5.*dpr,inset)));
   else if(inset> -2.)aa=max(aa,lens.y*baseAA);
 }
 float ax=1./span.x;
 float wall=roof(x),back=roof(x-.20)-.094;
 if(y<wall){
   if(x>.94||y<back)discard;
   float z=clamp((wall-y)/max(.0001,wall-back),0.,1.);
   float u=x-.2*z;

   vec2 plane=vec2(u*.96+.14,.23-z*.34);
   vec3 cap=mineral(plane,.12,0.,1.,max(.0,log2(1430./span.x)))*(.58+.29*u);
   float crack=noise(plane*vec2(6.,4.))+.06*noise(plane*27.)+.018*noise(plane*75.);
   float line=exp(-abs(crack-.49)*166.);
   float silver=smoothstep(.16,.67,u);
   cap*=mix(vec3(.66,.69,.72),vec3(.88,.98,1.09),silver);
   cap+=vec3(.85,.72,.51)*line*(.12+.32*silver);
   cap+=vec3(.67,.78,.95)*.18*exp(-abs(u-.72+z*.06)*16.);
   cap+=vec3(.74,.73,.7)*(.30*exp(-abs(y-wall)*550.)+.085*exp(-abs(y-back)*470.));
   float a=smoothstep(.035,.42,x)*smoothstep(0.,1.4/span.y,y-back);
   pixel=vec4(cap*a,a);return;
 }
 float backT=t;
 float shift=reach;
 vec2 limits=cutRange;
 float moved=x>.74&&shift>0.?unprojectX(uv.x,y,shift):x;
 float frontT=x>.74?horizon(max(.74,moved-shift),y):t;
 float frontAA=max(.00000004,length(vec2(dFdx(frontT),dFdy(frontT))));
 bool current=shift>.00001&&backT>=limits.x&&frontT<=limits.y;
 if(!current&&retreat.z>.00001&&backT>=retreat.x){
   moved=x>.74?unprojectX(uv.x,y,retreat.z):x;
   frontT=x>.74?horizon(max(.74,moved-retreat.z),y):t;
   if(frontT<=retreat.y){shift=retreat.z;limits=retreat.xy;}
   else shift=0.;
 }else if(!current)shift=0.;
 bool surface=shift>0.&&frontT<limits.x;
 if(shift>0.){
   if(current&&!surface)aa=frontAA;
   t=max(frontT,limits.x+min((limits.y-limits.x)*.15,1.2e-7));
   x=moved;
 }
 float f=(t-lens.x)/lens.y;
 if(f>1.){
   vec2 baseUV=vec2(x*.86+.15,.32+(f-1.)*1.9);
   vec3 bedrock=mineral(baseUV,.0,step(.74,x),0.,1.);
   float opacity=(1.-smoothstep(1.,1.22,f))*smoothstep(.012,.39,x)*(1.-smoothstep(.94-ax,.94+ax,x));
   pixel=vec4(bedrock*vec3(.40,.48,.57)*opacity,opacity);return;
 }
 float dist=.94+shift-x;
 if(dist < -ax)discard;
 float crease=x-.74-shift;
 float side=smoothstep(-.002,.002,crease);
 float phase,pitch;int slot;
 vec4 mail=row(clamp(t,lens.x,lens.x+lens.y),phase,pitch,slot);
 float pixels=pitch/aa;
 float visible=mail.w<.5?.23:1.;
 float selected=current?1.:(1.-single)*step(1.5,mail.w)*(1.-step(2.5,mail.w));
 float searched=step(2.5,mail.w);
 float material=floor(mail.y*.5);
 float lengthFactor=mail.y-2.*material;
 float polish=step(.5,material);
 float glass=step(1.5,material);
 int kind=int(mail.z);
 float seed=fract(mail.z);
 float resolved=smoothstep(1.,3.4,pixels/dpr);
 vec3 ink=unpackInk(mail.x);
 float value=.75+.44*seed;
 bool grouped=!(current&&single>.5);
 if(resolved<1.&&mailCount>0&&mail.y>=0.&&!surface&&grouped){
   float pos=float(slot-yearCount)+phase;
   float level=clamp(log2(1.32*dpr/max(pixels,.000001)),0.,log2(float(treeSize)));
   int lower=int(level),upper=min(lower+1,int(log2(float(treeSize))+.5));
   vec4 filtered=mix(bandAt(pos,lower),bandAt(pos,upper),fract(level));
   vec3 averaged=filtered.rgb/(.76+1.08*filtered.w);
   float gray=dot(averaged,vec3(.27,.62,.11));
   averaged=clamp(mix(vec3(gray),averaged,1.+.55*smoothstep(0.,.22,filtered.w)*(1.-filtered.w)),0.,1.);
   ink=mix(averaged,ink,resolved);
   value=mix(1.,value,resolved);
   polish=mix(sqrt(filtered.w),polish,resolved);
   visible=mix(1.,visible,resolved);
   searched*=resolved;
   if(!current)selected*=resolved;
   glass=mix(.32,glass,resolved);
   lengthFactor=mix(.5,lengthFactor,resolved);
 }
 float edgeDistance=min(phase,1.-phase)*pixels;
 if(resolved>0.&&edgeDistance<1.12*dpr&&!surface&&mail.y>=0.){
   int neighbour=slot+(phase<.5?-1:1);
   if(neighbour>=yearCount&&neighbour<yearCount+mailCount){
     vec4 adjacent=recordAt(neighbour);
     float weight=.5*resolved*(1.-smoothstep(0.,1.12*dpr,edgeDistance));
     ink=mix(ink,unpackInk(adjacent.x),weight);
     polish=mix(polish,step(2.,adjacent.y),weight);
     value=mix(value,.75+.44*fract(adjacent.z),weight);
   }
 }
 float u=x-shift;
 float faceX=u+.48*max(0.,u-.74);
 float angle=clamp((x-.18)*1.9,0.,1.);
 mat2 orientation=mat2(.89,-.456,.456,.89);
 vec2 plane=vec2(min(0.,u-.74),max(0.,u-.74));
 float vertical=(1.-phase)*.084;
 vec2 local=plateUV(plane,vertical,seed);
 vec2 coord=orientation*local;
 float lod=clamp(log2(max(1.,.91*mapSize/span.x)),0.,3.);
 float localLod=max(lod,clamp(log2(.084*mapSize/max(1.,pixels)),0.,5.));
 vec3 scan=mineral(coord,polish,side,0.,localLod);
 float crystal=textureLod(heightMap,coord,localLod).r;
 float fine=dot(scan,vec3(.25,.67,.08));
 vec2 striation=vec2(faceX*.98+.17,t*3.9+.08);
 vec3 bed=mineral(orientation*striation,polish,side,0.,lod);
 float broad=smoothstep(5.,56.,pixels);
 float mineralValue=mix(dot(bed,vec3(.25,.65,.10)),fine,.09*resolved+.82*broad);
 mineralValue=mix(.31,mineralValue,.74+.26*broad);
 vec4 spill=recordAt(slot+mailCount);
 vec3 gem=clamp(mix(vec3(dot(ink,vec3(.27,.62,.11))),ink,1.24),vec3(.065),vec3(1.));
 vec3 reflection=clamp(1.8*spill.rgb-vec3(dot(spill.rgb,vec3(.27,.62,.11))*.80),vec3(.06),vec3(1.));
 float reflected=spill.a*(1.-polish)*resolved*(.46-.31*broad);
 vec3 tone=mix(gem,reflection,.78*reflected);
 float specimenWeight=kind==0?0.:smoothstep(.85,4.6,pixels/dpr);
 float inclusion=0.;
 if(specimenWeight>0.&&!surface){
   vec3 cut=stoneColor(kind,local,localLod,gem,inclusion);
   float guard=smoothstep(.0,.84*dpr,edgeDistance);
   tone=mix(tone,cut,specimenWeight*mix(.45,.94,guard));
 }
 float strata=t*35.;
 float cluster=noise(vec2(faceX*2.4,strata))*.65+noise(vec2(faceX*5.,strata*3.))*.35;
 float detail=seed*160.+(1.-phase)*1.1;
 float grainCloud=noise(vec2(faceX*3.1,detail));
 float cloud=mix(cluster,grainCloud,.73*broad);
 float ribbon=mix(noise(vec2(faceX*2.6+cluster*.4,strata*4.7+.7*cluster)),
     noise(vec2(faceX*2.+grainCloud,detail*4.)),broad);
 float fracture=abs(noise(vec2(faceX*10.+grainCloud*.6,detail*1.6))-.47);
 float fleck=smoothstep(.39,.80,mineralValue);
 float bandLight=smoothstep(.39,.62,ribbon);
 float edge=exp(-abs(phase-.945)*clamp(pixels*1.15,3.,120.));
 float lamella=abs((phase-.15-.14*grainCloud)*5.);
 float glimmer=exp(-lamella*lamella*11.)*broad;
 float depth=min(phase,1.-phase);
 float joint=exp(-depth*clamp(pixels*.8,2.,70.));
 float key=pow(max(0.,1.-abs(u-.565+.13*(cloud-.5))*2.),3.);
 float glint=exp(-abs(crease)*120.);
 float bevel=exp(-abs(crease)*36.);
 float grain=clamp((mineralValue-.22)*1.14,-.21,.65);
 float contrast=.63+.43*cloud+.25*(bandLight-.5)+.2*key;
 float energy=(.43+.40*polish+.21*reflected)*contrast;
 energy=mix(energy,(kind==5?.63:.83)*(.8+.15*polish+.12*key),specimenWeight);
 float pool=mix(.45,.15+.85*pow(1.-depth*1.7,2.),resolved);
 vec3 quartz=mix(tone,vec3(.96,.94,.91),.25);
 vec3 stone=tone*(energy+grain*.61)*(.63+.39*angle)*value;
 stone*=.80+.32*pool+.10*lengthFactor;
 stone+=quartz*(.06+.13*reflected)*key*(.52+cloud);
 stone*=1.-.38*joint*resolved;
 stone+=quartz*edge*(.10+.05*polish)*resolved;
 stone+=mix(tone,vec3(1.),.24)*glimmer*(.15+.19*cloud);
 stone+=quartz*max(0.,ribbon-.54)*(.20+.33*reflected);
 stone+=quartz*exp(-abs(phase-.55)*6.)*broad*.075;
 stone+=quartz*pow(max(0.,1.-fracture*35.),2.)*(.07+.13*glass)*broad*(1.-specimenWeight);
 stone+=vec3(.94,.82,.64)*fleck*(.075+.10*glass);
 float sheetLod=clamp(log2(160./max(1.,pixels)),lod,6.);
 vec2 laminaUV=vec2(.045+.86*faceX,clamp(1.-phase,.004,.996));
 float relief=textureLod(laminaMap,laminaUV,sheetLod).r;
 stone*=1.+resolved*(relief-.49)*.86;
 if(shift>0.&&!surface&&grouped){
   float height=max(1.e-8,limits.y-limits.x);
   float rowY=clamp((t-limits.x)/height,.004,.996);
   float rimLod=clamp(log2(160.*aa/height),lod,5.);
   float shell=textureLod(laminaMap,vec2(laminaUV.x,rowY),rimLod).r;
   stone*=1.+(shell-.49)*smoothstep(0.,.055,shift)*.98;
 }
 stone*=1.-side*(.29+.12*cloud);
 stone+=quartz*bevel*(.09+.24*cloud)*(.42+mineralValue);
 stone+=vec3(.97,.94,.86)*glint*(.092+.29*mineralValue+.055*polish);
 stone+=quartz*exp(-abs(dist)*255.)*(.14+.18*mix(.45,crystal,resolved));
 stone+=vec3(.80,.86,.93)*exp(-abs(y-wall)*520.)*.23;
 float diff=min(abs(t-cutRange.x),abs(t-cutRange.y))/aa;
 float rim=1.-smoothstep(.0,1.2*dpr,diff);
 float cavity=exp(-diff/(5.*dpr));
 float lit=opening*selected;
 float highlight=exp(-pow(abs(crease+.092+.18*shift+.027*(cloud-.5))*13.,2.));
 stone+=vec3(.98,.94,.89)*specimenWeight*(.035+.105*inclusion)*highlight*(.5+.55*glass+.24*lit);
 if(surface){
   float top=current?ledgeTop.x:ledgeTop.y;
   float z=clamp((top-y)/.094,0.,1.);
   float fromWall=uv.x-.74-driftAt(top)-z*.20;
   float across=clamp(fromWall/shift,0.,1.);
   vec2 facetUV=plateUV(vec2(fromWall-shift,z*.20),vertical,seed);
   float capLod=max(lod,log2(mapSize*.20/(.094*span.y)));
   vec3 cap=mineral(orientation*facetUV,polish,0.,1.,capLod);
   float book=abs(across-.5)*2.;
   float rimLight=pow(book,14.);
   float streak=(z-.64+across*.28)*4.;
   float soft=exp(-streak*streak);
   float fractureLine=abs(noise(facetUV*vec2(20.,8.))-.5);
   vec3 lattice=cap*(.32+.19*glass)+tone*(.22+.23*soft);
   if(kind>0){
     vec3 polished=stoneColor(kind,facetUV,capLod,gem,inclusion);
     lattice=polished*(.71+.24*soft+.29*cap.g)+cap*.14;
     lattice+=vec3(.93,.97,1.)*(.05+.24*inclusion)*soft;
   }
   float bevelLight=textureLod(laminaMap,vec2(.07+.86*z,1.-across),lod).r;
   stone=lattice*(.49+.73*bevelLight);
   stone+=quartz*max(0.,1.-fractureLine*42.)*.12;
   stone*=.15+.85*smoothstep(0.,.54,across);
   stone+=quartz*(.07*soft+.16*rimLight);
   stone+=quartz*.10*exp(-abs(across-.91)*80.);
   stone+=vec3(.88,.94,.99)*.47*exp(-abs(z-.07)*17.)*pow(across,5.);
   stone+=vec3(.92,.89,.83)*pow(across,29.)*.38;
   stone+=quartz*pow(abs(z-.5)*2.,25.)*.22;
 }
 stone*=1.-.74*cavity*opening*(1.-selected);
 if(shift==0.&&reach>.0&&t>cutRange.y){
   float gap=(t-cutRange.y)/(aa*dpr);
   stone*=1.-.47*opening*smoothstep(.33,.79,x)*exp(-gap/(6.+124.*reach));
 }
 stone*=1.+lit*(.09+.09*side);
 if(!surface)stone+=mix(vec3(.84,.87,.9),ink,.32)*rim*opening*(1.-single)*.28;
 stone+=ink*(.23*lit*glint+.29*searched);
 if(!surface)stone=mix(stone,stone*.45+gem*.39+quartz*.2*rim,lit*single);
 stone*=visible;
 float peak=max(stone.r,max(stone.g,stone.b));
 if(peak>.64)stone*=(1.-.36*exp(-2.778*(peak-.64)))/peak;
 if(mailCount>0&&mail.y>=0.&&resolved<1.&&grouped&&!surface){
   vec4 guide=recordAt(slot+mailCount*2+treeSize*2);
   float spacing=guide.z*pixels/dpr;
   float distancePx=abs(float(slot-yearCount)+phase-guide.x)*pixels/dpr;
   float thin=(1.-smoothstep(.27,.91,distancePx))*smoothstep(1.5,3.6,spacing);
   vec3 guideColor=unpackInk(guide.y);
   stone=mix(stone,guideColor*(.88-.19*side),guide.w*thin*(1.-resolved)*.86);
 }

 float fade=smoothstep(-.11,.37,x);
 float alpha=(1.-smoothstep(-ax,ax,-dist))*mix(.3,1.,fade);
 stone*=.055+.945*fade;
 pixel=vec4(clamp(stone,.0,1.)*alpha,alpha);
}
