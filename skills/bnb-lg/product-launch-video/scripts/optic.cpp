// Self-contained CPU rasterizer. Three-dimensional, twisting set of polished ribbons.
// No external frames, textures, or online renderer. Coordinates are in object space.
#include <cmath>
#include <vector>
#include <algorithm>
#include <cstring>
#include <cstdint>
using namespace std;
namespace {
constexpr float tau=6.28318530718f;
struct V {
 float x,y,z;
 V operator+(V b) const {return {x+b.x,y+b.y,z+b.z};}
 V operator-(V b) const {return {x-b.x,y-b.y,z-b.z};}
 V operator*(float s) const {return {x*s,y*s,z*s};}
 V unit() const {return *this*(1.f/sqrtf(x*x+y*y+z*z+1e-24f));}
 V cross(V b) const {return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
};
float sq(float x){return x*x;}
float clamp1(float x){return min(1.f,max(0.f,x));}
float light(float d,float width){float u=d/width;return 1/(1+u*u);}
float shape(float v){return copysignf(powf(fabsf(v),.54f),v);}
struct Vert { V p,n; float u,v; };
struct Pixel {float z;V n;float u,v,w;};
struct Studio{
 float t,tilt,rot,spin,cx,cy,r,ca,sa,cb,sb,cc,sc;
 V paint; int width,height; vector<Pixel> Z;
 V orient(V p){
   V q={p.x,ca*p.y-sa*p.z,ca*p.z+sa*p.y};
   V b={cb*q.x+sb*q.z,q.y,-sb*q.x+cb*q.z};
   return {cc*b.x-sc*b.y,sc*b.x+cc*b.y,b.z};
 }
 V pos(float u,float v,int strand){
   float a=1.5f*u+spin;
   // Half-integer twist joins mirrored levels at the seam.
   float h=strand*.070f+.030f*shape(sinf(v));
   float w=(.292f-.009f*strand*strand)*shape(cosf(v));
   float radius=1.f+w*cosf(a)-h*sinf(a);
   float z=w*sinf(a)+h*cosf(a)+.088f*sinf(3*u+spin*2);
   return orient({radius*cosf(u),radius*sinf(u),z});
 }
 void tri(Vert A,Vert B,Vert C,float k){
  V a=A.p,b=B.p-a,c=C.p-a;
  float det=b.x*c.y-b.y*c.x;
  if(fabs(det)<1e-6f)return;
  int x0=max(0,(int)ceil(min({a.x,B.p.x,C.p.x}))),x1=min(width-1,(int)floor(max({a.x,B.p.x,C.p.x})));
  int y0=max(0,(int)ceil(min({a.y,B.p.y,C.p.y}))),y1=min(height-1,(int)floor(max({a.y,B.p.y,C.p.y})));
  if(x1<x0||y1<y0)return;
  float inv=1/det;
  for(int y=y0;y<=y1;y++){
   Pixel *row=&Z[y*width];
   for(int x=x0;x<=x1;x++){
    float u=((x-a.x)*c.y-(y-a.y)*c.x)*inv,v=((y-a.y)*b.x-(x-a.x)*b.y)*inv,w=1-u-v;
    if(u<-.0001f||v<-.0001f||w<-.0001f)continue;
    float z=a.z+u*b.z+v*c.z;
    if(z<=row[x].z)continue;
    row[x]={z,A.n*w+B.n*u+C.n*v,A.u*w+B.u*u+C.u*v,A.v*w+B.v*u+C.v*v,k};
   }
  }
 }
 void surface(int strand){
  const int U=480,M=48;
  Vert last[M+1],line[M+1];
  for(int i=0;i<=U;i++){
   float u=tau*i/U;
   for(int j=0;j<=M;j++){
    float v=tau*j/M;
    V q=pos(u,v,strand);
    V n=(pos(u+.001f,v,strand)-pos(u-.001f,v,strand)).cross(pos(u,v+.001f,strand)-pos(u,v-.001f,strand)).unit();
    float D=6.8f/(6.8f-q.z);
    line[j]={{cx+r*q.x*D,cy+r*q.y*D,2+q.z},n,u,v};
   }
   if(i)for(int j=0;j<M;j++){
    tri(last[j],line[j],line[j+1],strand);
    tri(last[j],line[j+1],last[j+1],strand);
   }
   memcpy(last,line,sizeof(last));
  }
 }
 V shade(Pixel p,float x,float y){
   V n=p.n.unit();
   V E=V{(cx-x)/r,(cy-y)/r,6.8f}.unit();
   float dot=n.x*E.x+n.y*E.y+n.z*E.z;
   if(dot<0){n=n*-1;dot=-dot;}
   V ref=n*(2*dot)-E;
   float a=p.u*3+spin*2, w=cosf(p.v)*cosf(p.u*1.5f+spin),q=ref.y-.32f*ref.x+.23f*ref.z;
   float l=ref.x+.56f*ref.z+.16f*ref.y;
   float fres=sq(1-dot);
   float m=ref.z*.55f+ref.y*.40f+.24f*sinf(a)+.05f*p.w*sinf(p.u*1.5f+spin);
   float rim=light(1-fabs(w),.012f);
   float scatter=.40f+.60f*clamp1(.65f-.46f*sinf(a+.4f)-.2f*ref.x);
   float streak=light(sinf(2*p.u+t*1.7f+.3f*w+.6f),.27f);
   float base=(.11f+.42f*clamp1(.42f-m)+.48f*light(m+.38f,.21f)+.6f*light(m-.34f,.09f));
   float glow=light(m-.18f,.04f)+.44f*light(w+.8f,.10f)+.42f*light(w-.92f,.06f);
   float ruby=base*scatter+.16f*fres+glow*.48f+.35f*rim+.43f*streak;
   ruby*=.60f+.42f*clamp1((p.z-1.2f)*.68f+.19f)+.065f*p.w*sinf(p.u*1.5f+spin);
   float key=(.53f*light(q+.50f,.08f)+.95f*light(q+.52f,.008f)+.46f*light(q+.24f,.02f))*clamp1(.57f-ref.x*1.4f);
   float spec=key + light(l-.72f,.037f)*.92f*clamp1(.55f-ref.y)+light(l+.23f,.017f)*.46f*clamp1(.6f+ref.y);
   spec+=.24f*light(ref.z+.62f,.13f)+.47f*light(q-.72f,.023f)*clamp1(.54f+ref.x);
   spec+=.84f*powf(fres,2.f)+.42f*light(w-.98f,.008f)*scatter+.06f*light(w+.31f,.008f);
   spec*=.32f+.67f*scatter+.65f*streak;
   ruby=powf(ruby,1.25f)*.93f;spec=powf(spec,1.6f)*.91f;float r0=clamp1(ruby), tint=.033f*sq(r0)+.23f*clamp1(ruby-1.f);
   return {clamp1(paint.x*ruby+tint+spec*1.08f),clamp1(paint.y*ruby+tint+spec),clamp1(paint.z*ruby+tint+spec*1.02f)};
 }
 void render(unsigned char* out,int aa){
  ca=cosf(tilt);sa=sinf(tilt);cb=cosf(rot);sb=sinf(rot);cc=cosf(.20f*sinf(t*.6f));sc=sinf(.20f*sinf(t*.6f));
  Z.resize(width*height);
  for(int s=-2;s<=2;s++)surface(s);
  for(int y=0;y<height;y+=aa)for(int x=0;x<width;x+=aa){
   V color={0,0,0};int count=0;
   for(int j=0;j<aa;j++)for(int i=0;i<aa;i++){
    Pixel &p=Z[(y+j)*width+x+i];
    if(p.z>0){color=color+shade(p,x+i,y+j);count++;}
   }
   if(count>0){
    float v=255.f/count;
    out[0]=int(color.x*v+.5f);out[1]=int(color.y*v+.5f);out[2]=int(color.z*v+.5f);out[3]=255*count/(aa*aa);
   }else memset(out,0,4);
   out+=4;
  }
 }
};
}
extern "C" void optic(uint8_t* out,int w,int h,int aa,float t,float cx,float cy,float r,float tilt,float rot,float spin,int rgb){
 Studio a={t,tilt,rot,spin,cx*aa,cy*aa,r*aa};
 float cr=(rgb>>16)&255,cg=(rgb>>8)&255,cb=rgb&255;
 float peak=std::max({1.f,cr,cg,cb});
 a.paint={powf(cr/peak,1.43f),powf(cg/peak,1.43f),powf(cb/peak,1.43f)};
 a.width=w*aa;a.height=h*aa;a.render(out,aa);
}
