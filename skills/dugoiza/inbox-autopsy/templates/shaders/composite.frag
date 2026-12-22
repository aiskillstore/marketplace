#version 300 es
precision highp float;
uniform sampler2D source, nearGlow, farGlow;
uniform vec2 size;
out vec4 pixel;
void main(){
 vec2 uv=gl_FragCoord.xy/size;
 vec4 core=texture(source,uv);
 vec3 glow=.065*texture(nearGlow,uv).rgb+.028*texture(farGlow,uv).rgb;
 pixel=vec4(core.rgb+glow,min(1.,core.a+max(glow.r,max(glow.g,glow.b))));
}
