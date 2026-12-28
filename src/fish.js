import * as T from 'three'
const { sin, cos, PI } = Math
// Desktop Swimmer.cpp stations and fin equations in centimetres, nose along -Z.
export function parrotfish(texture) {
  const group = new T.Group(),
    tail = new T.Group(),
    wings = []
  group.scale.setScalar(0.01)
  group.add(tail)
  tail.position.z = 8
  const profile = new T.CatmullRomCurve3(
    [
      [1.12, 0.54, 0],
      [1.43, 0.93, 0],
      [2.38, 1.63, 0.05],
      [3.51, 2.37, 0.12],
      [4.37, 3.03, 0.19],
      [4.78, 3.48, 0.16],
      [4.87, 3.65, 0.07],
      [4.62, 3.58, 0.04],
      [4.18, 3.28, 0.02],
      [3.64, 2.85, -0.02],
      [2.92, 2.34, -0.18],
      [1.86, 1.65, -0.46],
      [0.02, 0.02, -0.85],
    ].map((p) => new T.Vector3(...p)),
    false,
    'catmullrom',
  )
  texture.colorSpace = T.SRGBColorSpace
  function surface(parent, n, m, formula, material) {
    const pos = [],
      uv = [],
      index = []
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          v = j / m
        pos.push(...formula(u, v))
        uv.push(u, (1 + cos(2 * PI * v)) / 2)
        const a = j * (n + 1) + i
        if (i < n && j < m) index.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1)
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(index)
    g.computeVertexNormals()
    material.side = T.DoubleSide
    parent.add(new T.Mesh(g, material))
  }
  surface(
    group,
    72,
    48,
    (u, v) => {
      const r = profile.getPoint(u)
      return [r.y * sin(2 * PI * v), r.z + r.x * cos(2 * PI * v), 8 - 23 * u]
    },
    new T.MeshPhongMaterial({ map: texture, shininess: 22, specular: 0x23464c }),
  )
  function fin(parent, rays, fn, palette) {
    const mat = palette.map((color) => new T.MeshPhongMaterial({ color, shininess: 28 }))
    for (let i = 0; i < rays; i++) {
      for (const [a, b, c, d, k] of [
        [0, 0.15, 0, 0.91, 1],
        [0.15, 1, 0, 0.91, 0],
        [0, 1, 0.91, 1, 2],
      ]) {
        surface(parent, 2, 4, (u, v) => fn((i + a + u * (b - a)) / rays, c + v * (d - c)), mat[k])
      }
    }
  }
  const teal = [0x04aeaa, 0x053e62, 0x41ffff]
  fin(
    tail,
    14,
    (u, v) => {
      const t = 2 * u - 1
      return [0.23 * sin(PI * v), t * (1.02 + v * (3.05 + 1.45 * t * t)), v * (5 + 2.65 * t * t) - 0.6]
    },
    [0x09ab9a, 0xf99350, 0x68ffff],
  )
  for (const s of [-1, 1]) {
    fin(
      group,
      14,
      (u, v) => {
        const x = -5 + (s === 1 ? 14.8 : 7.8) * u,
          r = profile.getPoint((x + 8) / 23)
        return [
          0,
          r.z + s * (r.x - 0.35 + v * (2.4 - 1.8 * u + 0.35 * sin(PI * u))),
          v * (3.3 - 2 * u) - x,
        ]
      },
      s === 1 ? [0xfc503d, 0xffbd45, 0xff8825] : teal,
    )
    const wing = new T.Group()
    wing.position.set(s * 3.32, -0.46, -6)
    wings.push(wing)
    group.add(wing)
    fin(
      wing,
      7,
      (u, v) => [
        s * (v * (2.45 - u) + 0.55 * sin(PI * v)),
        u - 0.5 + v * (3.2 * u - 2.6),
        v * (4.9 + 1.1 * sin(PI * u)),
      ],
      teal,
    )
    for (const [x, y, z, r, color] of [
      [2.31, 1.5, 10.26, 0.975, 0x022849],
      [2.51, 1.57, 10.31, 0.795, 0xffbd36],
      [2.69, 1.63, 10.36, 0.58, 0x061829],
      [2.97, 1.86, 10.55, 0.12, 0xffffff],
    ]) {
      const eye = new T.Mesh(new T.SphereGeometry(r, 16, 12), new T.MeshBasicMaterial({ color }))
      eye.position.set(s * x, y, -z)
      eye.scale.x = 0.38
      group.add(eye)
    }
  }
  return {
    group,
    animate(t, rate) {
      tail.rotation.y = 0.52 * sin(t * 15) - rate * 0.13
      wings.forEach((w, i) => {
        w.rotation.z = (2 * i - 1) * (0.45 + 0.36 * sin(t * 9))
        w.rotation.y = (2 * i - 1) * (0.26 + 0.24 * cos(t * 9))
      })
    },
  }
}
