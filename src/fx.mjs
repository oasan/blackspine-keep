// Шейдерные эффекты: пламя, порталы, паутина, частицы, дымка, след меча.
import * as THREE from 'three';
import { tex } from './assets.mjs';

export const clock = { value: 0 };
// Без постобработки (низкая графика) шейдеры сами переводят цвет для экрана — отсюда include в конце каждого.
export const NOISE = `
#ifndef OCT
#define OCT 4
#endif
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,v=0.;for(int i=0;i<OCT;i++){v+=a*noise(p);p=p*2.03+7.1;a*=.5;}return v+a-.03125;}`;
const VERT = `varying vec2 vUv;varying vec2 vU;varying float vSeed;void main(){vUv=vU=uv;vec4 w=modelMatrix*vec4(position,1.);vSeed=modelMatrix[3].x*1.7+modelMatrix[3].y;gl_Position=projectionMatrix*viewMatrix*w;}`;
const plane = new THREE.PlaneGeometry(1, 1);

const flameMat = new THREE.ShaderMaterial({
  uniforms: { t: clock }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VERT,
  fragmentShader: `uniform float t;varying vec2 vUv;varying float vSeed;${NOISE}
  void main(){vec2 p=vUv;float s=vSeed*3.1;p.x+=(noise(vec2(p.y*3.4-t*3.4,s))-.5)*.75*p.y;
  float n=fbm(vec2(p.x*4.+s,p.y*2.6-t*2.6));float w=.40*(1.-p.y*.9)*smoothstep(0.,.16,p.y+.03);
  float d=1.-smoothstep(0.,w+.02,abs(p.x-.5));float f=d*(1.2-p.y*1.05)+(n-.52)*1.9*(.25+p.y);f*=smoothstep(1.,.62,p.y)*smoothstep(0.,.06,p.y);
  float a=smoothstep(.12,.5,f);vec3 c=mix(vec3(1.,.16,.02),vec3(1.,.52,.10),smoothstep(.2,.65,f));c=mix(c,vec3(1.,.9,.55),smoothstep(.62,1.,f));
  gl_FragColor=vec4(c*a*2.,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`
});
const flameGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.42, 0);
export function flame(size = 1) { const m = new THREE.Mesh(flameGeo, flameMat); m.scale.set(size * 0.8, size, 1); m.renderOrder = 20; return m; }

export function glowSprite(color, size, opacity = 1) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.scale.setScalar(size); m.renderOrder = 21; return m;
}

export function portalSurface(color, dark) {
  const m = new THREE.Mesh(plane, new THREE.ShaderMaterial({
    uniforms: { t: clock, c: { value: new THREE.Color(color) }, d: { value: new THREE.Color(dark) }, power: { value: 1 } }, transparent: true, depthWrite: false, vertexShader: VERT,
    fragmentShader: `uniform float t,power;uniform vec3 c,d;varying vec2 vUv;varying float vSeed;${NOISE}
    void main(){vec2 p=(vUv-.5)*2.;vec2 q=p*vec2(1.,1.5);float r=length(p*vec2(1.,.92)),a=atan(q.y,q.x);
    float w=r*3.4-t*.9;vec2 k=mat2(cos(w),-sin(w),sin(w),cos(w))*q;float s=fbm(k*2.6+9.)+fbm(k*4.3-t*.25+3.);
    float ring=pow(.5001+.5*sin(a*3.+r*13.-t*2.6+s*3.),3.);
    vec3 col=mix(d,c,smoothstep(.45,1.3,s))+c*ring*.9*(1.-r*.6)+vec3(1.)*pow(max(0.,1.-r*1.7),3.)*.8;
    float arch=p.y<.1?abs(p.x):length(vec2(p.x,(p.y-.1)*1.12));float e=1.-smoothstep(.93,1.,arch);col+=c*smoothstep(.72,1.,arch)*1.4;
    gl_FragColor=vec4(col*(.35+power),e);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`
  }));
  m.renderOrder = 5; return m;
}

// Паутина горит снизу вверх с раскалённой кромкой, разрубленная — расползается.
export function webMesh() {
  const g = new THREE.Group();
  const uniforms = { t: clock, map: { value: tex.web }, burn: { value: 0 }, cut: { value: 0 }, light: { value: 1 }, shake: { value: 0 }, warm: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform float t,shake,cut;varying vec2 vUv;void main(){vUv=uv;vec3 p=position;float k=sin(uv.y*3.14)*sin(uv.x*3.14);
      p.z+=k*(sin(t*1.3+uv.y*4.)*.10+sin(t*41.)*shake*.25);p.x+=k*sin(t*37.)*shake*.12;
      float side=uv.x+(uv.y-.5)*.35>.5?1.:-1.;p.x+=side*cut*.45*(1.-abs(uv.x-.5)*2.);p.y-=cut*cut*1.4*(1.-uv.y*.6);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform sampler2D map;uniform float t,burn,cut,light,warm;varying vec2 vUv;${NOISE}
      void main(){vec4 m=texture2D(map,vUv);float l=dot(m.rgb,vec3(.33));float a=m.a*smoothstep(.12,.62,l);
      float n=fbm(vUv*vec2(6.,8.))*.55+vUv.y*.5;float th=burn*1.15-.06;float k=n-th;if(burn>0.&&k<0.)discard;
      float slash=abs(vUv.x+(vUv.y-.5)*.35-.5);if(cut>0.&&slash<cut*.22)discard;
      vec3 c=mix(vec3(.50,.58,.72),vec3(1.,.72,.42),warm)*l*light*1.25;
      if(burn>0.)c+=vec3(1.,.36,.06)*smoothstep(.13,0.,k)*5.*(.7+.3*sin(t*20.+vUv.x*30.));
      gl_FragColor=vec4(c,a*.92*(1.-smoothstep(.3,1.,cut)));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`
  });
  [[0, 0, 1, 1], [-0.9, 0.5, 0.96, -1], [0.75, -0.45, 1.02, 1]].forEach(([z, yaw, s, flip], i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 6.5, 12, 16), mat); m.position.set(i ? (i - 1.5) * 0.5 : 0, 3.05, z); m.rotation.y = yaw; m.scale.set(s * flip, s, 1); m.renderOrder = 8 + i; g.add(m);
  });
  g.userData = uniforms; return g;
}

// Дымка у пола
export function mist(width, height, color, strength) {
  const m = new THREE.Mesh(plane, new THREE.ShaderMaterial({
    uniforms: { t: clock, c: { value: new THREE.Color(color) }, k: { value: strength } }, transparent: true, depthWrite: false, vertexShader: VERT,
    fragmentShader: `uniform float t,k;uniform vec3 c;varying vec2 vU;varying float vSeed;${NOISE}
    void main(){vec2 vUv=clamp(vU,0.,1.);float n=fbm(vec2(vUv.x*9.+t*.10+vSeed,vUv.y*2.-t*.03))*fbm(vec2(vUv.x*5.-t*.06,vUv.y*2.+vSeed));
    float a=n*2.4*k*pow(1.-vUv.y,1.5)*smoothstep(0.,.12,vUv.y)*smoothstep(0.,.08,vUv.x)*smoothstep(1.,.92,vUv.x);gl_FragColor=vec4(c,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`
  }));
  m.scale.set(width, height, 1); m.renderOrder = 12; return m;
}
// Косой столб лунного света
export function shaft(width, height, color, strength) {
  const m = new THREE.Mesh(plane, new THREE.ShaderMaterial({
    uniforms: { t: clock, c: { value: new THREE.Color(color) }, k: { value: strength } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VERT,
    fragmentShader: `uniform float t,k;uniform vec3 c;varying vec2 vU;varying float vSeed;${NOISE}
    void main(){vec2 vUv=clamp(vU,0.,1.);float x=vUv.x;float r=.55+.45*noise(vec2(x*9.+t*.12,vSeed));float a=smoothstep(0.,.3,x)*smoothstep(1.,.7,x)*pow(vUv.y,.8)*smoothstep(0.,.25,vUv.y)*r*k;gl_FragColor=vec4(c*a,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`
  }));
  m.scale.set(width, height, 1); m.renderOrder = 11; return m;
}

export class Particles {
  constructor(scene, max, additive) {
    this.max = max; this.n = 0; this.list = []; this.keep = 1;
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    this.scale = { value: 1 };
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex.glow }, scale: this.scale }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute float size;attribute vec4 color;uniform float scale;varying vec4 vC;void main(){vC=color;vec4 v=modelViewMatrix*vec4(position,1.);gl_PointSize=size*scale/-v.z;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `uniform sampler2D map;varying vec4 vC;void main(){float a=texture2D(map,gl_PointCoord).a;gl_FragColor=vec4(vC.rgb,vC.a*a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`
    });
    this.mesh = new THREE.Points(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 25 : 14; scene.add(this.mesh);
  }
  // o: x y z vx vy vz life size color grow gravity drag alpha
  add(o) { if (this.keep < 1 && Math.random() > this.keep) return; if (this.list.length >= this.max) this.list.shift(); this.list.push({ z: 0, vx: 0, vy: 0, vz: 0, life: 1, size: 0.1, grow: 0, gravity: 0, drag: 0, alpha: 1, color: [1, 1, 1], floor: -Infinity, ...o, t: 0 }); }
  update(dt) {
    let n = 0;
    this.list = this.list.filter(p => (p.t += dt) < p.life);
    for (const p of this.list) {
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.gravity * dt; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; }
      const u = p.t / p.life;
      this.pos.set([p.x, p.y, p.z], n * 3); this.col.set([...p.color, p.alpha * Math.min(1, u * 12) * (1 - u) ** 0.8], n * 4); this.size[n++] = p.size + p.grow * p.t;
    }
    this.geo.setDrawRange(0, n); for (const a of ['position', 'color', 'size']) this.geo.attributes[a].needsUpdate = true;
  }
}

// Лента, тянущаяся за клинком
export class Trail {
  constructor(scene, n = 60) {
    this.n = n; this.pts = []; const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('a', new THREE.BufferAttribute(new Float32Array(n * 2), 1));
    const idx = []; for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx);
    this.color = { value: new THREE.Color(0.7, 0.85, 1.2) };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { c: this.color }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float a;varying float v;void main(){v=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;varying float v;void main(){gl_FragColor=vec4(c*v*1.5,v);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 22; scene.add(this.mesh);
  }
  update(base, tip, on, dt) {
    if (on) {                                      // дуга вместо ломаной: промежуточные точки держат длину клинка
      const L = this.pts[0], len = tip.distanceTo(base); if (L) for (let i = 1; i < 5; i++) { const b = L.base.clone().lerp(base, i / 5), d = L.tip.clone().sub(L.base).lerp(tip.clone().sub(base), i / 5).setLength(len); this.pts.unshift({ base: b, tip: b.clone().add(d), t: dt * (1 - i / 5) }); }
      this.pts.unshift({ base: base.clone(), tip: tip.clone(), t: 0 });
    }
    this.pts.forEach((p, i) => p.t += i || !on ? dt : 0); this.pts = this.pts.filter(p => p.t < 0.13).slice(0, this.n);
    const pos = this.geo.attributes.position.array, a = this.geo.attributes.a.array;
    for (let i = 0; i < this.n; i++) {
      const p = this.pts[Math.min(i, this.pts.length - 1)]; if (!p) break;
      p.base.toArray(pos, i * 6); p.tip.toArray(pos, i * 6 + 3); const k = (1 - p.t / 0.13); a[i * 2] = 0; a[i * 2 + 1] = i < this.pts.length ? k * k : 0;
    }
    this.mesh.visible = this.pts.length > 1; this.geo.attributes.position.needsUpdate = this.geo.attributes.a.needsUpdate = true;
  }
}
