import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('Local', { recursive: true })
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 1360, height: 820 } })
  const errors = []
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 280))
  })
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto((process.env.ROOT || 'http://127.0.0.1:8286/') + '?check')
  const state = () => p.evaluate(() => window.check())
  const wait = async (n) => p.waitForFunction((n) => window.check?.().t >= n, n, { timeout: 120000 })
  await wait(3)
  await p.click('#toggle')
  await p.waitForTimeout(350)
  const saved = await state()
  assert.ok(saved.n > 0 && saved.matches > 0 && saved.paused)
  await p.screenshot({ path: 'Local/desktop.png' })
  const stereo = await p.evaluate(() => {
    const [a, b] = ['left', 'right'].map(
      (id) => document.getElementById(id).getContext('2d').getImageData(0, 0, 256, 256).data,
    )
    return a.filter((v, i) => i % 4 === 0 && v !== b[i]).length
  })
  assert.ok(stereo > 2000)
  await p.click('#enlarge')
  assert.ok(
    await p.evaluate(
      () => document.querySelector('#zoom0').toDataURL() === document.querySelector('#left').toDataURL(),
    ),
  )
  await p.click('#close')
  await p.click('#next')
  await wait(saved.t + 1)
  await p.click('[data-view="top"]')
  await p.click('[data-layer="side"]')
  assert.equal((await state()).t, saved.t + 1)
  await p.setViewportSize({ width: 390, height: 844 })
  await p.waitForTimeout(400)
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await p.screenshot({ path: 'Local/mobile.png', fullPage: true })
  await p.click('#new')
  await p.waitForFunction(() => window.check().seed === 43 && window.check().n)
  assert.equal((await state()).t, 0)
  await p.click('#reset')
  await p.click('[data-view="follow"]')
  await p.click('[data-layer="top"]')
  await p.click('#toggle')
  await p.setViewportSize({ width: 840, height: 680 })
  console.log('Stereo differences', stereo, 'errors', errors)
  for (let i = 1; i <= Number(process.env.INTERVALS || 1); i++) {
    await wait(50 * i)
    const s = await state()
    console.log(JSON.stringify(s))
    assert.ok(s.distance > 0 && s.n > 0 && Number.isFinite(s.pose.pitch))
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
