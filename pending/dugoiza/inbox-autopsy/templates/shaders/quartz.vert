#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=3) in vec4 bevelGeometry;
uniform vec2 viewport,center,turn;
uniform float scale,waveAmplitude;
out vec3 p,n,eye;
void main(){
 p=position;
 p.y=position.y*.008+.004*(bevelGeometry.x+bevelGeometry.y);
 vec3 local=p;
 float u=(.825-p.x)/1.65;
 local.y+=waveAmplitude*u*u*(.86+.2*p.z);
 float du=-waveAmplitude*2.*u*(.86+.2*p.z)/1.65;
 float dv=waveAmplitude*u*u*.2;
 n=normalize(vec3(normal.x-normal.y*du,normal.y,normal.z-normal.y*dv));
 float c=cos(turn.x),s=sin(turn.x),t=sin(turn.y),k=cos(turn.y);
 float z=c*p.z-s*p.x;
 vec3 view=vec3(c*p.x+s*p.z,k*local.y-t*z,t*local.y+k*z);
 float w=11.-view.z;
 vec2 xy=center/viewport*2.-1.;
 xy.y=-xy.y;
 gl_Position=vec4(xy*w+view.xy*22.*scale/viewport,-view.z*.13*w,w);
 eye=vec3(-s*k,t,c*k)*11.-local;
}
