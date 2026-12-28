import * as T from 'three'
import { parrotfish } from './fish.js'
const { cos, sin, PI, max, min, hypot } = Math
const V = (...p) => new T.Vector3(...p)
const water = `
vec3 sea(vec3 d){
  float ray=pow(max(0.,dot(d,normalize(vec3(-.45,.72,-.2)))),4.);
  float stripes=sin(18.*d.x+5.*d.z+time*.21)+.55*sin(39.*d.x+11.*d.z+time*.38)+.28*sin(97.*d.x+27.*d.z);
  vec3 glow=mix(vec3(.018,.137,.203),vec3(.055,.55,.67),smoothstep(-.6,.76,d.y));
  return glow+vec3(.26,.42,.38)*(ray+.095*stripes*(.74+d.y));
}`
const vertex = `
varying vec3 pos,n,tint;
uniform float time;
void main(){
  vec4 p=vec4(position,1.);
  vec3 normalW=normal;
  tint=vec3(1.);
  #ifdef USE_INSTANCING
    p=instanceMatrix*p;
    mat3 r=mat3(instanceMatrix);
    normalW=r*(normal/vec3(dot(r[0],r[0]),dot(r[1],r[1]),dot(r[2],r[2])));
    tint=instanceColor;
  #endif
  #ifdef ROCK
    vec3 q=p.xyz;
    p.xyz+=normalize(normalW)*(.047*sin(7.*q.y+q.x*4.)*sin(6.*q.z+q.y)+.025*sin(11.*q.x+q.z*9.));
  #endif
  pos=p.xyz;
  n=normalW;
  gl_Position=projectionMatrix*viewMatrix*p;
}`
const fragment = `
varying vec3 pos,n,tint;
uniform float time;
uniform sampler2D pattern;
${water}
void main(){
  vec3 q=pos;
  vec3 N=normalize(n);
  vec3 D=normalize(q-cameraPosition);
  float dist=length(q-cameraPosition);
  vec3 col=tint;
  #ifdef ROCK
    vec3 tri=pow(abs(N),vec3(4.)); tri/=max(.001,tri.x+tri.y+tri.z);
    vec3 t=texture2D(pattern,q.yz*.43).rgb*tri.x+texture2D(pattern,q.xz*.43).rgb*tri.y+texture2D(pattern,q.xy*.43).rgb*tri.z;
    col*=t*1.26;
    N=normalize(.34*N+.66*normalize(cross(dFdx(pos),dFdy(pos))));
    col=mix(col,col*vec3(.53,1.4,1.05),smoothstep(.38,.95,N.y)*.8);
  #endif
  #ifdef SAND
    col=texture2D(pattern,q.xz*.24).rgb*vec3(.94,1.1,1.22);
  #endif
  vec2 a=(q.xz+vec2(.44,.23)*q.y)*7.;
  float g=sin(a.x+time*.75+sin(a.y))+cos(a.y-time*.65+sin(a.x*.8))+sin(a.x*.96+a.y*.62-time*.37);
  float sun=pow(max(0.,1.-abs(g)*1.45),3.)+.18*sin(g);
  float light=max(0.,dot(N,vec3(-.38,.87,.31)));
  col*=vec3(.37,.57,.69)*(.68+.32*N.y)+vec3(.72,.68,.59)*light*(1.+sun*.86);
  col+=vec3(.08,.19,.19)*pow(1.-abs(dot(N,D)),3.)*max(0.,N.y+.38);
  col*=.84+.16*smoothstep(-1.6,.1,q.y);
  #ifdef CORAL
    col*=vec3(1.25,1.07,1.);
    vec3 trans=exp(-dist*vec3(.20,.15,.13));
  #else
    vec3 trans=exp(-dist*vec3(.33,.185,.15));
  #endif
  gl_FragColor=vec4(mix(sea(D),col,trans),1.);
}`
export async function ocean(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false })
  renderer.setPixelRatio(min(window.devicePixelRatio, 1.6))
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(53, 1, 0.008, 65)
  const eye = new T.PerspectiveCamera(85, 1, 0.005, 48)
  const target = new T.WebGLRenderTarget(256, 256)
  const data = new Uint8Array(256 * 256 * 4)
  const textures = await Promise.all(
    ['Fish', 'Rock', 'Sand'].map((name) => new T.TextureLoader().loadAsync('assets/' + name + '.webp')),
  )
  for (const tex of textures) {
    tex.wrapT = tex.wrapS = T.RepeatWrapping
    tex.anisotropy = 2
  }
  const time = { value: 0 }
  function material(kind, tex) {
    return new T.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      defines: { [kind]: 1 },
      uniforms: { time, pattern: { value: tex } },
    })
  }
  const stone = material('ROCK', textures[1]),
    sand = material('SAND', textures[2]),
    plant = material('CORAL', textures[1])
  const sky = new T.Mesh(
    new T.SphereGeometry(36, 24, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      uniforms: { time },
      vertexShader:
        'varying vec3 d;void main(){d=position-cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec3 d;uniform float time;' +
        water +
        'void main(){gl_FragColor=vec4(sea(normalize(d)),1.);}',
    }),
  )
  scene.add(sky, new T.HemisphereLight(0xe1ffff, 0x78aec4, 1.55))
  const sun = new T.DirectionalLight(0xfff7dd, 2)
  sun.position.set(-4, 6, 1)
  scene.add(sun)
  const fish = parrotfish(textures[0])
  scene.add(fish.group)
  const floor = new T.PlaneGeometry(48, 48, 110, 110).rotateX(-PI / 2)
  const p = floor.attributes.position
  for (let i = 0; i < p.count; i++)
    p.setY(i, -1.58 + 0.12 * sin(p.getX(i) * 1.5) + 0.18 * cos(p.getZ(i) * 1.1))
  floor.computeVertexNormals()
  scene.add(new T.Mesh(floor, sand))
  const rocks = new T.IcosahedronGeometry(1, 1),
    bulbs = new T.SphereGeometry(1, 7, 5)
  const stems = new T.CylinderGeometry(0.6, 1, 1, 6)
  const reef = new T.Group()
  scene.add(reef)
  const dustGeo = new T.BufferGeometry()
  const dust = new T.Points(
    dustGeo,
    new T.PointsMaterial({
      color: 0xb4ffff,
      size: 0.008,
      transparent: true,
      opacity: 0.33,
      depthWrite: false,
    }),
  )
  scene.add(dust)
  const obstacles = []
  function generate(seed) {
    while (reef.children.length) {
      const mesh = reef.children[0]
      mesh.dispose()
      reef.remove(mesh)
    }
    obstacles.length = 0
    let state = seed
    const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
    const range = (a, b) => a + (b - a) * rand(),
      pick = (array) => array[Math.floor(array.length * rand())]
    const matrix = new T.Object3D(),
      batches = [[], [], []]
    function add(i, at, scale, color, dir = null) {
      matrix.position.copy(at)
      matrix.scale.copy(scale)
      matrix.rotation.set(0, 0, 0)
      if (dir) matrix.quaternion.setFromUnitVectors(V(0, 1, 0), dir)
      matrix.updateMatrix()
      // Shader uses display colour for custom water absorption.
      batches[i].push([matrix.matrix.clone(), new T.Color(color).convertLinearToSRGB()])
    }
    function rock(x, y, z, r, h, d) {
      add(0, V(x, y, -z), V(r, h, d), pick([0xdae8f0, 0xb5d5cf, 0xeeddc5, 0xd6c8c9]))
      obstacles.push({ x, y, z, r, h, d })
    }
    function branch(root, axis, len, rad, color, depth) {
      const end = root.clone().addScaledVector(axis, len)
      add(2, root.clone().lerp(end, 0.5), V(rad, len * 1.08, rad), color, axis)
      if (!depth) {
        add(1, end, V(rad * 0.85, rad * 1.1, rad * 0.85), 0xffcb95)
        return
      }
      for (const s of [-1, 1]) {
        const dir = axis
          .clone()
          .multiplyScalar(0.55)
          .add(V(0.51 * s + range(-0.25, 0.25), range(0.05, 0.62), range(-0.55, 0.55)))
          .normalize()
        branch(end, dir, len * range(0.62, 0.94), rad * 0.77, color, depth - 1)
      }
    }
    function garden(x, y, z, size) {
      const shade = pick([0xff6044, 0xf34667, 0xff9749, 0xf15b38, 0xf78997, 0xf5be68])
      for (let j = 0; j < 5; j++) {
        const base = V(x + range(-0.22, 0.22) * size, y - 0.06, -z + range(-0.23, 0.23) * size)
        branch(
          base,
          V(range(-0.6, 0.6), 1, range(-0.5, 0.5)).normalize(),
          range(0.11, 0.26) * size,
          0.038 * size,
          shade,
          3,
        )
      }
      for (let i = 0; i < 8; i++) {
        const r = range(0.09, 0.28) * size
        add(
          1,
          V(x + range(-0.16, 0.16) * size, y - 0.15 + i * 0.029 * size, -z + range(-0.16, 0.16) * size),
          V(r, 0.031 * size, r * 0.84),
          pick([0xdd4967, 0xe6624c, 0xff895d, 0xc65db3]),
          V(range(-0.26, 0.26), 1, range(-0.27, 0.27)).normalize(),
        )
      }
    }
    function outcrop(x, z, r, top) {
      const h = (top + 1.9) * 0.5
      rock(x, top - h, z, r, h, r * 0.93)
      for (let j = 0; j < 6; j++) {
        const a = j * 1.047,
          q = r * range(0.4, 0.72),
          b = top - range(0.4, 1.46)
        rock(x + 0.77 * r * cos(a), b - 0.63, z + 0.77 * r * sin(a), q, 0.84, q * 0.93)
      }
      garden(x, top - 0.07, z, min(1.6, r * 1.3))
    }
    outcrop(0.23, 3.2, 0.78, 0.23)
    for (let i = 0; i < 19; i++) {
      const a = (i / 19) * 2 * PI,
        r = range(7.8, 9.2)
      outcrop(r * cos(a), r * sin(a), range(1.02, 1.65), range(0.2, 2.15))
    }
    for (let side of [-1, 1]) {
      for (let i = 0; i < 5; i++)
        outcrop(side * range(2.5, 3.9), i * 2.28 - 5.2, range(0.59, 1.17), range(-0.45, 1.05))
      outcrop(1.28 * side, 1.1, 0.58, -0.42)
      outcrop(1.57 * side, -2.85, 0.7, 0.44)
    }
    // Fractured arch and an encircling reef wall.
    for (let i = 0; i < 5; i++) {
      const a = (i * PI) / 4
      rock(1.67 * cos(a), 0.5 + 1.28 * sin(a), -2.85, 0.78, 0.61, 0.79)
    }
    for (let i = 0; i < 50; i++) {
      const a = (i * PI) / 25
      rock(11 * cos(a), 0.08, 11 * sin(a), range(1.5, 2.55), range(2.8, 5.7), range(1.5, 2.55))
    }
    for (let i = 0; i < 450; i++) {
      const x = range(-10, 10),
        z = range(-10, 10),
        r = range(0.06, 0.45)
      rock(x, -1.53, z, r, r * 0.83, r)
      for (let j = 0; j < 4; j++) {
        const h = range(0.14, 0.58)
        add(
          1,
          V(x, -1.54 + h * 0.64, -z),
          V(0.038, h, 0.076),
          pick([0x3eb19d, 0x8cb355, 0x228e79]),
          V(range(-0.5, 0.5), 1, range(-0.55, 0.55)).normalize(),
        )
      }
    }
    for (const [i, batch] of batches.entries()) {
      const mesh = new T.InstancedMesh([rocks, bulbs, stems][i], i ? plant : stone, batch.length)
      batch.forEach(([m, c], j) => {
        mesh.setMatrixAt(j, m)
        mesh.setColorAt(j, c)
      })
      reef.add(mesh)
    }
    dustGeo.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        Float32Array.from({ length: 10998 }, (_, i) => range(-1, 1) * (i % 3 == 1 ? 3 : 11)),
        3,
      ),
    )
  }
  function capture(p, eyes, t) {
    time.value = t
    fish.group.visible = false
    dust.visible = false
    renderer.setRenderTarget(target)
    eye.rotation.set(p.pitch, -p.yaw, 0, 'YXZ')
    for (let side = 0; side < 2; side++) {
      eye.position
        .set(side * 0.06 - 0.03, 0.02, -0.12)
        .applyQuaternion(eye.quaternion)
        .add(V(p.x, p.y, -p.z))
      renderer.render(scene, eye)
      renderer.readRenderTargetPixels(target, 0, 0, 256, 256, data)
      for (let i = 0; i < 65536; i++) {
        const j = (i ^ 65280) * 4
        eyes[side * 65536 + i] = Math.round(0.6 * data[j + 1] + 0.4 * data[j + 2])
      }
    }
    renderer.setRenderTarget(null)
    fish.group.visible = dust.visible = true
  }
  function draw(p, t, view) {
    time.value = t
    const pos = fish.group.position.set(p.x, p.y, -p.z)
    fish.group.rotation.set(p.pitch, -p.yaw, -p.yawRate * 0.18, 'YXZ')
    fish.animate(t, p.yawRate)
    dust.position.y = 0.18 * sin(t * 0.43)
    const a = p.yaw + view.angle
    const offset = V(sin(a) * cos(view.tilt), sin(view.tilt), -cos(a) * cos(view.tilt))
    // Retract the spectator camera before a reef face can obscure the fish.
    let dist = view.dist
    for (const b of obstacles) {
      if (Math.abs(p.x - b.x) > dist + b.r + 0.12 || Math.abs(p.z - b.z) > dist + b.d + 0.12) continue
      const dx = (p.x - b.x) / (b.r + 0.065),
        dy = (p.y - b.y) / (b.h + 0.065),
        dz = (p.z - b.z) / (b.d + 0.065)
      const vx = offset.x / (b.r + 0.065),
        vy = offset.y / (b.h + 0.065),
        vz = -offset.z / (b.d + 0.065)
      const a = vx * vx + vy * vy + vz * vz,
        m = vx * dx + vy * dy + vz * dz
      const delta = m * m - a * (dx * dx + dy * dy + dz * dz - 1)
      if (m < 0 && delta > 0) dist = min(dist, max(0.245, (-m - Math.sqrt(delta)) / a))
    }
    camera.position.copy(pos).addScaledVector(offset, dist)
    camera.lookAt(
      pos
        .clone()
        .addScaledVector(V(sin(p.yaw), 0, -cos(p.yaw)), dist * 0.112)
        .add(V(0, dist * 0.047, 0)),
    )
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (w && h && camera.aspect !== w / h) {
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    if (
      canvas.width !== Math.floor(w * renderer.getPixelRatio()) ||
      canvas.height !== Math.floor(h * renderer.getPixelRatio())
    )
      renderer.setSize(w, h, false)
    renderer.render(scene, camera)
  }
  return { draw, generate, capture, obstacles }
}
