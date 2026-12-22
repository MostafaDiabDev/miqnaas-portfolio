var N=new URL(".",import.meta.url),{min:d,max:b,abs:K,exp:q,sin:M,cos:O}=Math,H=`#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = vec2(p.x, -p.y) * .5 + .5; gl_Position = vec4(p, 0., 1.); }`,W=`#version 300 es
precision highp float;
uniform sampler2D photo, maps; uniform vec2 m; uniform float t; uniform int kind;
in vec2 uv; out vec4 colour;
float tile(vec2 p, float x, float y) { return texture(maps, (clamp(p, .003, .997) + vec2(x, y)) / vec2(3., 2.)).r; }
float band(float x, float at, float w) { x = (x - at) / w; return exp(-x * x); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void main() {
  // Look around the scene: near things shift against far ones. The slight zoom hides the borders.
  vec2 q = (uv - .5) * .97 + .5, view = m * vec2(.013, .015), p = q;
  for (int i = 0; i < 7; i++) p = mix(p, q - view * (tile(p, 0., 0.) - .45), .75);
  vec3 s = vec3(0., tile(p, 1., 0.), tile(p, 2., 0.)), k = vec3(tile(p, 0., 1.), tile(p, 1., 1.), tile(p, 2., 1.));
  if (kind == 0) p -= view * .45 * k.b;                          // light bends through the bottle
  vec3 col = pow(texture(photo, p).rgb, vec3(2.2));
  vec3 n = vec3(s.gb * 2. - 1., 0.); n.z = sqrt(max(.05, 1. - dot(n.xy, n.xy)));
  vec3 rest = normalize(vec3(.35, -.45, .9)), light = normalize(vec3(.35 + m.x * 1.1, -.45 + m.y * .9, .9));
  float shade = (.35 + max(dot(n, light), 0.)) / (.35 + max(dot(n, rest), 0.));
  col *= mix(1., clamp(shade, .45, 2.1), kind == 1 ? .8 : kind == 0 ? .55 - .4 * k.b : .6);
  vec3 h = normalize(light + vec3(0., 0., 1.)), h0 = normalize(rest + vec3(0., 0., 1.));
  float move = min(1., length(m) * 1.6), spec = pow(max(dot(n, h), 0.), 60.) - pow(max(dot(n, h0), 0.), 60.);
  if (kind == 0) {
    float beam = band(dot(uv, normalize(vec2(.45, .9))), .60 + m.x * .22 - m.y * .08, .13);
    col *= 1. + k.g * move * (beam * .75 - .18);
    col += k.r * (1. - k.b) * max(spec, 0.) * vec3(1., .80, .62) * .30;
    col += k.b * band(p.x, .365 + m.x * .05, .012) * move * vec3(1., .55, .18) * .35;
    for (float i = 0.; i < 12.; i++) {                           // dust, only where the beam passes
      vec2 a = vec2(hash(vec2(i, 1.)), hash(vec2(i, 7.))), g = fract(a + vec2(t * .006 * (.5 + a.y), -t * .010 * (.4 + a.x))) - uv - view * (1. + a.x);
      col += k.g * (.25 + beam) * vec3(1., .62, .42) * .10 * smoothstep(.0032, .0004, length(g * vec2(1.5, 1.)));
    }
  } else if (kind == 1) {
    float sweep = band(dot(uv, normalize(vec2(.8, .6))), .72 + m.x * .42, .16);
    col *= 1. + (1. - k.g) * move * (sweep * .55 - .14);
    float foil = smoothstep(.35, .8, k.r);
    col += foil * band(dot(uv, normalize(vec2(1., .5))), .80 + m.x * .30 + m.y * .10, .07) * move * vec3(1., .46, .16) * 1.5;
  } else {
    float line = dot(uv, normalize(vec2(1., .42)));
    float glare = band(line, .62 + m.x * .34, .050) + .5 * band(line, .74 + m.x * .34, .014);
    col += k.b * glare * move * vec3(.80, .88, 1.) * .13;
    col += (1. - k.b) * k.r * max(spec, 0.) * vec3(.9, .95, 1.) * .35;
    col *= 1. + k.g * move * (band(dot(uv, normalize(vec2(-.5, 1.))), .42 - m.x * .30, .22) * .55 - .12);
  }
  colour = vec4(pow(max(col, 0.), vec3(1. / 2.2)), 1.);
}`;async function Y(e){let n=e.createProgram(),a=e.getExtension("KHR_parallel_shader_compile");for(let[o,r]of[[e.VERTEX_SHADER,H],[e.FRAGMENT_SHADER,W]]){let t=e.createShader(o);e.shaderSource(t,r),e.compileShader(t),e.attachShader(n,t)}for(e.bindAttribLocation(n,0,"p"),e.linkProgram(n);a&&!e.isContextLost()&&!e.getProgramParameter(n,a.COMPLETION_STATUS_KHR);)await new Promise(o=>setTimeout(o,16));if(!e.getProgramParameter(n,e.LINK_STATUS))throw Error(e.getProgramInfoLog(n)||"shader");return e.useProgram(n),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0),o=>e.getUniformLocation(n,o)}function X(e,n,a){e.activeTexture(e.TEXTURE0+n),e.bindTexture(e.TEXTURE_2D,e.createTexture()),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,a);for(let[o,r]of[[e.TEXTURE_MIN_FILTER,e.LINEAR],[e.TEXTURE_MAG_FILTER,e.LINEAR],[e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE],[e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE]])e.texParameteri(e.TEXTURE_2D,o,r)}var B=async e=>{let n=await fetch(e);if(!n.ok)throw Error(e);return createImageBitmap(await n.blob())},C=()=>new Promise(e=>(window.requestIdleCallback||setTimeout)(e,{timeout:600})),L=!1;function j(e,n,a){let o,r,t,v=0,f=0,h=0,u=!1,y=!1,s=!1,w=0,E=0,P=0,g=0,l=0,p=0,x=0,T=new IntersectionObserver(([i])=>{!i.isIntersecting||y||L||(y=!0,T.disconnect(),G().catch(()=>{s=!0,t?.remove()}))},{rootMargin:"120%"}),I=new IntersectionObserver(([i])=>{u=i.isIntersecting,u&&A()});T.observe(a),I.observe(a);async function G(){let[i,m]=await Promise.all([B(e.currentSrc||e.src),B(new URL(`${n+1}-map.webp`,N))]);if(s)return;t=document.createElement("canvas");let c=d(1,b(.5,a.clientHeight*d(devicePixelRatio,1.5)/i.height));if(t.width=i.width*c,t.height=i.height*c,t.className="live",t.setAttribute("aria-hidden","true"),t.style.objectPosition=e.style.objectPosition,o=t.getContext("webgl2",{alpha:!1,antialias:!1,powerPreference:"high-performance"}),!o)throw Error("WebGL2 unavailable");if(r=await Y(o),await C(),s||(X(o,0,i),await C(),s))return;X(o,1,m),i.close(),m.close(),o.viewport(0,0,t.width,t.height),o.uniform1i(r("photo"),0),o.uniform1i(r("maps"),1),o.uniform1i(r("kind"),n);let _=r("m"),k=r("t");r={m:_,time:k},t.addEventListener("webglcontextlost",()=>{s=!0,t.remove()}),U(),e.after(t),requestAnimationFrame(()=>t.classList.add("on")),A()}function U(){o.uniform2f(r.m,w,E),o.uniform1f(r.time,h),o.drawArrays(o.TRIANGLES,0,3)}function A(){t&&u&&!s&&!v&&!document.hidden&&(f=0,v=requestAnimationFrame(S))}function S(i){if(v=0,!u||s||document.hidden)return;if(L){s=!0,t.classList.remove("on");return}let m=f?i-f:16,c=d(100,m);f=i,h+=c/1e3,l=b(0,l-c);let _=l?P:M(h*.55)*.55,k=l?g:O(h*.41)*.35,z=1-q(-c/(l?130:900));if(w+=(_-w)*z,E+=(k-E)*z,U(),m<1e3&&(x++,p+=m>60?3:m>26?1:0),p>24){if(t.width<800||m>60){L=s=!0,t.classList.remove("on");return}t.width*=.55,t.height*=.55,o.viewport(0,0,t.width,t.height),x=p=0}else x>60&&(x=p=0);v=requestAnimationFrame(S)}let F=(i,m)=>{let c=a.getBoundingClientRect();P=b(-1,d(1,(i-c.left)/c.width*2-1)),g=b(-1,d(1,(m-c.top)/c.height*2-1)),l=2200},R=new AbortController,D={passive:!0,signal:R.signal};return a.addEventListener("pointermove",i=>{i.pointerType!=="touch"&&F(i.clientX,i.clientY)},D),a.addEventListener("touchmove",i=>F(i.touches[0].clientX,i.touches[0].clientY),D),document.addEventListener("visibilitychange",A,{signal:R.signal}),()=>{s=!0,R.abort(),I.disconnect(),T.disconnect(),cancelAnimationFrame(v),o?.getExtension("WEBGL_lose_context")?.loseContext(),t?.remove()}}export{j as enliven};
