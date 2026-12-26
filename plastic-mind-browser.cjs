'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const root=process.argv[2]||'http://127.0.0.1:8743/'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  page.setDefaultTimeout(120000)
  const open=async path=>{
   await page.goto(root+path)
   await page.waitForFunction(()=>typeof live97!=='undefined'&&live97&&p?.life100)
   assert(await page.evaluate(()=>strait.basins.every(b=>b.life100.mode==='unified'&&
    b.cells.every(c=>c.plasticMind.unified&&c.temporal.memory.length===48))))
  }
  await open('?ocean=1&seed=learn-check')
  await page.waitForFunction(()=>live97.active&&live97.view()?.t>72)
  await page.click('#diet100')
  await page.locator('#choices100 button').first().click()
  const panel=page.locator('#world113')
  await panel.waitFor()
  await page.waitForFunction(()=>selected?.plasticMind?.heads[3].n>0)
  assert(await page.evaluate(()=>live97.active&&!selected.plasticMind.genes))
  await page.evaluate(()=>{if(!paused)$('toggleTime').click()})
  await page.waitForFunction(()=>paused&&!live97.active&&$('status').textContent==='Saved on this device')
  assert(!/NaN|undefined|Infinity/.test(await panel.innerText()))
  assert(!/NaN|undefined|Infinity/.test(await page.locator('#individual').innerText()))
  assert.equal(await panel.locator('.weights113 span').count(),6)
  assert.equal(await panel.locator('.heat113 td').count(),24)
  assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth))
  assert(await page.locator('#eyes117').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.innerText.includes('256 × 256')))
  assert.equal(await page.locator('#workspace111 .source111').count(),12)
  assert(await page.locator('#workspace111').evaluate(el=>el.scrollWidth<=el.clientWidth))
  assert((await page.locator('#workspace111').innerText()).includes('104 of 2,048'))
  assert(await page.evaluate(()=>strait.basins.some(b=>b.cells.some(c=>c.plasticMind.future.reinforcements>0))))
  await panel.scrollIntoViewIfNeeded()
  await page.screenshot({path:'/tmp/unified-inspector.png'})
  const before=await page.evaluate(()=>[selected.id,selected.plasticMind])
  await page.reload()
  await page.waitForFunction(()=>typeof p!=='undefined'&&p&&paused)
  assert.deepEqual(await page.evaluate(id=>strait.basins.flatMap(b=>b.cells).find(c=>c.id===id).plasticMind,before[0]),before[1])
  await page.setViewportSize({width:1200,height:900})
  await open('')
  await page.waitForFunction(()=>live97.active&&live97.view()?.t>4)
  await page.click('#diet100')
  await page.locator('#choices100 button').first().click()
  await page.locator('#workspace111').waitFor()
  await page.click('#eyes117 button')
  await page.waitForFunction(()=>!!Retina.last(selected.plasticMind))
  const initial=await page.evaluate(()=>Retina.last(selected.plasticMind).t)
  await page.waitForFunction(t=>Retina.last(selected.plasticMind)?.t>t,initial)
  assert(await page.evaluate(()=>live97.active&&selected.id===live97.watching))
  await page.click('#holdEyes')
  await page.waitForFunction(()=>paused&&!live97.active)
  assert(await page.evaluate(()=>{
   const f=Retina.last(selected.plasticMind)
   return Array.from(document.querySelectorAll('#lensViewer canvas')).every((canvas,i)=>{
    const pixels=canvas.getContext('2d').getImageData(0,0,256,256).data
    const bits=i?f.right:f.left
    for(let j=0;j<65536;j++)if(pixels[4*j]!==17*(bits[j>>1]>>((1-j%2)*4)&15))return false
    return true
   })
  }))
  const id=await page.evaluate(()=>selected.id)
  await page.click('#switchEyes')
  assert.notEqual(await page.evaluate(()=>selected.id),id)
  await page.keyboard.press('Escape')
  await page.click('#diet100')
  await page.click('#watchEyes')
  assert(await page.locator('#lensViewer').isVisible())
  assert.equal(await page.locator('#lensViewer canvas').count(),2)
  const [file]=await Promise.all([page.waitForEvent('download'),page.click('#saveEyes')])
  assert.match(file.suggestedFilename(),/^stereo-g4-256-v1-/)
  const bytes=require('node:fs').readFileSync(await file.path())
  assert.equal(bytes.length,65536)
  const pair=await page.evaluate(()=>Array.from(document.querySelectorAll('#lensViewer canvas')).map(canvas=>{
   const pixels=canvas.getContext('2d').getImageData(0,0,256,256).data
   const gray=new Uint8Array(32768)
   for(let j=0;j<65536;j++){
    const i=j*4,v=pixels[i]
    if(v%17||v!==pixels[i+1]||v!==pixels[i+2])throw Error('Invalid grayscale pixel')
    gray[j>>1]|=(v/17)<<((1-j%2)*4)
   }
   return btoa(String.fromCharCode(...gray))
  }))
  assert.deepEqual(bytes,Buffer.concat(pair.map(b=>Buffer.from(b,'base64'))))
  await page.screenshot({path:'/tmp/colony-live-view.png'})
  await page.setViewportSize({width:375,height:812})
  assert(await page.locator('#lensViewer').evaluate(el=>el.scrollWidth<=el.clientWidth))
  await page.screenshot({path:'/tmp/colony-live-phone.png'})
  await page.keyboard.press('Escape')
  await page.evaluate(()=>{if(!paused)$('toggleTime').click()})
  await page.waitForFunction(()=>paused&&!live97.active)
  await page.evaluate(()=>{
   $('reset').click()
   $('newseed').value='new-colony'
   $('hold').checked=true
   $('newpond').requestSubmit()
  })
  assert(await page.evaluate(()=>p.life100.mode==='unified'&&p.t===0&&p.cells[0].bank&&!!p.cells[0].plasticMind.unified))
  assert.deepEqual(errors,[])
  console.log('Live camera pixels, focus, download, world model worker, four horizons, mobile display, private save, unified ocean and default pond passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
