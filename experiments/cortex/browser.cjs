'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const root=process.argv[2]||'http://127.0.0.1:8761/'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1200,height:960}})
  page.setDefaultTimeout(60000)
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  await page.goto(root+'?ocean=1&cortex=hybrid&seed=cortex-menu')
  await page.waitForFunction(()=>typeof live97!=='undefined'&&live97?.active&&live97.view()?.t>2)
  await page.click('#tryCortex')
  await page.locator('#vcInfo').waitFor()
  assert(await page.evaluate(()=>paused&&!live97.active&&$('sail99').href.includes('cortex=hybrid')))
  await page.selectOption('#vcMode','attention')
  await page.selectOption('#vcWidth','24')
  await page.click('#vcGo')
  await page.waitForFunction(()=>location.search.includes('features=24')&&document.querySelectorAll('#vlNodes button').length===48)
  assert(await page.evaluate(()=>PondStorage.key.includes(':vc1:attention:24:ocean:cortex-menu')))
  for(const [mode,width] of [['hybrid',12],['hybrid',48],['sparse',12],['conv',12],['attention',12]]){
   const lab=page.locator('#visionLab')
   await page.goto(root+'?cortex='+mode+'&features='+width+'#vision-lab')
   await lab.waitFor()
   assert.equal(await page.locator('#vlNodes button').count(),width*2)
   const state=()=>page.evaluate(()=>JSON.stringify([paused,p.t,selected.plasticMind.unified.spatial]))
   assert((await page.evaluate(()=>PondStorage.key)).includes(':vc1:'+mode+':'+width))
   const original=await state()
   for(const [key,size] of Object.entries({first:16,second:8,attention:8,forecast:4,target:4,raw:256,weight:8})){
    if(mode==='conv'&&key==='attention')continue
    await page.selectOption('#traceLayer',key)
    assert.equal(await lab.locator('canvas').first().evaluate(el=>el.width),size)
   }
   await lab.locator('#vlNodes button').last().click()
   for(const key of await page.locator('#vlMute option').evaluateAll(els=>els.map(e=>e.value))){
    await page.selectOption('#vlMute',key)
    assert(!/NaN|Infinity|undefined/.test(await lab.innerText()))
   }
   assert.equal(await state(),original)
   await page.setViewportSize({width:360,height:760})
   assert(await lab.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
   await page.setViewportSize({width:1200,height:960})
   if(mode==='hybrid'&&width===12||mode==='sparse'){
    await lab.locator('form button').click()
    await page.click('#holdEyes')
    await page.waitForFunction(()=>live97?.active&&live97.view()?.t>5)
    await page.selectOption('#eyeLayer','attention')
    await page.waitForFunction(()=>document.querySelector('#lensViewer figure span').textContent.includes('Peak'))
    await page.click('#holdEyes')
    await page.waitForFunction(()=>paused&&!live97.active)
    assert(await page.evaluate(()=>{
     const frame=Retina.last(selected.plasticMind)
     return frame.gains.every((g,i)=>{
      const canvas=document.querySelectorAll('#lensViewer canvas')[i]
      const px=canvas.getContext('2d').getImageData(0,0,256,256).data
      const eye=i?frame.right:frame.left
      for(let j=0;j<65536;j++){
       const gain=g[8*Math.floor(j/8192)+Math.floor((j%256)/32)]
       const alpha=.66*Math.tanh(2*Math.abs(gain-1)),tint=gain<1?[255,162,72]:[92,253,223]
       for(let k=0;k<3;k++)if(Math.abs(px[4*j+k]-eye[j]*(1-alpha)-tint[k]*alpha)>.51)return false
      }
      return true
     })
    }))
    await page.click('#traceVision')
    await lab.waitFor()
    const learned=await page.evaluate(()=>selected.plasticMind.unified.spatial.cortex.steps)
    assert(learned>1)
    await page.evaluate(()=>{save();$('visionLab').scrollTop=0})
    if(mode==='hybrid')await page.screenshot({path:'/tmp/colony-vc.png'})
    const atSave=await state()
    await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
    await page.reload()
    await lab.waitFor()
    assert(await state()===atSave,'paused time and visual weights should round-trip')
   }
   assert.deepEqual(errors,[])
   console.log(mode,width,'passed')
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
