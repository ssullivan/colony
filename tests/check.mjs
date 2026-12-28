import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as ort from 'onnxruntime-web/wasm'
ort.env.wasm.numThreads = 1
const ref = JSON.parse(readFileSync('tests/reference.json'))
export function fixtures(Tensor) {
  function sample(dims, factor = 1, bytes = false) {
    const data = (bytes ? Uint8Array : Float32Array).from(
      { length: dims.reduce((x, y) => x * y) },
      (_, i) => ((i * 37 + Math.floor(i / 183) * 73) % 251) * factor,
    )
    return new Tensor(bytes ? 'uint8' : 'float32', data, dims)
  }
  return {
    forecast: {
      frames: sample([1, 4, 256, 256], 1, true),
      sensors: sample([1, 15], 0.0001),
      routes: sample([9, 24, 3], 0.005),
    },
    motor: Object.fromEntries(
      ['speed', 'rates', 'motor', 'request', 'angle_error', 'ref_rate', 'ref_motor'].map((key, i) => [
        key,
        sample([1, [1, 3, 4, 4, 3, 3, 3][i]], 0.002),
      ]),
    ),
    patch: { patches: sample([48, 121]) },
  }
}
for (const [name, inputs] of Object.entries(fixtures(ort.Tensor))) {
  test(name + ' desktop parity', async () => {
    const net = await ort.InferenceSession.create(readFileSync('assets/' + name + '.onnx'), {
      executionProviders: ['wasm'],
    })
    const { out } = await net.run(inputs)
    assert.deepEqual(out.dims, ref[name].shape)
    const worst = Math.max(...ref[name].y.map((x, i) => Math.abs(x - out.data[i])))
    console.log(name, worst)
    assert.ok(worst < 0.0001)
  })
}
test('stereo, evidence, decay and reset', async () => {
  const {
    instance: { exports: w },
  } = await WebAssembly.instantiate(readFileSync('dist/reef.wasm'), {
    env: {
      abort() {
        throw Error('abort')
      },
    },
  })
  const image = new Uint8Array(w.memory.buffer, w.input(), 131072)
  const cells = new Float32Array(w.memory.buffer, w.points(), 32768)
  new Float32Array(w.memory.buffer, w.weights(), 24).fill(1)
  assert.equal(w.scan(), 0)
  let s = 37
  for (let i = 0; i < 65536; i++) image[i] = (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) >>> 24
  image.copyWithin(65536, 8, 65536)
  assert.ok(w.scan() > 300)
  const count = w.fuse(0, 0, 0, 0, 0)
  const solids = []
  for (let i = 0; i < 16384; i++) if (cells[i] > 0) solids.push(((i >> 7) - 63.5) * 0.125)
  assert.ok(solids.length > 10 && solids.every((z) => Math.abs(z - 1.168) < 0.1))
  assert.ok(new Float32Array(w.memory.buffer, w.risks(), 9)[4] > 0.4)
  image.fill(0)
  w.scan()
  assert.equal(w.fuse(0, 0, 0, 0, 0), count)
  for (let i = 0; i < 300; i++) w.fuse(0, 0, 0, 0, 0)
  assert.equal(w.fuse(0, 0, 0, 0, 0), 0)
  w.clear()
  assert.equal(w.fuse(0, 0, 0, 0, 0), 0)
})
