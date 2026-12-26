var e=[1,1.5,0,0],t=[1.96875,1.107422,-.96875,.322266];function n(n,r){let i=n.getContext(`webgl`,{alpha:!0,antialias:!1,depth:!1,powerPreference:`low-power`});if(!i)return null;let a=i.createProgram();for(let[e,t]of[[i.VERTEX_SHADER,`attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }`],[i.FRAGMENT_SHADER,`
precision highp float;
uniform vec2 uRes;
uniform vec4 uMap;
uniform vec4 uSpace;
uniform float uWide;
uniform float uTime;
uniform float uRipples;
uniform sampler2D uPhoto;

const vec2 VANISH = vec2(0.473, 0.866);

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
vec2 hash2(vec2 p) { float n = hash(p); return vec2(n, hash(p + n + 7.1)); }

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// One depth of rain: thin streaks blurred by their own speed
float streaks(vec2 q, float columns, float cell, float speed, float width, float density, float seed) {
  q.x += q.y * 0.045 + 0.012 * sin(uTime * 0.35 + seed);
  float x = q.x * columns;
  float col = floor(x);
  float h = hash(vec2(col, seed));
  float y = q.y / cell - uTime * speed / cell * (0.88 + 0.24 * h) + h * 91.0;
  vec2 id = vec2(col, floor(y));
  float r = hash(id + seed);
  if (r > density) return 0.0;
  vec2 k = hash2(id + seed * 3.1);
  float dx = fract(x) - (0.2 + 0.6 * k.x);
  float fy = fract(y);
  float size = 0.45 + 0.5 * k.y;
  float body = smoothstep(0.0, 0.35 * size, fy) * smoothstep(size, size * 0.7, fy);
  return exp(-dx * dx / (width * width)) * body * (0.35 + 0.65 * k.x);
}

// Rings that open from each hit and die out. Returns slope (xy) and splash light (z)
vec3 ripples(vec2 g, float rate, float seed) {
  vec2 cell = floor(g), f = fract(g);
  vec3 sum = vec3(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(float(i), float(j));
    float h = hash(cell + o + seed);
    float t = uTime * rate + h * 17.0;
    float life = fract(t);
    vec2 c = o + 0.15 + 0.7 * hash2(cell + o + floor(t) * 1.7 + seed);
    vec2 d = f - c;
    float r = length(d) + 1e-4;
    float ring = r - life * 0.75;
    float fade = (1.0 - life) * (1.0 - life);
    float wave = sin(ring * 42.0) * smoothstep(0.17, 0.0, abs(ring)) * fade;
    sum.xy += d / r * wave;
    sum.z += exp(-r * r * 260.0) * smoothstep(0.1, 0.0, life);
  }
  return sum;
}

// Reflections only: soft enough to leave out the joints between tiles, which must not move
vec3 reflection(vec2 uv) {
  vec2 o = vec2(0.007, 0.005);
  uv = clamp(uv, o, 1.0 - o);
  return 0.25 * (texture2D(uPhoto, uv + o).rgb + texture2D(uPhoto, uv - o).rgb
    + texture2D(uPhoto, uv + vec2(o.x, -o.y)).rgb + texture2D(uPhoto, uv + vec2(-o.x, o.y)).rgb);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 uv = p * uMap.xy + uMap.zw;
  vec2 q = uv * uSpace.xy + uSpace.zw;

  // Dry room under the pergola, seen through its front opening
  float inside = smoothstep(0.092, 0.1, q.x) * smoothstep(0.904, 0.896, q.x)
    * smoothstep(0.622, 0.634, q.y) * smoothstep(1.066, 1.054, q.y);
  float beam = smoothstep(0.052, 0.06, q.x) * smoothstep(0.946, 0.938, q.x)
    * smoothstep(0.578, 0.586, q.y) * smoothstep(1.07, 1.06, q.y);

  // Wet floor: in front of the pergola and at both sides
  float side = max(smoothstep(0.056, 0.05, q.x), smoothstep(0.942, 0.95, q.x));
  float line = mix(1.064, 1.03, side);
  // Beyond the upright photo, the floor on the left starts higher
  line = mix(line, 1.012, uWide * smoothstep(0.04, -0.03, q.x));
  float wet = smoothstep(line, line + 0.012, q.y) * uRipples;

  vec4 color = vec4(0.0);
  float near = 0.0;
  if (wet > 0.0) {
    float depth = max(q.y - VANISH.y, 0.05);
    vec2 g = vec2((q.x - VANISH.x) / depth, 1.0 / depth);
    vec3 a = ripples(g * vec2(6.5, 6.5), 1.5, 1.0);
    vec3 b = ripples(g * vec2(10.0, 10.0) + 3.7, 1.9, 5.0);
    vec2 slope = a.xy + b.xy * 0.7;
    // The film of water never rests
    vec2 w = g * vec2(26.0, 26.0);
    slope += 0.22 * (vec2(noise(w + uTime * 2.3), noise(w - uTime * 2.0 + 9.0)) - 0.5);
    near = smoothstep(0.16, 0.5, depth);
    float strength = mix(0.35, 1.0, near);
    vec2 shift = slope * vec2(0.011, 0.03) * strength;
    vec3 photo = texture2D(uPhoto, uv).rgb + reflection(uv + shift) - reflection(uv);
    float light = dot(photo, vec3(0.3, 0.59, 0.11));
    photo += slope.y * strength * (0.05 + 0.22 * light);
    photo += (a.z + b.z * 0.7) * mix(0.18, 0.34, near);
    color = vec4(photo * wet, wet);
  }

  float far = streaks(q, 210.0, 0.055, 0.95, 0.17, 0.42, 1.0) * 0.17
            + streaks(q + 0.31, 130.0, 0.085, 1.35, 0.15, 0.40, 2.0) * 0.21;
  // The closer the floor, the less rain fits in front of it
  far *= 1.0 - 0.8 * wet * near;
  float mid = streaks(q + 0.17, 64.0, 0.15, 2.2, 0.085, 0.34, 3.0) * 0.27;
  float close = streaks(q + 0.53, 20.0, 0.36, 4.2, 0.055, 0.20, 4.0) * 0.17;

  // Between the camera and the pergola there is rain too, but much less than behind it
  float rain = far * (1.0 - max(inside, beam)) + mid * (1.0 - 0.72 * inside) + close * (1.0 - 0.45 * inside);
  // Drifting haze: distance loses contrast while it rains
  float haze = 0.10 * noise(vec2(q.x * 2.2 - uTime * 0.12, q.y * 3.0 + uTime * 0.05))
    * (1.0 - max(inside, beam)) * (1.0 - wet);

  float alpha = clamp(rain, 0.0, 0.6);
  color = color * (1.0 - haze) + vec4(vec3(0.62, 0.66, 0.70) * haze, haze);
  color = color * (1.0 - alpha) + vec4(vec3(0.82, 0.87, 0.92) * alpha, alpha);
  gl_FragColor = color;
}`]]){let n=i.createShader(e);if(!n)return null;i.shaderSource(n,t),i.compileShader(n),i.attachShader(a,n)}if(i.linkProgram(a),!i.getProgramParameter(a,i.LINK_STATUS))return null;i.useProgram(a),i.bindBuffer(i.ARRAY_BUFFER,i.createBuffer()),i.bufferData(i.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),i.STATIC_DRAW);let o=i.getAttribLocation(a,`a`);i.enableVertexAttribArray(o),i.vertexAttribPointer(o,2,i.FLOAT,!1,0,0),i.bindTexture(i.TEXTURE_2D,i.createTexture()),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MAG_FILTER,i.LINEAR);let s=i.getUniformLocation(a,`uRipples`),c=i.getUniformLocation(a,`uSpace`),l=i.getUniformLocation(a,`uWide`),u=1,d=()=>{if(!r.naturalWidth)return;u=r.naturalWidth/r.naturalHeight;let n=u>1,a=1;try{i.texImage2D(i.TEXTURE_2D,0,i.RGB,i.RGB,i.UNSIGNED_BYTE,r)}catch{a=0}i.uniform1f(s,a),i.uniform4fv(c,n?t:e),i.uniform1f(l,+!!n)};d();let f=i.getUniformLocation(a,`uRes`),p=i.getUniformLocation(a,`uMap`),m=i.getUniformLocation(a,`uTime`),h=Math.min(window.devicePixelRatio||1,2),g=0,_=!1,v=!0,y=0,b=0,x=0,S=()=>{let e=n.clientWidth,t=n.clientHeight;if(!e||!t)return;n.width=Math.round(e*h),n.height=Math.round(t*h),i.viewport(0,0,n.width,n.height);let[a,o,s,c]=function(e,t,n,r){let i=Math.max(n,r*t),a=i/t,[o=50,s=50]=getComputedStyle(e).objectPosition.split(` `).map(parseFloat);return[1/i,1/a,-(n-i)*o/100/i,-(r-a)*s/100/a]}(r,u,e,t);i.uniform2f(f,n.width,n.height),i.uniform4f(p,a/h,o/h,s,c)},C=e=>{g=requestAnimationFrame(C);let t=b?e-b:16;b=e,y+=Math.min(t,50)/1e3,i.uniform1f(m,y),i.drawArrays(i.TRIANGLES,0,3),(x=t>26?x+1:Math.max(0,x-1))>20&&h>.75&&(h=Math.max(.75,h*.75),x=0,S())},w=()=>{let e=_&&v&&!document.hidden;e&&!g?(b=0,S(),g=requestAnimationFrame(C)):!e&&g&&(cancelAnimationFrame(g),g=0)};new ResizeObserver(()=>g&&S()).observe(n),r.addEventListener(`load`,()=>{d(),g&&S()});let T=n.closest(`section`)??n;return new IntersectionObserver(([e])=>{v=e?.isIntersecting??!0,w()}).observe(T),document.addEventListener(`visibilitychange`,w),n.addEventListener(`webglcontextlost`,()=>{_=!1,w(),n.hidden=!0}),{start(){_=!0,w()},stop(){_=!1,w()}}}var r=document.querySelector(`[data-hero]`),i=r?.querySelector(`[data-scene-button]`),a=r?.querySelector(`[data-rain]`),o=r?.querySelector(`[data-ring]`);if(r&&i&&a&&o){let e=[`sun`,`rain`,`night`],t=window.matchMedia(`(prefers-reduced-motion: reduce)`),s=e=>r.querySelector(`[data-photo="${e}"]`),c=`sun`,l=!t.matches,u,d=async e=>{c=e;let i=s(e),o=e===`night`?[s(`night-off`),i]:[i];await Promise.all(o.map(async e=>{e.loading=`eager`,await e.decode().catch(()=>{})})),c===e&&(r.dataset.scene=e,r.classList.remove(`is-first`),p(),e===`rain`&&!t.matches?(u===void 0&&(u=n(a,i)),u?.start()):setTimeout(()=>r.dataset.scene!==`rain`&&u?.stop(),1600))},f=()=>d(e[(e.indexOf(c)+1)%e.length]),p=()=>{r.classList.remove(`is-turning`),l&&(o.getBoundingClientRect(),r.classList.add(`is-turning`))};o.addEventListener(`animationend`,()=>l&&void f()),i.hidden=!1,i.addEventListener(`click`,()=>{l=!1,f()});let m=!0,h=()=>r.classList.toggle(`is-paused`,!m||document.hidden);new IntersectionObserver(([e])=>{m=e?.isIntersecting??!0,h()},{rootMargin:`-35% 0px 0px`}).observe(r),document.addEventListener(`visibilitychange`,h),window.addEventListener(`load`,()=>{r.querySelectorAll(`[data-photo]`).forEach(e=>e.loading=`eager`)});let g=r.querySelector(`h1`);if(g){let e=()=>{r.style.removeProperty(`--fit`);let e=g.clientWidth/g.scrollWidth;e<1&&r.style.setProperty(`--fit`,(e*.99).toFixed(3))},t=``;new ResizeObserver(()=>{let n=`${r.clientWidth}x${r.clientHeight}`;n!==t&&(t=n,e())}).observe(r),document.fonts.ready.then(e)}s(c).decode().catch(()=>{}).then(()=>l&&p())}