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
for (const ext of ['mjs', 'wasm']) {
  const f = 'ort-wasm-simd-threaded.' + ext
  cpSync('node_modules/onnxruntime-web/dist/' + f, 'dist/' + f)
}
cpSync('node_modules/three/LICENSE', 'dist/three.LICENSE')
