import { isLowFx, onQuality } from './quality';
/**
 * Full-screen night ocean: a WebGL fragment shader with domain-warped waves, moving
 * caustic light and moonlit glints. Rendered at reduced resolution and capped at ~40fps,
 * paused when the tab is hidden, and frozen on one frame under reduced motion.
 */
import { reducedMotion } from './motion';

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `
precision mediump float;
uniform vec2 uRes;
uniform float uTime;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = m * p; a *= 0.5; }
  return v;
}
float crest(float x){ return pow(1.0 - abs(sin(x)), 2.2); }
float sea(vec2 p, float t){
  vec2 w = p + 0.45 * vec2(fbm(p * 0.6 + t * 0.04), fbm(p * 0.6 - t * 0.035));
  float h = 0.0;
  h += 0.34 * crest(dot(w, vec2(0.92, 0.38)) * 2.6 + t * 0.55);
  h += 0.24 * crest(dot(w, vec2(-0.55, 0.83)) * 3.9 + t * 0.75);
  h += 0.16 * crest(dot(w, vec2(0.25, -0.97)) * 5.7 + t * 0.95);
  h += 0.10 * crest(dot(w, vec2(-0.83, -0.56)) * 8.1 + t * 1.25);
  h += 0.22 * fbm(w * 3.2 + vec2(t * 0.12, t * 0.08));
  return h;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes.y;
  vec2 p = uv * 2.2;
  float t = uTime;
  float h = sea(p, t);
  float e = 0.012;
  float hx = sea(p + vec2(e, 0.0), t) - h;
  float hy = sea(p + vec2(0.0, e), t) - h;
  vec3 n = normalize(vec3(-hx / e, -hy / e, 3.2));
  vec3 L = normalize(vec3(-0.3, 0.6, 0.75));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  float spec = pow(clamp(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 22.0);
  float fres = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.0);
  vec3 deep = vec3(0.03, 0.16, 0.27);
  vec3 midc = vec3(0.07, 0.38, 0.52);
  vec3 col = mix(deep, midc, smoothstep(0.2, 0.75, h));
  col *= 0.8 + 0.3 * diff;
  col += vec3(0.35, 0.75, 0.9) * fres * 0.4;
  col += vec3(0.75, 0.95, 1.0) * spec * 0.18;
  col += vec3(0.85, 0.95, 1.0) * smoothstep(0.86, 1.0, h) * 0.06;
  float sy = gl_FragCoord.y / uRes.y;
  col += vec3(0.12, 0.3, 0.42) * smoothstep(0.35, 1.0, sy) * 0.55;
  col *= 0.8 + 0.3 * sy;
  vec2 v = gl_FragCoord.xy / uRes - 0.5;
  col *= 1.0 - dot(v, v) * 0.45;
  gl_FragColor = vec4(col, 1.0);
}`;

export function mountOcean(): void {
  const c = document.createElement('canvas');
  c.className = 'ocean';
  c.setAttribute('aria-hidden', 'true');
  document.body.prepend(c);
  const gl = c.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) {
    c.remove();
    document.documentElement.classList.add('no-ocean');
    return;
  }
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    c.remove();
    document.documentElement.classList.add('no-ocean');
    return;
  }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uRes = gl.getUniformLocation(prog, 'uRes');
  const uTime = gl.getUniformLocation(prog, 'uTime');

  const scale = () => (isLowFx() ? 0.25 : 0.45);
  const resize = () => {
    const w = Math.max(1, Math.round(innerWidth * scale()));
    const h = Math.max(1, Math.round(innerHeight * scale()));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.uniform2f(uRes, w, h);
  };
  resize();
  onQuality(() => resize());
  addEventListener('resize', () => {
    resize();
    if (reducedMotion()) draw(performance.now());
  });

  const t0 = performance.now() - 120_000;
  let last = 0;
  const draw = (now: number) => {
    gl.uniform1f(uTime, ((now - t0) / 1000) * 0.32); // slow, calm swell
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const loop = (now: number) => {
    if (!document.hidden && !reducedMotion() && now - last > (isLowFx() ? 66 : 33)) {
      last = now;
      draw(now);
    }
    requestAnimationFrame(loop);
  };
  draw(performance.now());
  requestAnimationFrame(loop);
}
