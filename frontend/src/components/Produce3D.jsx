// Real 3D fruit with no 3D library: each shape is a distance formula that a small shader ray-marches.
// It costs about 3 kB to download, where three.js would cost over 100.
import { useEffect, useRef } from "react";

const VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

const SHAPES = `
precision highp float;
uniform vec2 R; uniform vec2 A; uniform float S;
float fall=0.; // how far the fruit still hangs above the crate
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-r;}
float box(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
float ell(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r));return a*(a-1.)/max(b,.001);}
vec2 un(vec2 a,vec2 b){return a.x<b.x?a:b;}
// Every shape returns (distance, material).
vec2 tomato(vec3 p){
  float a=atan(p.z,p.x),r=length(p.xz);
  float d=length(p*vec3(1.,1.18,1.))-.95-.035*cos(a*5.)*smoothstep(0.,.9,r)+.12*exp(-r*r*14.)*step(0.,p.y);
  vec3 q=p-vec3(0.,.76,0.); float c=cos(a*2.5);
  float leaf=max(abs(q.y+r*r*.5)-.025,(r-.16-.34*c*c)*.5);
  return un(vec2(d*.8,1.),vec2(min(leaf,cap(p,vec3(0.,.7,0.),vec3(.07,1.02,.02),.05))*.8,2.));
}
vec2 apple(vec3 p){
  vec2 q=vec2(length(p.xz)*(1.-.13*p.y),p.y);
  float d=length(q-vec2(.36,0.))-.62;
  vec3 l=p-vec3(.32,.88,0.); l.xy=rot(.5)*l.xy;
  return un(un(vec2(d*.8,3.),vec2(cap(p,vec3(0.,.3,0.),vec3(.1,.95,0.),.035),6.)),vec2(ell(l,vec3(.26,.03,.12))*.7,2.));
}
vec2 mango(vec3 p){
  p.xy=rot(.45)*p.xy; p.y+=.16*p.x*p.x-.06;
  return un(vec2(ell(p,vec3(1.08,.74,.68))*.75,4.),vec2(cap(p,vec3(-1.,-.02,0.),vec3(-1.18,.06,0.),.04),6.));
}
vec2 papaya(vec3 p){
  p.xy=rot(.3)*p.xy; float a=atan(p.z,p.x);
  float d=smin(length(p-vec3(0.,-.36,0.))-.64,length(p-vec3(0.,.52,0.))-.34,.7)-.012*cos(a*5.);
  return un(vec2(d*.8,5.),vec2(cap(p,vec3(0.,.8,0.),vec3(0.,1.02,0.),.06),6.));
}
vec2 crate(vec3 p){
  p.y+=.25;
  vec3 b=vec3(1.5,.55,1.08);
  float w=max(box(p,b),-box(p-vec3(0.,.12,0.),b-vec3(.07,.0,.07)));
  w=max(w,.03-abs(mod(p.y+.73,.37)-.185));
  vec3 c=vec3(abs(p.x)-1.42,p.y,abs(p.z)-1.);
  w=min(w,box(c,vec3(.09,.6,.09)));
  vec2 id=vec2(clamp(floor(p.x/.7),-2.,1.)+.5,clamp(floor(p.z/.66+.5),-1.,1.));
  float h=fract(sin(dot(id,vec2(12.9,78.2)))*437.5);
  vec3 q=p-vec3(id.x*.7,.34+h*.1+fall*(.95+h*.6),id.y*.66); q.xz=rot(h*6.)*q.xz;
  vec2 f=tomato(q/.38); f.x*=.38*(1.-.6*step(.001,fall));
  vec2 m=mango((p-vec3(-.55-fall*.2,.86+fall*2.1,.15))/.5); m.x*=.5;
  vec3 y=p-vec3(.5+fall*.3,.9+fall*2.05,-.05); y.xy=rot(1.1)*y.xy;
  vec2 k=papaya(y/.56); k.x*=.56;
  return un(un(un(vec2(w*.9,7.),vec2(f.x*.8,f.y)),m),k);
}
// The home page story, told by scroll position S: 0 harvest, 1 crate, 2 grading, 3 many farmers, 4 truck and pay.
float lower(){return .75*(1.-smoothstep(0.,1.,S))+.7*smoothstep(3.,3.6,S);}
vec2 story(vec3 p){
  fall=1.-smoothstep(0.,1.,S);
  p.y+=lower(); p.x+=1.1*smoothstep(3.,3.8,S);
  float w=mix(10.,3.25,smoothstep(2.,2.9,S)),lift=smoothstep(3.,3.4,S);
  vec3 c=p; c.y-=lift; c.x-=w*clamp(floor(c.x/w+.5),-1.,1.);
  vec2 d=crate(c);
  if(S>3.){
    vec3 q=p; q.x+=17.*(1.-smoothstep(3.1,3.85,S));
    float body=min(box(q-vec3(0.,.02,0.),vec3(5.,.1,1.3)),box(q-vec3(6.1,.62,0.),vec3(.9,1.02,1.18))-.1);
    float glass=box(q-vec3(6.35,1.,0.),vec3(.78,.42,1.31));
    vec3 k=vec3(abs(q.x-1.2)-4.4,q.y+.46,abs(q.z)-1.12);
    float wheel=max(length(k.xy)-.52,abs(k.z)-.2);
    d=un(un(d,vec2(body*.9,8.)),un(vec2(glass*.9,10.),vec2(wheel*.9,9.)));
    float pop=smoothstep(3.6,4.,S);
    vec3 o=p-vec3(0.,1.6+2.*pop,0.); o.xz=rot(S*7.-.9)*o.xz;
    float r=length(o.xy);
    if(pop>.01)d=un(d,vec2(max(r-1.05*pop,abs(o.z)-.12-.05*step(.8*pop,r))*.7,11.));
  }
  return d;
}
vec3 albedo(float m,vec3 p){
  if(m<1.5)return mix(vec3(.80,.07,.04),vec3(.92,.24,.06),smoothstep(.2,1.,p.y));
  if(m<2.5)return vec3(.14,.40,.10);
  if(m<3.5)return mix(vec3(.62,.04,.06),vec3(.90,.52,.16),smoothstep(.25,.8,p.y+.18*sin(p.x*7.+p.z*4.)*.6));
  if(m<4.5)return mix(vec3(.98,.62,.05),vec3(.86,.22,.07),smoothstep(-.1,.9,p.y-p.x*.5));
  if(m<5.5)return mix(vec3(.97,.47,.05),vec3(.42,.55,.12),smoothstep(.15,1.05,p.y));
  if(m<6.5)return vec3(.30,.19,.09);
  if(m>10.5)return vec3(.96,.70,.10);
  if(m>9.5)return vec3(.62,.80,.88);
  if(m>8.5)return vec3(.10,.11,.11);
  if(m>7.5)return vec3(.08,.44,.24);
  return vec3(.66,.43,.20)*(.88+.12*sin(p.x*3.+sin(p.y*40.)*.6+p.z*3.));
}
`;

const MAIN = `
vec3 nrm(vec3 p){vec2 e=vec2(.002,-.002);return normalize(e.xyy*SCENE(p+e.xyy).x+e.yyx*SCENE(p+e.yyx).x+e.yxy*SCENE(p+e.yxy).x+e.xxx*SCENE(p+e.xxx).x);}
void main(){
  vec2 u=(gl_FragCoord.xy*2.-R)/min(R.x,R.y);
  vec3 ro=vec3(0.,ZOOM*.28,ZOOM),f=normalize(-ro),s=normalize(cross(f,vec3(0.,1.,0.)));
  vec3 rd=normalize(u.x*s+u.y*cross(s,f)+3.4*f);
  vec4 col=vec4(0.);
  float g=(-FLOOR-ro.y)/rd.y;
  if(g>0.){vec2 q=(ro+rd*g).xz;col.a=.34*exp(-dot(q,q)*SHADE)*smoothstep(1.,.6,max(abs(u.x)*R.y/max(R.x,R.y),abs(u.y)));}
  // Turn the ray and the light instead of the object: same picture, less work per step.
  vec3 l=normalize(vec3(-.55,.85,.6));
  ro.yz=rot(A.y)*ro.yz;rd.yz=rot(A.y)*rd.yz;l.yz=rot(A.y)*l.yz;
  ro.xz=rot(A.x)*ro.xz;rd.xz=rot(A.x)*rd.xz;l.xz=rot(A.x)*l.xz;
  float b=dot(ro,rd),h=b*b-dot(ro,ro)+BOUND*BOUND;
  if(h>0.){
    float t=-b-sqrt(h),end=-b+sqrt(h),near=9.,at=t; vec2 d;
    for(int i=0;i<STEPS;i++){d=SCENE(ro+rd*t);if(d.x<near){near=d.x;at=t;}if(d.x<.002||t>end)break;t+=d.x;}
    float cover=1.-smoothstep(0.,at*1.1/min(R.x,R.y),near-.002);
    if(cover>0.){
      vec3 p=ro+rd*at,n=nrm(p);float m=SCENE(p).y;
      vec3 k=albedo(m,p);
      float dif=max(dot(n,l),0.),ao=clamp(SCENE(p+n*.18).x/.13,.25,1.),rim=pow(1.-max(dot(n,-rd),0.),3.);
      float spec=pow(max(dot(n,normalize(l-rd)),0.),48.)*(m>5.9?.08:.65);
      vec3 c=k*(dif*1.05+.42)*mix(.55,1.,ao)+spec+rim*k*.55;
#ifdef STORY
      if(m>10.5)c+=k*.55;
      float scan=(p.y+1.1-3.*smoothstep(1.35,2.5,S))*7.;
      c+=vec3(.25,1.,.45)*exp(-scan*scan)*smoothstep(1.2,1.5,S)*(1.-smoothstep(2.4,2.7,S));
#endif
      col=mix(col,vec4(pow(c,vec3(.88)),1.),cover);
    }
  }
  gl_FragColor=vec4(col.rgb*col.a,col.a);
}
`;

const KNOWN = ["tomato", "apple", "mango", "papaya", "crate", "story"];
// The camera steps back as the story grows from one crate to a loaded truck.
const STORY = ["(8.8-.9*smoothstep(0.,1.,S)-.7*smoothstep(1.,2.,S)+8.6*smoothstep(2.,3.,S)+6.6*smoothstep(3.,4.,S))", "(S<2.?3.6:24.)", "(.98+lower())", "(.55-.48*smoothstep(2.,3.,S))"];
const source = (crop) => {
  const scene = KNOWN.includes(crop) ? crop : "tomato";
  const [zoom, bound, floor, shade] = scene === "story" ? STORY : scene === "crate" ? ["7.6", "2.2", ".86", ".55"] : ["4.9", "1.4", ".98", "1.7"];
  return `${scene === "story" ? "#define STORY\n" : ""}#define STEPS ${scene === "story" ? 96 : 64}\n#define SCENE ${scene}\n#define ZOOM ${zoom}\n#define BOUND ${bound}\n#define FLOOR ${floor}\n#define SHADE ${shade}\n${SHAPES}${MAIN}`;
};

function build(gl, crop) {
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, source(crop)]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(prog, sh);
    gl.deleteShader(sh);
  }
  gl.linkProgram(prog);
  return gl.getProgramParameter(prog, gl.LINK_STATUS) ? prog : null;
}

// `progress` (story only) returns how far the reader has scrolled, 0 to 4.
export default function Produce3D({ crop, onReady, progress, className }) {
  const ref = useRef(null);
  const angle = useRef([0.5, 0.05]);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" });
    const prog = gl && build(gl, crop);
    if (!prog) return; // the flat drawing underneath stays
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uR = gl.getUniformLocation(prog, "R");
    const uA = gl.getUniformLocation(prog, "A");
    const uS = gl.getUniformLocation(prog, "S");
    let at = progress?.() ?? 0, sharp = 1;

    const draw = () => {
      const k = Math.min(window.devicePixelRatio || 1, 2, 640 / canvas.clientWidth) * sharp;
      const w = Math.round(canvas.clientWidth * k), h = Math.round(canvas.clientHeight * k);
      if (!w || !h) return;
      if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uR, w, h);
      const near = Math.min(at, 2) / 2, far = Math.max(0, at - 2) / 2;
      gl.uniform2f(uA, angle.current[0] + near * near * (3 - 2 * near) * Math.PI * 2 + far * 0.25, angle.current[1]);
      gl.uniform1f(uS, at);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    // It spins only while on screen, at half the display rate, and stops for good on a phone that cannot keep up.
    let spin = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last = 0, frames = 0, slow = 0, odd = false;
    const tick = (now) => {
      const gap = now - last;
      last = now;
      if (progress) {
        const to = progress(), step = (to - at) * Math.min(gap, 50) * 0.008;
        if (Math.abs(to - at) > 0.001) {
          at += step;
          draw();
          // A phone that cannot keep up gets a softer picture, not a slower page.
          if (gap < 500 && gap > 45 && ++slow > 8 && sharp > 0.4) { sharp *= 0.7; slow = 0; }
        }
        raf = requestAnimationFrame(tick);
        return;
      }
      if (gap < 500 && ++frames <= 60 && gap > 45) slow++;
      if (slow > 20) spin = false;
      if ((odd = !odd)) {
        if (!drag) angle.current[0] += Math.min(gap, 50) * 0.0011;
        draw();
      }
      raf = spin ? requestAnimationFrame(tick) : 0;
    };
    const seen = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (!e.isIntersecting) return;
      draw();
      if (spin) raf = requestAnimationFrame(tick);
    });

    let drag = null;
    const down = (e) => {
      drag = [e.clientX, e.clientY];
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e) => {
      if (!drag) return;
      angle.current[0] -= (e.clientX - drag[0]) * 0.012;
      angle.current[1] = Math.max(-0.5, Math.min(0.7, angle.current[1] + (e.clientY - drag[1]) * 0.006));
      drag = [e.clientX, e.clientY];
      if (!raf) draw();
    };
    const up = () => (drag = null);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);

    draw();
    onReady?.();
    seen.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      seen.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onReady only reports the first frame
  }, [crop]);

  return <canvas ref={ref} aria-hidden="true" className={`cursor-grab touch-pan-y active:cursor-grabbing ${className ?? ""}`} />;
}
