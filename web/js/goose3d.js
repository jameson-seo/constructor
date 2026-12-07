// A solid, softly lit 3D goose, ray-marched from signed distance fields in one fragment shader.
// No libraries. Transparent background so the page behind shows through. Returns null without WebGL2.

const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uTime, uYaw, uPitch, uScale, uBreath;
uniform vec3 uNeck[7]; uniform vec3 uHeadDir;
out vec4 o;

float dot2(vec3 v){ return dot(v,v); }
float smin(float a, float b, float k){ float h = clamp(.5 + .5*(b-a)/k, 0., 1.); return mix(b, a, h) - k*h*(1.-h); }
float ell(vec3 p, vec3 r){ float k0 = length(p/r), k1 = length(p/(r*r)); return k0*(k0-1.)/k1; }
float cone(vec3 p, vec3 a, vec3 b, float r1, float r2){
  vec3 ba=b-a; float l2=dot(ba,ba), rr=r1-r2, a2=l2-rr*rr, il2=1./l2;
  vec3 pa=p-a; float y=dot(pa,ba), z=y-l2; float x2=dot2(pa*l2-ba*y), y2=y*y*l2, z2=z*z*l2;
  float k=sign(rr)*rr*rr*x2;
  if(sign(z)*a2*z2>k) return sqrt(x2+z2)*il2-r2;
  if(sign(y)*a2*y2<k) return sqrt(x2+y2)*il2-r1;
  return (sqrt(x2*a2*il2)+y*rr)*il2-r1;
}
mat3 headFrame(){ vec3 f=normalize(uHeadDir); vec3 s=normalize(cross(vec3(0,1,0),f)); vec3 u=cross(f,s); return mat3(f,u,s); }

// returns distance and material id: 0 breast, 1 back, 2 neck/head, 3 bill/legs
vec2 map(vec3 p){
  float br = 1. + .012*uBreath;
  float body = ell(p-vec3(.0,.0,.0), vec3(.9,.5,.46)*br);
  body = smin(body, ell(p-vec3(.5,.12,0.), vec3(.5,.46,.4)*br), .3);
  body = smin(body, ell(p-vec3(-.7,.12,0.), vec3(.55,.3,.3)), .3);
  float tail = ell((p-vec3(-1.2,.2,0.)) , vec3(.4,.06,.22));
  float back = ell(p-vec3(-.1,.2,0.), vec3(.95,.3,.5)); // darker saddle on top
  vec2 d = vec2(body, 0.);
  float wingL = ell(p-vec3(-.2,.17,.34), vec3(.78,.27,.12)), wingR = ell(p-vec3(-.2,.17,-.34), vec3(.78,.27,.12));
  float wings = min(wingL, wingR);
  if(wings < d.x) d = vec2(smin(d.x, wings, .14), 1.);
  if(tail < d.x) d = vec2(smin(d.x, tail, .1), 1.);
  // neck
  float n = 1e5;
  for(int i=0;i<6;i++){ float t=float(i)/6.; n = min(n, cone(p, uNeck[i], uNeck[i+1], mix(.27,.13,t), mix(.27,.13,t+1./6.))); }
  vec3 h = uNeck[6];
  vec3 q = (p-h)*headFrame();
  float head = ell(q-vec3(.07,0.,0.), vec3(.29,.165,.155));
  float bill = cone(q, vec3(.25,-.02,0.), vec3(.5,-.06,0.), .075, .045);
  n = smin(n, head, .12);
  if(n < d.x) d = vec2(smin(d.x, n, .16), 2.); // the neck blends into the chest
  if(bill < d.x) d = vec2(bill, 3.);
  // legs and feet
  for(int s=-1;s<=1;s+=2){
    float z=float(s)*.2;
    float leg = cone(p, vec3(.05,-.35,z), vec3(.1,-.95,z*1.05), .08, .055);
    float foot = min(ell(p-vec3(.34,-.975,z*1.2), vec3(.32,.03,.07)), min(ell(p-vec3(.3,-.975,z*1.2+.14), vec3(.28,.03,.06)), ell(p-vec3(.3,-.975,z*1.2-.14), vec3(.28,.03,.06))));
    float l = min(leg, foot);
    if(l < d.x) d = vec2(l, 3.);
  }
  return d;
}
float sd(vec3 p){ return map(p).x; }
vec3 normal(vec3 p){ vec2 e=vec2(1,-1)*.0015; return normalize(e.xyy*sd(p+e.xyy)+e.yyx*sd(p+e.yyx)+e.yxy*sd(p+e.yxy)+e.xxx*sd(p+e.xxx)); }
float shadow(vec3 ro, vec3 rd){ float res=1., t=.04; for(int i=0;i<28;i++){ float h=sd(ro+rd*t); res=min(res, 10.*h/t); t+=clamp(h,.02,.25); if(res<.002||t>5.) break; } return clamp(res,0.,1.); }
float ao(vec3 p, vec3 n){ float occ=0., sca=1.; for(int i=0;i<5;i++){ float h=.01+.14*float(i)/4.; occ += (h-sd(p+n*h))*sca; sca*=.9; } return clamp(1.-1.6*occ,0.,1.); }

void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes) / uRes.y;
  float cy=cos(uYaw), sy=sin(uYaw), cp=cos(uPitch), sp=sin(uPitch);
  vec3 target = vec3(.05,.42,0.);
  vec3 ro = target + 7.5*vec3(sy*cp, sp, cy*cp);
  vec3 fw = normalize(target-ro), rt = normalize(cross(fw, vec3(0,1,0))), up = cross(rt, fw);
  vec3 rd = normalize(fw*2.6 + (rt*uv.x + up*uv.y)/uScale);

  vec3 L = normalize(vec3(-.55,.8,.5));
  vec4 col = vec4(0.);
  // bounding sphere
  vec3 oc = ro-target; float b = dot(oc,rd), c = dot(oc,oc)-3.6*3.6, disc = b*b-c;
  if(disc > 0.){
    float t = max(0., -b-sqrt(disc)), tend = -b+sqrt(disc);
    vec2 h = vec2(1e5,-1.);
    for(int i=0;i<90;i++){ vec3 p=ro+rd*t; vec2 m=map(p); if(m.x<.0012){ h=vec2(t,m.y); break; } t+=m.x*.9; if(t>tend) break; }
    if(h.x < 1e4){
      vec3 p = ro+rd*h.x, n = normal(p);
      vec3 alb;
      if(h.y < .5) alb = mix(vec3(.80,.72,.58), vec3(.93,.90,.82), smoothstep(-.3,.5,-p.y+.2*p.x)); // pale breast
      else if(h.y < 1.5) alb = mix(vec3(.84,.78,.66), vec3(.30,.23,.17), smoothstep(.2,.36,abs(p.z)) * smoothstep(-1.5,-1.0,p.x+.2));                                                 // brown back and wings
      else if(h.y < 2.5){
        alb = vec3(.045,.045,.05);                                                               // black neck and head
        vec3 q = (p-uNeck[6])*headFrame();
        float cheek = smoothstep(.02,-.02, abs(q.z)-.17) * smoothstep(.0,.04,.0-q.y+.03) * smoothstep(-.14,-.08,q.x) * smoothstep(.2,.14,q.x);
        alb = mix(alb, vec3(.95,.93,.88), cheek*step(.03,abs(q.z)));
      } else alb = vec3(.08,.07,.07);
      if(h.y < 1.5 && p.x < -.95 && h.y>.5) alb = mix(alb, vec3(.95,.93,.88), .0);
      float sh = shadow(p+n*.01, L), occ = ao(p, n);
      float dif = clamp(dot(n,L),0.,1.)*sh;
      float sky = .5+.5*n.y;
      float fre = pow(1.-clamp(dot(n,-rd),0.,1.), 3.);
      vec3 rimL = normalize(vec3(.6,.3,-.7));
      float rim = pow(clamp(dot(n,rimL),0.,1.), 2.) * .55;
      vec3 lin = vec3(1.0,.95,.88)*dif*1.45 + vec3(.5,.54,.66)*sky*.7*occ + vec3(1.,.78,.35)*rim*occ + vec3(.9,.7,.3)*fre*.12;
      vec3 c3 = alb*lin;
      float spec = pow(clamp(dot(reflect(rd,n),L),0.,1.), 36.) * sh * (h.y>1.5 ? .6 : .08);
      c3 += spec*vec3(1.,.95,.85);
      c3 = pow(c3, vec3(.4545));
      col = vec4(c3, 1.);
    }
  }
  // soft contact shadow on an invisible floor
  if(col.a < .5 && rd.y < 0.){
    float t = (-.99-ro.y)/rd.y; vec3 p = ro+rd*t;
    float s = shadow(p+vec3(0,.02,0), L);
    float r = length(p.xz*vec2(.8,1.));
    float amb = smoothstep(1.7,.2,r) * .38;
    float a = (1.-s)*.45*smoothstep(3.,.6,r) + amb*(1.-.4*s);
    col = vec4(vec3(0.), clamp(a,0.,.7));
  }
  o = col;
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

const bez = (a, b, c, d, t) => {
  const u = 1 - t;
  return a.map((_, i) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]);
};

export function startGoose3d(canvas, { onFrame } = {}) {
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "a");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n) => gl.getUniformLocation(prog, n);
  const u = { res: U("uRes"), time: U("uTime"), yaw: U("uYaw"), pitch: U("uPitch"), scale: U("uScale"), breath: U("uBreath"), neck: U("uNeck"), head: U("uHeadDir") };

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  const onMove = (e) => {
    ptr.tx = (e.clientX / innerWidth - 0.5) * 2;
    ptr.ty = (e.clientY / innerHeight - 0.5) * 2;
  };
  addEventListener("pointermove", onMove, { passive: true });

  const neck = new Float32Array(21);
  let raf = 0, visible = true, running = true, last = performance.now(), time = 0, w = 0, h = 0;

  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    const k = Math.min(1, Math.sqrt(900000 / Math.max(1, cw * ch * dpr * dpr)));
    w = Math.max(2, Math.round(cw * dpr * k));
    h = Math.max(2, Math.round(ch * dpr * k));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const frame = (now) => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!reduced.matches) time += dt;
    const e = 1 - Math.exp(-dt * 5);
    ptr.x += (ptr.tx - ptr.x) * e;
    ptr.y += (ptr.ty - ptr.y) * e;

    const yaw = -0.62 + ptr.x * 0.32 + Math.sin(time * 0.35) * 0.08;
    const pitch = 0.14 - ptr.y * 0.07;
    // the head drifts and turns toward the pointer
    const look = reduced.matches ? 0 : 1;
    const sway = Math.sin(time * 0.9) * 0.05 * look;
    const off = ptr.x * 0.34 * look;
    const head = [0.88 + sway - off * 0.35, 1.55 - ptr.y * 0.1 * look, off * 0.9];
    const a = [0.55, 0.28, 0], b = [1.15 + sway, 0.5, 0], c = [0.4 + sway * 2, 1.2, off * 0.3];
    for (let i = 0; i <= 6; i++) {
      const p = bez(a, b, c, head, i / 6);
      neck.set(p, i * 3);
    }
    // head faces forward and turns with the pointer
    const turn = off * 1.4;
    const dir = [Math.cos(turn) * 0.97, -0.12 - ptr.y * 0.1 * look, Math.sin(turn) * 0.97];

    gl.uniform2f(u.res, w, h);
    gl.uniform1f(u.time, time);
    gl.uniform1f(u.yaw, yaw);
    gl.uniform1f(u.pitch, pitch);
    gl.uniform1f(u.scale, Math.min(0.72, 0.56 * (w / h)));
    gl.uniform1f(u.breath, Math.sin(time * 1.6));
    gl.uniform3fv(u.neck, neck);
    gl.uniform3f(u.head, dir[0], dir[1], dir[2]);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    onFrame?.();
    if (running && visible && !reduced.matches) raf = requestAnimationFrame(frame);
  };

  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible && running && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  });
  io.observe(canvas);
  raf = requestAnimationFrame(frame);
  // keep reduced-motion users on a still frame, but redraw on resize
  new ResizeObserver(() => { if (reduced.matches && !raf) raf = requestAnimationFrame(frame); }).observe(canvas);

  return () => {
    running = false;
    cancelAnimationFrame(raf);
    removeEventListener("pointermove", onMove);
    io.disconnect();
  };
}
