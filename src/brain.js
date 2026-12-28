import * as ort from 'onnxruntime-web/wasm'
const { cos, sin, min, max, abs } = Math
const tensor = (a, dims = [1, a.length]) => new ort.Tensor('float32', Float32Array.from(a), dims)
const triples = () => [0, 0, 0]
const clamp = (v, limit) => min(limit, max(-limit, v))
export async function loadBrain() {
  ort.env.wasm.numThreads = 1
  ort.env.wasm.wasmPaths = new URL('./', location.href).href
  const [
    forecast,
    motor,
    patch,
    {
      instance: { exports: w },
    },
  ] = await Promise.all([
    ...['forecast', 'motor', 'patch'].map((name) =>
      ort.InferenceSession.create('assets/' + name + '.onnx', { executionProviders: ['wasm'] }),
    ),
    fetch('reef.wasm')
      .then((r) => r.arrayBuffer())
      .then((b) =>
        WebAssembly.instantiate(b, {
          env: {
            abort() {
              throw Error('Stereo error')
            },
          },
        }),
      ),
  ])
  const buffer = w.memory.buffer
  const history = new Uint8Array(131072 * 4),
    eyes = new Uint8Array(buffer, w.input(), 131072)
  const image = new ort.Tensor('uint8', new Uint8Array(262144), [1, 4, 256, 256])
  const routes = new Float32Array(9 * 24 * 3)
  const samples = new ort.Tensor('float32', new Float32Array(buffer, w.patches(), 48 * 121), [48, 121])
  const risks = new Float32Array(buffer, w.risks(), 9),
    confidence = new Float32Array(buffer, w.weights(), 24)
  const map = new Float32Array(buffer, w.points(), 32768)
  let speed, accel, rates, act, error, rw, rm, t, lastTurn
  function reset() {
    w.clear()
    speed = accel = t = lastTurn = 0
    rates = triples()
    act = [0, 0, 0, 0]
    error = triples()
    rw = triples()
    rm = triples()
  }
  reset()
  async function decide(pose) {
    const { x, y, z, yaw, pitch } = pose
    const matches = w.scan()
    const desc = (await patch.run({ patches: samples })).out.data
    for (let i = 0; i < 24; i++) {
      let dot = 0
      for (let j = i * 32; j < i * 32 + 32; j++) dot += desc[j] * desc[j + 768]
      confidence[i] = dot
    }
    const n = w.fuse(x, y, z, yaw, pitch)
    const offset = (t % 4) * eyes.length
    if (!t) history.set(eyes)
    image.data.set(eyes)
    const old = t < 4 ? 0 : offset
    image.data.set(history.subarray(old, old + eyes.length), eyes.length)
    history.set(eyes, offset)
    const depth = 15.5 - y
    const sensors = tensor([
      depth,
      25 - 0.38 * depth,
      accel + 9.81 * sin(pitch),
      speed * rates[2],
      9.81 * cos(pitch),
      -rates[0],
      -rates[1],
      rates[2],
      22e-6 * cos(yaw),
      -22e-6 * sin(yaw),
      -43e-6,
      ...act,
    ])
    // A free swim has no goal sphere. Compare nine candidate paths against
    // the visual forecast and persistent occupancy along each bearing.
    const level = clamp(-pitch * 2 - y * 0.48 + 0.055 * cos(t * 0.024), 0.45)
    for (let k = 0; k < 9; k++) {
      for (let j = 0; j < 24; j++) {
        const i = (k * 24 + j) * 3
        routes[i] = level * (1 - j / 32)
        routes[i + 1] = (k - 4) * 0.42 * (1 - j / 48)
        routes[i + 2] = max(0.1, 0.83 - risks[4] * 0.85 - abs(k - 4) * 0.04)
      }
    }
    const pred = (await forecast.run({ frames: image, sensors, routes: tensor(routes, [9, 24, 3]) })).out
      .data
    let best = -Infinity,
      chosen = 4
    for (let k = 0; k < 9; k++) {
      let expected = 0,
        remaining = 1
      for (let h = 0; h < 24; h++) {
        const i = (24 * k + h) * 3
        const hit = 1 / (1 + Math.exp(-pred[i + 1]))
        expected += (clamp(pred[i], 1.5) - 24 * hit) * remaining
        remaining *= 0.96 * (1 - hit)
      }
      const turn = routes[k * 72 + 1]
      const hazard = risks[k] + 0.26 * (risks[max(0, k - 1)] + risks[min(8, k + 1)])
      const score = 0.28 * expected - 22 * hazard - 0.68 * turn ** 2 - 0.29 * (turn - lastTurn) ** 2
      if (score > best) {
        best = score
        chosen = k
      }
    }
    lastTurn = routes[chosen * 72 + 1]
    const request = [routes[chosen * 72 + 2], 0, level, lastTurn]
    const u = (
      await motor.run({
        speed: tensor([speed]),
        rates: tensor(rates),
        motor: tensor(act),
        request: tensor(request),
        angle_error: tensor(error),
        ref_rate: tensor(rw),
        ref_motor: tensor(rm),
      })
    ).out.data
    // Fixed 50 ms body dynamics and reference tracking from desktop body.py.
    for (let i = 0; i < 3; i++) {
      const a = [0.73679, 0.71, 0.68835][i],
        b = [0.37594, 0.30894, 0.39938][i],
        c = [0.1685, 0.13952, 0.18082][i]
      const target = (request[i + 1] * (1 - a)) / (b + c)
      rates[i] = rates[i] * a + b * act[i + 1] + c * u[i + 1]
      error[i] += 0.05 * (rw[i] - rates[i])
      rw[i] = a * rw[i] + b * rm[i] + c * target
      rm[i] = 0.57375 * rm[i] + 0.42625 * target
    }
    act = act.map((v, i) => 0.57375 * v + 0.42625 * u[i])
    accel = (2.1 * act[0] - speed * (0.55 + 0.7 * abs(speed))) / 0.9
    speed += 0.05 * accel
    t++
    return {
      yawRate: rates[2],
      pitchRate: rates[1],
      speed,
      matches,
      n,
      map,
      turn: lastTurn,
      blocked: risks[4] > 0.14,
    }
  }
  return { eyes, decide, reset }
}
