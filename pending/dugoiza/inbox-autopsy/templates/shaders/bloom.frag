#version 300 es
precision highp float;
uniform sampler2D source;
uniform vec2 size;
uniform int extract;
out vec4 pixel;
void main(){
 vec2 uv=gl_FragCoord.xy/size;
 vec3 light=vec3(0);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec3 c=texture(source,uv+vec2(x,y)*1.7/size).rgb;
  light+=(extract==1?max(c-vec3(.32),vec3(0.)):c)*float((2-abs(x))*(2-abs(y)))/16.;
 }
 pixel=vec4(light,1);
}
