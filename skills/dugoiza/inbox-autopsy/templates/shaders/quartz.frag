#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec3 p,n,eye;
out vec4 result;
uniform vec3 ink;
uniform float seed;
float hash(vec3 v){v=fract(v*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
float noise3(vec3 x){
 vec3 i=floor(x),u=fract(x);u=u*u*(3.-2.*u);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),u.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),u.x),u.y),
 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),u.x),mix(hash(i+vec3(0,1,1)),hash(i+1.),u.x),u.y),u.z);
}
void main(){
 vec3 N=normalize(n),V=normalize(eye);
 float cosI=abs(dot(N,V)),fres=.045+.955*pow(1.-cosI,5.);

   vec3 tint=ink;
   float border=min(.825-abs(p.x),.69-abs(p.z));
   float aa=max(fwidth(border),.001);
   float filament=1.-smoothstep(.002,.002+aa,abs(border-.031));
   float inset=exp(-abs(border-.052)*190.);
   float side=1.-smoothstep(.12,.77,abs(N.y));
   float rim=1.-smoothstep(.003,.008+aa,border);
   vec3 R=reflect(-V,N);
   float field=p.x*.98+p.z*.51+.31*R.x-.19*R.y;
   float sweep=pow(.5+.5*cos(4.2*field-1.8),9.);
   float gleam=exp(-abs(field+.56)*19.);
   float fiber=noise3(vec3(p.x*4.,seed*13.,p.z*6.));
   float current=3.4*p.z+1.6*sin(2.3*p.x-.76*p.z)+.6*R.x;
   vec3 prism=.5+.5*cos(3.6*field+vec3(0.,1.33,3.10));
   float caustic=pow(.5+.5*cos(current*1.7+1.5),19.);
   float glint=pow(.5+.5*cos(12.*field+1.4*R.z),19.);
   float pattern=pow(.5+.5*sin(current*34.+seed*4.),6.)*(1.-smoothstep(.6,3.2,fwidth(current)*34.));
   float lip=max(side,.68*filament+.27*inset+.47*rim);
   vec2 uv=abs(p.xz)/vec2(.825,.69);
   float flap=p.z/.69-.23+1.12*uv.x;
   float fold=p.z/.69+.44-1.46*uv.x;
   float seam=1.-smoothstep(.004,.006+fwidth(flap),abs(flap));
   seam+=.52*(1.-smoothstep(.002,.005+fwidth(fold),abs(fold)))*smoothstep(.0,.04,flap);
   seam*=smoothstep(.032,.058,border);
   float flapLight=.5+.5*tanh(flap*12.);
   float alpha=clamp(.44+.15*fiber+.17*sweep+.25*fres+.39*lip+.15*seam,0.,1.);
   vec3 shade=tint*(.22+.10*fiber+.31*sweep+.12*caustic+.086*pattern+.56*lip+.10*flapLight);
   shade+=vec3(.98,.97,.94)*(.09*fres+.20*gleam+.11*filament+.14*glint*lip+.13*rim+.51*seam);
   shade+=prism*(.095+.23*sweep+.18*lip)*(.33+.67*fiber);
   shade+=tint*tint*(.13+.14*max(0.,N.y)+.18*fres);
   vec3 chroma=.5+.5*cos(10.*field+vec3(.12,2.22,4.32)+border*89.);
   shade+=chroma*(.16*sweep+.48*lip+.12*inset+.26*seam);
   shade+=vec3(.78,.91,1.)*pow(.5+.5*cos(field*6.3+.77),21.)*.16;
   result=vec4(shade*alpha,alpha);
}
