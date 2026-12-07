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

// returns distance and material id: 0 breast, 1 back and wings, 2 neck/head, 3 bill/legs
const float FLOOR = -.82;
vec2 map(vec3 p){
  float br = 1. + .012*uBreath;
  // streamlined torso: deep chest, long back, tapering rump
  float body = ell(p-vec3(.05,.0,.0), vec3(1.0,.46,.42)*br);
  body = smin(body, ell(p-vec3(.68,.1,0.), vec3(.5,.44,.37)*br), .28);
  body = smin(body, ell(p-vec3(-.88,.14,0.), vec3(.55,.27,.26)), .3);
  vec2 d = vec2(body, 0.);
  // tail: a short upturned wedge
  vec3 tp = p-vec3(-1.5,.24,0.); tp.y -= (p.x+1.3)*.22;
  float tail = ell(tp, vec3(.42,.055,.17));
  // folded wings: long leaves lying along the flanks
  vec3 wl = p-vec3(-.3,.14,.36); wl.y += wl.x*.12;
  vec3 wr = p-vec3(-.3,.14,-.36); wr.y += wr.x*.12;
  float wings = min(ell(wl, vec3(.9,.25,.1)), ell(wr, vec3(.9,.25,.1)));
  if(wings < d.x) d = vec2(smin(d.x, wings, .12), 1.);
  if(tail < d.x) d = vec2(smin(d.x, tail, .1), 1.);
  // neck: tapered tubes along the S-curve from the shoulders
  float n = 1e5;
  for(int i=0;i<6;i++){ float t=float(i)/6.; n = min(n, cone(p, uNeck[i], uNeck[i+1], mix(.2,.085,t), mix(.2,.085,t+1./6.))); }
  vec3 h = uNeck[6];
  vec3 q = (p-h)*headFrame();
  float head = ell(q-vec3(.06,0.,0.), vec3(.22,.115,.105));
  float bill = cone(q, vec3(.2,-.015,0.), vec3(.42,-.04,0.), .052, .032);
  n = smin(n, head, .09);
  if(n < d.x) d = vec2(smin(d.x, n, .2), 2.);
  if(bill < d.x) d = vec2(bill, 3.);
  // short legs and webbed feet
  for(int s=-1;s<=1;s+=2){
    float z=float(s)*.2;
    float leg = cone(p, vec3(.1,-.3,z), vec3(.14,FLOOR+.03,z*1.05), .07, .05);
    float foot = min(ell(p-vec3(.38,FLOOR+.03,z*1.2), vec3(.3,.025,.075)), min(ell(p-vec3(.34,FLOOR+.03,z*1.2+.13), vec3(.26,.025,.06)), ell(p-vec3(.34,FLOOR+.03,z*1.2-.13), vec3(.26,.025,.06))));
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
  vec3 target = vec3(.0,.5,0.);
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
      vec3 cream = vec3(.95,.92,.84);
      vec3 brown = vec3(.38,.29,.21);
      float feather = .5+.5*sin(p.x*46.+p.y*9.);
      if(h.y < .5) alb = mix(cream, mix(brown, brown*1.25, feather*.5), smoothstep(.08,.3,p.y) * smoothstep(.95,.55,p.x));                   // pale breast, shaded to buff underneath
      else if(h.y < 1.5) alb = mix(brown, brown*1.3, feather*.6) * (p.x < -1.3 ? .55 : 1.); // brown wings, buff on top
      else if(h.y < 2.5){
        alb = vec3(.035,.035,.04);                                                                    // black neck and head
        vec3 q = (p-uNeck[6])*headFrame();
        float cheek = smoothstep(.0,-.05,q.y+.0) * step(.035,abs(q.z)) * smoothstep(-.12,-.06,q.x) * smoothstep(.2,.12,q.x);
        alb = mix(alb, vec3(.97,.95,.9), cheek);                                                      // white chinstrap
        alb = mix(cream, alb, smoothstep(.35,.7,p.y));
      } else alb = vec3(.07,.065,.06);
      // brown back fades into the dark neck base with a pale collar below it
      float sh = shadow(p+n*.01, L), occ = ao(p, n);
      float dif = clamp(dot(n,L),0.,1.)*sh;
      float sky = .5+.5*n.y;
      vec3 lin = vec3(1.0,1.0,.98)*dif*1.5 + vec3(.72,.78,.9)*sky*.62*occ + vec3(.95,.8,.45)*clamp(-n.y,0.,1.)*.2*occ;
      lin += vec3(1.)*pow(1.-clamp(dot(n,-rd),0.,1.), 3.)*.08*occ;
      vec3 c3 = alb*lin;
      float spec = pow(clamp(dot(reflect(rd,n),L),0.,1.), 40.) * sh * (h.y>1.5 ? .5 : .07);
      c3 += spec*vec3(1.,.97,.9);
      c3 = pow(c3, vec3(.4545));
      col = vec4(c3, 1.);
    }
  }
  // soft contact shadow on an invisible floor
  if(col.a < .5 && rd.y < 0.){
    float t = (FLOOR-ro.y)/rd.y; vec3 p = ro+rd*t;
    float s = shadow(p+vec3(0,.02,0), L);
    float r = length(p.xz*vec2(.8,1.));
    float amb = smoothstep(1.8,.2,r) * .3;
    float a = (1.-s)*.5*smoothstep(3.,.6,r) + amb*(1.-.4*s);
    col = vec4(vec3(.22,.13,.0)*clamp(a,0.,.6), clamp(a,0.,.6));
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
    const head = [0.98 + sway - off * 0.35, 1.85 - ptr.y * 0.1 * look, off * 0.9];
    const a = [0.7, 0.25, 0], b = [1.3 + sway, 0.45, 0], c = [0.35 + sway * 2, 1.3, off * 0.3];
    for (let i = 0; i <= 6; i++) {
      const p = bez(a, b, c, head, i / 6);
      neck.set(p, i * 3);
    }
    // head faces forward and turns with the pointer
    const turn = off * 1.4;
    const dir = [Math.cos(turn) * 0.97, -0.2 - ptr.y * 0.1 * look, Math.sin(turn) * 0.97];

    gl.uniform2f(u.res, w, h);
    gl.uniform1f(u.time, time);
    gl.uniform1f(u.yaw, yaw);
    gl.uniform1f(u.pitch, pitch);
    gl.uniform1f(u.scale, Math.min(0.66, 0.7 * (w / h)));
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
