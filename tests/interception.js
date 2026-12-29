// Run after npm run build. Set CHROMIUM to use a locally installed Chromium browser.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {join, resolve, sep, extname} from 'node:path'
const dist = resolve('dist')
const mime = {'.html':'text/html; charset=utf-8','.json':'application/json','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png'}
const server = createServer(async (req,res)=>{
  try {
    const file=join(dist,new URL(req.url,'http://localhost').pathname)
    if (!file.startsWith(dist+sep))throw Error()
    const bytes=await readFile(file)
    res.writeHead(200,{'Content-Type':mime[extname(file)]})
    res.end(bytes)
  } catch {
    res.writeHead(req.url==='/favicon.ico'?204:404)
    res.end()
  }
})
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
const base='http://127.0.0.1:'+server.address().port+'/unreal/'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM})
try {
  const p=await browser.newPage({viewport:{width:1360,height:1120}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  const ready=async()=> {
    await p.waitForSelector('#viewer:not([hidden])')
    await p.waitForFunction(()=>/Exposure|Measured tracks/.test(document.querySelector('#sight').textContent))
    assert.equal(await p.locator('#viewer').innerText().then(s=>/NaN|undefined|Infinity/.test(s)),false)
  }
  const shot=async file=>{
    if(process.env.SNAPSHOTS)await p.screenshot({path:join(process.env.SNAPSHOTS,file+'.png')})
  }
  await p.goto(base+'index.html')
  await p.click('a.cta')
  await p.waitForSelector('.cards')
  await shot('overview')
  await p.click('.cards a:nth-child(2)')
  await ready()
  assert.equal(await p.locator('#phase').innerText().then(t=>t.toLowerCase()),'brake / hold')
  await shot('wait')
  await p.getByRole('button',{name:/^Launch/}).click()
  assert.equal(await p.locator('#time').innerText(),'8.10 s')
  await p.click('#play')
  await p.waitForFunction(()=>Number(document.querySelector('#slider').value)>165)
  await p.click('#play')
  assert.equal(await p.locator('#play').innerText(),'Play')
  let total=0
  for(const page of ['rotation','moving','pulses','calibration','translation']){
    await p.goto(base+'guide/interception/'+page+'.html')
    await ready()
    await shot(page)
    for(const b of await p.locator('#cases button').all()) {
      await b.click()
      await p.waitForFunction(el=>el.getAttribute('aria-pressed')==='true',await b.elementHandle())
      await ready()
      for(const arm of await p.locator('#choices button').all()){
        if (await arm.isEnabled()) await arm.click()
        await ready()
        await p.locator('#events button').last().click()
        await ready()
        assert.ok(await p.locator('#slider').evaluate(el=>el.value===el.max))
        await p.locator('#events button').first().click()
        await ready()
        assert.equal(await p.locator('#slider').inputValue(),'0')
        await p.click('#overlay')
        await ready()
        total++
      }
    }
    await p.setViewportSize({width:375,height:812})
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await shot(page+'-mobile')
    await p.setViewportSize({width:1360,height:1120})
  }
  assert.equal(total,36)
  assert.deepEqual(errors,[])
  console.log('Verified all 36 recorded swims on the published build.')
} finally {
  await browser.close()
  server.close()
}
