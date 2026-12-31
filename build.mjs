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
    'cube-directions.csv',
    'cube-extremes.csv',
    'cube-outline.csv',
    'cube-turns.csv',
    'cube-velocity.csv',
    'cube-deadline-live.csv',
    'cube-radial.csv',
    'recovery-live.csv', 'recovery-clock.csv',
    'clock-windows.csv', 'clock-live.csv', 'clock-turn.csv', 'clock-fine.csv',
    'clock-motor.csv', 'clock-limit.csv', 'motor-fine.csv',
    'cube-risk.csv', 'cube-clearance.csv', 'cube-clearance-check.csv',
    'cube-transfer.csv', 'cube-landing.csv', 'cube-joint.csv', 'cube-axis.csv', 'cube-corner.csv', 'cube-return.csv',
    'cube-flight.csv', 'cube-flight-fresh.csv', 'cube-hull.csv', 'cube-hull-fresh.csv', 'cube-hull-refine.csv', 'hull-audit.csv', 'hull-refine.csv', 'cube-stereo-fit.csv', 'cube-outline-audit.csv', 'cube-stereo-new.csv',
    'cube-tangent.csv', 'cube-rolling.csv', 'cube-edge-models.csv', 'cube-calibrated.csv', 'cube-fast.csv', 'cube-fast2.csv',
    'cube-edge-contact.csv', 'cube-return-window.csv', 'cube-return-fresh.csv',
    'cube-window-models.csv', 'cube-window-policy.csv', 'cube-window-fresh.csv',
    'cube-update-live.csv', 'cube-update-fresh.csv',
    'surface-paired.csv', 'surface-retest.csv', 'surface-holdout.csv', 'spike-margin.csv',
    'surface-fast.csv', 'surface-fast-new.csv', 'surface-retry.csv', 'surface-blind.csv', 'surface-blind-matched.csv',
    'surface-clearance.csv', 'surface-clearance-new.csv', 'surface-clearance-mixed.csv', 'surface-patient.csv', 'surface-axes.csv', 'surface-axes-hold.csv', 'surface-sparse.csv', 'surface-sparse-fresh.csv', 'surface-rapid.csv', 'surface-rapid-wide.csv', 'surface-rapid-regression.csv',
    'surface-finish.csv', 'surface-finish-fresh.csv', 'surface-finish-visible.csv', 'surface-finish-first.csv',
    'surface-reconsider-dev.csv', 'surface-reconsider-fresh.csv',
    'surface-windows-fresh.csv', 'surface-windows-replay.csv', 'surface-windows-half.csv', 'surface-windows-wide.csv', 'turn-ranking.csv',
    'surface-pairs.csv', 'surface-pairs-hold.csv',
    'surface-early.csv', 'surface-early-wide.csv', 'surface-early-fresh.csv',
    'surface-stride.csv', 'surface-stride-fresh.csv', 'surface-stride-hold.csv', 'surface-motion.csv', 'surface-stride-test.csv',
    'crossing-risk.csv', 'surface-half-recovery.csv', 'surface-risk-recovery.csv', 'surface-risk-fresh.csv', 'surface-half-fresh.csv', 'surface-contest.csv',
    'surface-peak.csv', 'surface-peak-fresh.csv',
    'surface-range.csv', 'surface-range-paired.csv', 'range-splits.csv', 'surface-polish.csv', 'surface-polish-paired.csv', 'surface-polish-new.csv', 'steering-study.csv', 'surface-rings.csv', 'surface-blackout.csv', 'surface-blackout-fast.csv',
    'surface-burst.csv', 'surface-burst-new.csv', 'surface-burst-regression.csv', 'steering-cache.csv', 'surface-slant.csv', 'clearance-study.csv', 'crossing-grid.csv',
    'entry-grid.csv', 'entry-ranking.csv', 'surface-entry.csv', 'surface-inverse.csv', 'inverse-alternatives.csv',
    'cube-pose-models.csv', 'cube-ranked-all.csv', 'cube-pose-ranked.csv',
    'cube-pose-development.csv', 'cube-pose-live.csv', 'cube-pose-new.csv', 'cube-history.csv',
    'motion-inputs.csv', 'motion-compact.csv', 'motion-screen.csv',
    'entry-cubes.csv', 'entry-fresh.csv',
    'glimpse-contact-audit.csv', 'glimpse-independent.csv', 'rapid-cubes.csv',
    'glimpse-matched.csv', 'glimpse-cubes.csv', 'tangent-cylinders.csv', 'glimpse-fast-check.csv',
    'horizon-matched.csv', 'horizon-fresh.csv',
    'angle-follow-1.9.csv', 'angle-follow-6.8.csv', 'angle-follow-22.1.csv', 'launch-diagonal.csv',
    'full-policy-live.csv', 'full-policy-test.csv', 'full-vision-probe.csv',
    'launch-changes.csv', 'launch-retest.csv', 'launch-fresh.csv', 'launch-original-misses.csv']) {
  cpSync('unreal/' + file, 'dist/unreal/guide/interception/data/' + file)
}
for (const ext of ['mjs', 'wasm']) {
  const f = 'ort-wasm-simd-threaded.' + ext
  cpSync('node_modules/onnxruntime-web/dist/' + f, 'dist/' + f)
}
cpSync('node_modules/three/LICENSE', 'dist/three.LICENSE')
