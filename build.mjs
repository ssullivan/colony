import { build } from 'esbuild'
import { cpSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
mkdirSync('dist', { recursive: true })
execFileSync(
  process.execPath,
  [
    'node_modules/assemblyscript/bin/asc.js',
    'src/pilot.ts',
    '--runtime',
    'stub',
    '--noAssert',
    '-O3',
    '-o',
    'dist/reef.wasm',
  ],
  { stdio: 'inherit' },
)
await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'esm',
  outfile: 'dist/app.js',
})
for (const f of ['index.html', 'style.css', 'assets', 'unreal/index.html', 'unreal/gallery', 'unreal/guide']) {
  cpSync(f, 'dist/' + f, { recursive: true })
}
  for (const file of ['timing-margin-development.csv', 'timing-margin-fresh.csv', 'timing-matched-validation.csv',
    'timing-rim.csv', 'timing-rim-validation.csv', 'timing-student-live.csv', 'timing-student-fresh.csv',
    'launch-calibrated.csv', 'launch-follow.csv', 'launch-follow-slow.csv', 'launch-balanced.csv',
    'launch-changes.csv', 'launch-retest.csv', 'launch-fresh.csv', 'launch-original-misses.csv']) {
  cpSync('unreal/' + file, 'dist/unreal/guide/interception/data/' + file)
}
for (const ext of ['mjs', 'wasm']) {
  const f = 'ort-wasm-simd-threaded.' + ext
  cpSync('node_modules/onnxruntime-web/dist/' + f, 'dist/' + f)
}
cpSync('node_modules/three/LICENSE', 'dist/three.LICENSE')
