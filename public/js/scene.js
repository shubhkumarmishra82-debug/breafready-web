// The 3D swarm behind the front page and the sign-in pages.
// The particle engine comes from Shubh's own GMS portfolio, made before this hackathon.
// New here: the three shapes, and glass that is drawn inside the scene, so it really bends the light behind it.
//
// All positions depend only on the scroll position P, so scrolling back plays everything in reverse.
"use strict";
{
// A scene: shape, place on the screen (0 middle, 1 right, -1 left), turn over time
const PAGES = {
  intro: [
    [() => art(bubble, 6.6, (x,y) => .1*Math.cos(x)), 0, (t,w) => [-.05, w*.8]],
    [() => jobs, 1, (t,w) => [.38, t*.16]],
    [() => art(sheet, 5.4, (x,y) => .3*Math.cos(x*.8)-.2), 0, (t,w) => [-.1, w]]],
  account: [
    [() => art(bubble, 6.9, (x,y) => .1*Math.cos(x)), -.26, (t,w) => [.04, w*.6+.1]],
    [() => jobs, 1, (t,w) => [.38, t*.16]]]};
const PAGE = document.body.dataset.scene, SCENES = PAGES[PAGE], S = SCENES.length;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const phone = Math.min(innerWidth, innerHeight) < 600;
const N = phone ? 15000 : 36000, DUST = phone ? 1200 : 3000, TW = 256;
const R = Math.random, TAU = Math.PI*2;
const clamp = (x,a,b) => Math.min(b, Math.max(a, x));
const smooth = (a,b,x) => { x = clamp((x-a)/(b-a),0,1); return x*x*(3-2*x); };

/* ---------- captions ---------- */
const track = document.querySelector('.track'), caps = [...document.querySelectorAll('.cap')];
let skipped = false;
const span = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
document.getElementById('skip')?.addEventListener('click', e => { e.preventDefault(); scrollTo({top: span(), behavior: calm ? 'auto' : 'smooth'}); skipped = true; });
function captions(P) {
  if (skipped && P > caps.length-1.2) { skipped = false; setTimeout(() => document.getElementById('enter').focus({preventScroll:true}), 50); }
  caps.forEach((c,i) => {
    const o = 1 - smooth(.2,.42,Math.abs(P-i));
    c.style.opacity = o; c.style.visibility = o > .01 ? 'visible' : 'hidden';
    c.style.translate = '0 '+((i-P)*90).toFixed(1)+'px';
  });
}

/* ---------- shapes: each returns [x,y,z,tone], tone 0 white, 1 red ---------- */
// Two jobs hidden in the same words: one small box, and a block of 27.
function jobs() {
  const box = (h) => { const q = [R()*2-1,R()*2-1,R()*2-1], e = R()*3|0; for (let i=0;i<3;i++) if (i!==e) q[i] = Math.sign(q[i]); return q.map(v => v*h); };
  const k = R();
  if (k < .13) { const c = box(.3); return [c[0]-1.75, c[1]-.2, c[2]+.9, 0]; }
  if (k < .2) { const t = R(); return [-1.35+t*.75, -.2+Math.sin(t*3.14)*.3+(R()-.5)*.03, .85-t*.3+(R()-.5)*.03, 0]; }
  const c = box(.3), g = () => ((R()*3|0)-1)*.78;
  return [c[0]+g()+.75, c[1]+g(), c[2]+g()-.3, 1];
}
// Line art on a canvas turned into points: opacity sets how dense, red stays red.
function art(draw, height, depth) {
  const n = 900, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d', {willReadFrequently:true}); g.translate(n/2,n/2); g.lineJoin = g.lineCap = 'round'; draw(g);
  const d = g.getImageData(0,0,n,n).data, list = [];
  for (let i=0;i<n*n;i++) { const a = d[i*4+3]; if (a > 12 && R() < a/255) list.push(i); }
  return () => { const i = list[R()*list.length|0], x = ((i%n+R())/n-.5)*height, y = -((i/n|0)+R())/n*height+height/2; return [x, y, depth(x,y)+(R()-.5)*.09, d[i*4] > d[i*4+1]*1.8 ? 1 : 0]; };
}
const RED = '#ff2030', WHITE = '#fff';
const font = (g,px) => { g.font = `900 ${px}px Archivo, Impact, sans-serif`; };
function bubble(g) {                              // the visitor's idea
  g.lineWidth = 7; g.strokeStyle = WHITE;
  g.beginPath(); g.roundRect(-410,-240,820,430,70); g.stroke();
  g.globalCompositeOperation = 'destination-out'; g.fillRect(-300,180,120,20); g.globalCompositeOperation = 'source-over';
  g.beginPath(); g.moveTo(-300,190); g.lineTo(-330,300); g.lineTo(-180,190); g.stroke();
  g.textBaseline = 'middle'; font(g,86);
  [[['I want a',0]],[['website',1],[' for',0]],[['my shop',1]]].forEach((line,i) => {
    let x = -345; for (const [word,red] of line) { g.fillStyle = red ? RED : WHITE; g.globalAlpha = red ? 1 : .8; g.fillText(word,x,-145+i*122); x += g.measureText(word).width; }
  });
}
function sheet(g) {                               // the finished brief
  g.lineWidth = 7; g.strokeStyle = WHITE;
  g.beginPath(); g.moveTo(-270,-400); g.lineTo(170,-400); g.lineTo(270,-300); g.lineTo(270,400); g.lineTo(-270,400); g.closePath(); g.stroke();
  g.beginPath(); g.moveTo(170,-400); g.lineTo(170,-300); g.lineTo(270,-300); g.stroke();
  g.fillStyle = WHITE; font(g,64); g.fillText('BRIEF',-205,-285);
  [180,230,150,210,120].forEach((w,i) => {
    const y = -190+i*112, last = i === 4; g.strokeStyle = g.fillStyle = last ? RED : WHITE;
    g.lineWidth = 15; g.beginPath();
    if (last) g.strokeRect(-200,y-24,48,48); else { g.moveTo(-205,y); g.lineTo(-183,y+24); g.lineTo(-143,y-28); g.stroke(); }
    g.globalAlpha = .75; g.beginPath(); g.roundRect(-95,y-12,w+70,24,12); g.fill(); g.globalAlpha = 1;
  });
}

/* ---------- shaders ---------- */
const PART = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uT,uX; uniform float uP,uLag,uTime,uAsp,uFoc,uH,uScale,uPhone,uBirth;
uniform vec3 uCam; uniform vec2 uM; uniform vec3 uK; uniform int uN,uRows;
layout(location=0) in vec2 q; out vec2 vL; out vec3 vC; out float vLen,vS;
float h(float n){return fract(sin(n*12.9898)*43758.5453);}
vec4 shp(int s,int id){
  vec4 a=texelFetch(uT,ivec2(id%${TW},id/${TW}+s*uRows),0);
  vec4 X3=texelFetch(uX,ivec2(3,s),0);
  // Rotation and offset come from a texture. As uniform arrays, Direct3D on
  // Windows picked the wrong scene's rotation for the shape being morphed into.
  mat3 R=mat3(texelFetch(uX,ivec2(0,s),0).xyz,texelFetch(uX,ivec2(1,s),0).xyz,texelFetch(uX,ivec2(2,s),0).xyz);
  a.xyz=R*a.xyz*uScale+X3.xyz; return a;}
vec4 at(float P,int id){
  float s=clamp(P,0.,${S-1}.-.0001),i=floor(s),f=s-i,n=float(id);
  float t=clamp((f-.2-.2*h(n))/.4,0.,1.); t=t*t*(3.-2.*t);
  vec4 a=shp(int(i),id),b=shp(int(i)+1,id),m=mix(a,b,t);
  float k=sin(t*3.14159); vec3 r=vec3(h(n+1.),h(n+2.),h(n+3.))*2.-1.;
  float an=k*1.3*(h(n+4.)*.6+.7); mat2 w=mat2(cos(an),-sin(an),sin(an),cos(an)); 
  m.xy=w*m.xy; m.xyz+=k*(r*1.5+vec3(sin(m.y*2.+n*.001),cos(m.x*2.),sin(m.x+m.y))*.55);
  // Arriving on or leaving the page: the swarm flies in from, or out past, the camera.
  float g=clamp(uBirth*1.5-h(n+9.)*.5,0.,1.); g=g*g; m.xyz=mix(m.xyz,normalize(r+.001)*vec3(7.,5.,9.)*(.6+h(n+3.)),g); return m;}
vec4 proj(vec3 p){p-=uCam;float w=max(-p.z,.05);return vec4(p.x*uFoc/uAsp/w,p.y*uFoc/w,w,0.);}
void main(){
  int id=gl_InstanceID; float n=float(id); vec4 A,B; float dust=0.;
  if(id>=uN){ // starfield tunnel the camera flies down
    dust=1.; float z=mod(h(n)*46.+uP*17.+uTime*.25,46.)-38.; float a=h(n+.5)*6.2832,r=1.6+h(n+.7)*11.;
    A=vec4(cos(a)*r,sin(a)*r,z,h(n+.9)<.16?1.:0.); B=A; B.z-=uLag*17.;
  } else {A=at(uP,id);B=at(uP-uLag,id);}
  vec4 a=proj(A.xyz),b=proj(B.xyz);
  if(dust<.5){ // the swarm gives way to the pointer, and to a click
    vec2 d=(a.xy-uM)*vec2(uAsp,1.); float L=length(d)+1e-4; float f=.2*exp(-L*L*14.);
    vec2 e=(a.xy-uK.xy)*vec2(uAsp,1.); float M=length(e)+1e-4,x=(M-uK.z*1.5)*5.; float g=.24*exp(-x*x)*max(0.,1.-uK.z);
    vec2 o=(d/L*f+e/M*g)/vec2(uAsp,1.); a.xy+=o; b.xy+=o; }
  vec2 px=vec2(uAsp,1.)*uH*.5; vec2 ha=a.xy*px,hb=b.xy*px; vec2 dv=ha-hb; float len=min(length(dv),uH*.22);
  vec2 dir=length(dv)>.01?normalize(dv):vec2(1.,0.); hb=ha-dir*len;
  float base=uH*.0052*(.55+h(n+6.)*.9)*(1.+uPhone*.25)/a.z*2.6*(dust>.5?.8:A.w<0.?.72:1.);
  base=max(base,.75); float blur=min(abs(a.z-7.5),5.)*uH*.00022*(dust>.5?.6:1.); float s=base+blur;
  vec2 per=vec2(-dir.y,dir.x); vec2 pos=mix(hb,ha,q.x*.5+.5)+dir*q.x*s+per*q.y*s;
  vL=vec2((q.x*.5+.5)*len+q.x*s,q.y*s); vLen=len; vS=s;
  float ff=fract(clamp(uP,0.,${S-1.001})),mid=smoothstep(.2,.42,ff)*smoothstep(.84,.6,ff);
  float e=(base*base)/(s*(s+len*.3))*(dust>.5?1.:mix(1.,h(n+8.)<.12?1.7:.11,mid));
  float tw=.65+.35*sin(uTime*2.+h(n)*40.); float red=clamp(A.w,0.,1.);
  if(A.w>1.5) tw=step(.35,fract(uTime*.9+h(floor(A.y*3.)+floor(A.x*5.))))*2.+.25;
  if(A.w<0.) tw=-A.w*1.25;
  vC=mix(vec3(.92,.89,.9),vec3(1.7,.1,.17),red)*e*tw*(dust>.5?1.5:.8)*smoothstep(.3,1.4,a.z);
  gl_Position=vec4(pos/px,0.,1.);}`;
const DOT = `#version 300 es
precision highp float; in vec2 vL; in vec3 vC; in float vLen,vS; out vec4 o;
void main(){float x=vL.x-clamp(vL.x,0.,vLen),d=length(vec2(x,vL.y))/vS;float a=smoothstep(1.,.15,d);o=vec4(vC*a,1.);}`;
const QUAD = `#version 300 es
layout(location=0) in vec2 q; out vec2 u; void main(){u=q*.5+.5;gl_Position=vec4(q,0.,1.);}`;
const BLUR = `#version 300 es
precision highp float; uniform sampler2D uA; uniform vec2 uD; in vec2 u; out vec4 o;
void main(){vec3 c=texture(uA,u).rgb*.227;
c+=(texture(uA,u+uD*1.385).rgb+texture(uA,u-uD*1.385).rgb)*.316;c+=(texture(uA,u+uD*3.23).rgb+texture(uA,u-uD*3.23).rgb)*.0703;o=vec4(c,1.);}`;
// Puts the picture together, then lays the glass over it. The glass is a thick slab with a round edge:
// the flat middle shows a softened view, the curved edge bends it and splits its colours, and the rim catches light.
const COMP = `#version 300 es
precision highp float; uniform sampler2D uA,uB,uC; uniform float uTime,uV,uGlow,uDpr; uniform vec2 uRes,uSun; uniform vec4 uG[2]; uniform vec2 uO[2]; in vec2 u; out vec4 o;
float box(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec3 light(vec2 p){return (texture(uB,p).rgb*.5+texture(uC,p).rgb*.6)*uGlow;}
vec3 tone(vec3 c){return 1.-exp(-c*1.35);}
void main(){vec2 d=u-.5,s=d*(.0012+uV*.012);
vec3 c=tone(vec3(texture(uA,u+s).r,texture(uA,u).g,texture(uA,u-s).b)+light(u))*(1.-dot(d,d)*.7);
for(int i=0;i<2;i++){ float on=uO[i].y; if(on<.01)continue;
  vec2 h=uG[i].zw,p=u*uRes-uG[i].xy; float r=uO[i].x,e=box(p,h,r);
  if(e>0.){c*=1.-on*.5*exp(-e/(34.*uDpr));continue;}
  vec2 n=normalize(vec2(box(p+vec2(1,0),h,r)-box(p-vec2(1,0),h,r),box(p+vec2(0,1),h,r)-box(p-vec2(0,1),h,r))+1e-5);
  float B=min(30.*uDpr,min(h.x,h.y)*.7),t=clamp(1.+e/B,0.,1.),bend=t*t*t;
  vec2 k=-n*bend*B*3.1-p*.06; vec3 g;
  g.r=texture(uA,u+k*.86/uRes).r;g.g=texture(uA,u+k/uRes).g;g.b=texture(uA,u+k*1.14/uRes).b;
  vec3 soft=texture(uB,u+k/uRes).rgb*1.5+texture(uC,u+k/uRes).rgb*.7;
  g=tone(mix(soft,g+light(u+k/uRes),.09+.91*smoothstep(.2,.85,t)))*mix(.5,1.15,bend)+.022;
  vec2 L=normalize(uSun-p/uRes.y+1e-4);
  float lit=pow(max(dot(n,L),0.),2.5),back=pow(max(dot(n,-L),0.),4.);
  float line=smoothstep(2.2*uDpr,0.,abs(e+1.2*uDpr));
  g+=line*(.22+lit*1.1+back*.55)+bend*bend*(.03+lit*.28+back*.14);
  g+=.035*smoothstep(.0,1.,(p.y/h.y)*.5+.5);
  c=mix(c,g,on*smoothstep(0.,1.2,-e)); }
c+=(fract(sin(dot(gl_FragCoord.xy+fract(uTime)*91.,vec2(12.9898,78.233)))*43758.5453)-.5)*.024;
o=vec4(c,1.);}`;

/* ---------- engine ---------- */
const cv = document.getElementById('c');
const gl = cv.getContext('webgl2', {antialias:false, alpha:false, powerPreference:'high-performance'});
let P = 0, vel = 0, birth = calm ? 0 : 1, W, H, targets = [], prog = {}, rows, tex, xform, mouse = [9,9], quality = 1, slow = 0, aim = [0,0], look = [0,0], shock = [0,0,9];
const hdr = gl && gl.getExtension('EXT_color_buffer_float');
function program(v,f) {
  const p = gl.createProgram();
  for (const [t,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]) { const o = gl.createShader(t); gl.shaderSource(o,s); gl.compileShader(o); if (!gl.getShaderParameter(o,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); gl.attachShader(p,o); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  const loc = {}; return {p, u: n => n in loc ? loc[n] : loc[n] = gl.getUniformLocation(p,n)};
}
function target(w,h) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texImage2D(gl.TEXTURE_2D,0,hdr?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,hdr?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);
  for (const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D,k,v);
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,f); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
  return {t,f,w,h};
}
function resize() {
  const d = Math.min(devicePixelRatio||1, 1.5)*quality; W = cv.width = Math.round(innerWidth*d); H = cv.height = Math.round(innerHeight*d);
  targets.forEach(t => { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); });
  const q = k => [Math.max(1,W/k|0), Math.max(1,H/k|0)];
  targets = [target(W,H), target(...q(4)), target(...q(4)), target(...q(12)), target(...q(12))];
}
function load() {
  rows = Math.ceil(N/TW); const data = new Float32Array(TW*rows*S*4);
  const make = SCENES.map(s => s[0]());
  make.forEach((f,s) => { for (let i=0;i<N;i++) data.set(f(), (s*rows*TW+i)*4); });
  tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,TW,rows*S,0,gl.RGBA,gl.FLOAT,data);
  const near = () => { gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST); };
  near();
  xform = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,xform);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,4,S,0,gl.RGBA,gl.FLOAT,null); near();
}
const rot = (x,y) => { const a=Math.cos(x),b=Math.sin(x),c=Math.cos(y),d=Math.sin(y); return [c,b*d,-a*d, 0,a,b, d,-b*c,a*c]; }; // column-major Rx*Ry
function pass(pr, to, ...tx) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0,0,to?to.w:W,to?to.h:H); gl.useProgram(pr.p);
  tx.forEach((t,i) => { gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D,t.t); gl.uniform1i(pr.u(['uA','uB','uC'][i]),i); });
}
function render(P, t, lag) {
  const asp = W/H, tall = asp < 1, foc = 2.1, f = P-Math.floor(P), fly = Math.sin(Math.PI*smooth(.15,.85,f));
  const X = new Float32Array(S*16);
  const sway = Math.sin(t*.5)*.3;
  SCENES.forEach(([,side,turn],i) => {
    const [x,y] = turn(t,sway), mid = Math.abs(side)<.5;
    const m = rot(x+look[1]*.12, y+look[0]*.2);
    for (let k=0;k<3;k++) X.set(m.slice(k*3,k*3+3), i*16+k*4);
    X.set([tall ? 0 : side*Math.min(1.75,asp*1.05), tall ? 1.05 : mid ? (PAGE==='account'?0:.62) : 0, 0, 0], i*16+12);
  });
  const g = prog.part;
  gl.bindFramebuffer(gl.FRAMEBUFFER,targets[0].f); gl.viewport(0,0,W,H); gl.clearColor(0,0,0,1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE); gl.useProgram(g.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,tex); gl.uniform1i(g.u('uT'),0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,xform); gl.uniform1i(g.u('uX'),1);
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,4,S,gl.RGBA,gl.FLOAT,X);
  for (const [k,v] of Object.entries({uP:P,uLag:lag,uTime:t,uAsp:asp,uFoc:foc,uH:H,uScale:tall?Math.max(.42,asp*.98):Math.min(1,asp*.62),uPhone:phone?1:0,uBirth:birth})) gl.uniform1f(g.u(k),v);
  gl.uniform3f(g.u('uCam'),look[0]*.35,-look[1]*.25,7.6-fly*2.6); gl.uniform2f(g.u('uM'),...mouse); gl.uniform3f(g.u('uK'),...shock);
  gl.uniform1i(g.u('uN'),N); gl.uniform1i(g.u('uRows'),rows);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,N+DUST); gl.disable(gl.BLEND);
  const [a,b,c,d,e] = targets, draw = () => gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  const blur = (from,to,x,y) => { pass(prog.blur,to,from); gl.uniform2f(prog.blur.u('uD'),x/to.w,y/to.h); draw(); };
  blur(a,b,.6,0); blur(b,c,0,1); blur(c,b,1.6,0); blur(b,c,0,1.6); blur(c,d,1,0); blur(d,e,0,1); blur(e,d,2,0); blur(d,e,0,2);
  pass(prog.comp,null,a,c,e); const z = prog.comp;
  gl.uniform1f(z.u('uTime'),t); gl.uniform1f(z.u('uGlow'),tall?.5:1); gl.uniform1f(z.u('uV'),Math.min(1,Math.abs(lag)*6));
  const q = W/innerWidth, G = new Float32Array(8), O = new Float32Array(4);
  panes.forEach((p,i) => { const r = p.getBoundingClientRect(), css = getComputedStyle(p); G.set([(r.left+r.width/2)*q, H-(r.top+r.height/2)*q, r.width/2*q, r.height/2*q], i*4); O.set([parseFloat(css.borderTopLeftRadius)*q, (1-birth)*+(p.closest('.cap')?.style.opacity || 1)], i*2); });
  gl.uniform4fv(z.u('uG'),G); gl.uniform2fv(z.u('uO'),O); gl.uniform1f(z.u('uDpr'),q); gl.uniform2f(z.u('uRes'),W,H); gl.uniform2f(z.u('uSun'),look[0]*.5-.45,.75-look[1]*.4);
  draw();
}
const panes = [...document.querySelectorAll('[data-glass]')].slice(0,2);
const goal = () => track ? clamp(scrollY/span(),0,1)*(S-1) : 0;
let last = 0, time = 0, leaving = null;
function tick(ms) {
  const dt = Math.min(.05,(ms-last)/1000); last = ms; time += calm ? 0 : dt;
  birth = leaving ? Math.min(1,birth+dt*2.4) : Math.max(0,birth-dt*.75);
  const rush = leaving ? .1 : birth > .02 ? -.05*birth : 0;
  if (leaving && birth >= 1) { const to = leaving; leaving = null; location.href = to; return; }
  // If the device cannot keep up, draw fewer pixels instead of a jerky picture
  if (dt > .026) { if (++slow > 40 && quality > .6) { quality *= .8; slow = 0; resize(); } } else slow = Math.max(0,slow-1);
  const before = P; P = calm ? goal() : P+(goal()-P)*(1-Math.exp(-dt*5.5));
  vel += ((P-before)/Math.max(dt,.004)-vel)*(1-Math.exp(-dt*14));
  look = look.map((v,i) => v+(aim[i]-v)*(1-Math.exp(-dt*4))); shock[2] = Math.min(9,shock[2]+dt*1.1);
  captions(P); if (gl) render(P,time,calm?0:clamp(vel*.05+rush,-.12,.12));
  requestAnimationFrame(tick);
}
addEventListener('pointermove', e => { aim = [e.clientX/innerWidth*2-1, e.clientY/innerHeight*2-1]; if (e.pointerType==='mouse') mouse = [aim[0],-aim[1]]; }, {passive:true});
document.addEventListener('pointerleave', () => mouse = [9,9]);
addEventListener('click', e => { if (!calm && !e.target.closest('a')) shock = [e.clientX/innerWidth*2-1, 1-e.clientY/innerHeight*2, 0]; });
// The swarm flies past you when you go to the sign-in page.
addEventListener('click', e => {
  const a = e.target.closest('a[data-fly]'); if (!a || !gl || calm || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault(); leaving = a.href; document.body.classList.add('leaving');
});
addEventListener('pageshow', e => { if (e.persisted) { document.body.classList.remove('leaving'); requestAnimationFrame(ms => { last = ms; tick(ms); }); } });
captions(0);
(async () => {
  if (gl) {
    await Promise.race([document.fonts.load('900 100px Archivo','website'), new Promise(r => setTimeout(r,2500))]).catch(()=>{});
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,vb); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    prog = {part:program(PART,DOT), blur:program(QUAD,BLUR), comp:program(QUAD,COMP)};
    load(); resize(); document.documentElement.classList.add('real-glass');
  }
  if (gl) addEventListener('resize', resize);
  P = goal(); requestAnimationFrame(ms => { last = ms; tick(ms); });
})().catch(() => { document.documentElement.classList.remove('real-glass'); cv.hidden = true; captions(P = goal()); addEventListener('scroll', () => captions(goal()), {passive:true}); });
}
