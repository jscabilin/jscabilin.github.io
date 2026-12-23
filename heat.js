/* Live heat map behind the page (WebGL2). The cursor leaves warmth that fades.
   main.js moves the hot spot (x, y, level), the glowing seams between sections
   (seams, 0 at the bottom of the screen, 1 at the top) and the scroll speed. */
const heat = { level: 1, x: 0.7, y: 0.6, seams: [-9, -9], speed: 0, touch() {}, draw() {} };
{
  const canvas = document.getElementById("heat");
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
  const TRAIL = 16;
  const vertex = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
  const fragment = `#version 300 es
precision highp float;
uniform vec2 size, spot, seams; uniform float time, level, speed; uniform vec3 trail[${TRAIL}];
out vec4 color;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return noise(p)*.55 + noise(p*2.1+7.)*.3 + noise(p*4.3+3.)*.15; }
vec3 scale(float h){
  vec3 c = mix(vec3(.031,.016,.102), vec3(.118,.047,.408), smoothstep(0.,.18,h));
  c = mix(c, vec3(.486,.071,.627), smoothstep(.16,.38,h));
  c = mix(c, vec3(.871,.125,.431), smoothstep(.36,.56,h));
  c = mix(c, vec3(1.,.361,.125), smoothstep(.54,.74,h));
  c = mix(c, vec3(1.,.761,.188), smoothstep(.72,.9,h));
  return mix(c, vec3(1.,.97,.86), smoothstep(.9,1.05,h)); }
void main(){
  vec2 uv = gl_FragCoord.xy / size; float ratio = size.x / size.y;
  vec2 q = vec2(uv.x * ratio, uv.y);
  vec2 warp = vec2(fbm(q*1.6 + time*.05), fbm(q*1.6 - time*.04 + 9.));
  float n = fbm(q*1.5 + warp*1.7 + time*.03);
  vec2 d = q - vec2(spot.x * ratio, spot.y) + (warp - .5) * .34;
  float h = .02 + n * mix(.13, .34, level);
  h += level * exp(-dot(d, d) * 5.2) * (.42 + .5 * n);
  // A wavy band of heat rides on each border between two sections.
  float wave = sin(q.x * 3.1 + time * .5) * .035 + (warp.x - .5) * (.42 + abs(speed) * .5);
  for (int i = 0; i < 2; i++) { float s = (uv.y - seams[i] + wave) * (6.5 - abs(speed) * 2.); h += exp(-s * s) * (.26 + .5 * n); }
  float warm = 0.;
  for (int i = 0; i < ${TRAIL}; i++) { vec2 e = q - vec2(trail[i].x * ratio, trail[i].y); warm += trail[i].z * exp(-dot(e, e) * 55.); }
  h += min(warm, 1.) * .3 * (.6 + .8 * n);
  h = h < .5 ? h : .5 + .3 * (1. - exp(-(h - .5) / .3)); // never so bright that text gets lost
  float lines = h * 15.;
  float edge = abs(fract(lines) - .5) / fwidth(lines);
  vec3 c = scale(h);
  c += (1. - smoothstep(.0, 1.2, abs(edge))) * .09 * scale(h + .25);
  c += (hash(gl_FragCoord.xy + fract(time)) - .5) * .022;
  color = vec4(c, 1.);
}`;
  const compile = (type, source) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, source); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  if (!gl) {
    // No WebGL2: a still gradient in the same colours.
    canvas.style.background = "radial-gradient(circle at 50% 60%, #de206e, #7c12a0 25%, #1e0c68 50%, #08041a 80%)";
    canvas.style.opacity = ".5";
  } else {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program); gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(gl.getAttribLocation(program, "p"));
    gl.vertexAttribPointer(gl.getAttribLocation(program, "p"), 2, gl.FLOAT, false, 0, 0);
    const at = (name) => gl.getUniformLocation(program, name);
    const U = { size: at("size"), spot: at("spot"), time: at("time"), level: at("level"), trail: at("trail"), seams: at("seams"), speed: at("speed") };
    const trail = new Float32Array(TRAIL * 3);
    let next = 0, lastX = -1, lastY = -1;
    let detail = 0.6, average = 0.016; // drops to a softer picture if frames are slow

    heat.touch = (x, y) => { // x, y from 0 to 1, measured from the bottom left
      if (Math.hypot(x - lastX, y - lastY) < 0.018) return;
      lastX = x; lastY = y;
      trail.set([x, y, 0.62], next * 3);
      next = (next + 1) % TRAIL;
    };
    heat.draw = (time, dt) => {
      if (dt > 0) average += (dt - average) * 0.03;
      if (average > 0.03) detail = 0.35;
      const w = Math.round(innerWidth * detail), h = Math.round(innerHeight * detail);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
      for (let i = 2; i < trail.length; i += 3) trail[i] *= Math.exp(-dt * 1.5);
      gl.uniform2f(U.size, w, h);
      gl.uniform2f(U.spot, heat.x, heat.y);
      gl.uniform1f(U.time, time);
      gl.uniform1f(U.level, heat.level);
      gl.uniform2f(U.seams, heat.seams[0], heat.seams[1]);
      gl.uniform1f(U.speed, heat.speed);
      gl.uniform3fv(U.trail, trail);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }
}
