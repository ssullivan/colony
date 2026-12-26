'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const root=process.argv[2]||'http://127.0.0.1:8743/'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1300,height:940}})
  page.setDefaultTimeout(45000)
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  await page.goto(root+'#eyes')
  await page.waitForFunction(()=>typeof live97!=='undefined'&&live97?.active&&$('lensViewer')?.open&&Retina.last(selected.plasticMind)?.t>2)
  await page.click('#traceVision')
  const lab=page.locator('#visionLab')
  await lab.waitFor()
  const state=()=>page.evaluate(()=>[paused,live97.active,p.t,selected.id,JSON.stringify(selected.plasticMind)])
  const before=await state()
  assert(before[0]&&!before[1])
  assert.equal(await lab.locator('[data-neuron]').count(),24)
  await page.screenshot({path:'/tmp/vision-lab.png'})
  for(const layer of ['raw','light','0','1','2','3','weight'])await page.selectOption('#traceLayer',layer)
  if(new URL(root).searchParams.get('gray')!=='4'){
   for(const mode of ['coarse','loss']){
    await page.selectOption('#traceLayer',mode)
    assert(await lab.evaluate((el,mode)=>{
     const a=decide(p,selected)
     return [...el.querySelectorAll('canvas')].every((canvas,i)=>{
      const bytes=i?a.eyes.right:a.eyes.left
      const data=canvas.getContext('2d').getImageData(0,0,256,256).data
      return bytes.every((v,j)=>{
       const q=17*Math.round(v/17)
       return data[4*j]===(mode==='coarse'?q:Math.round(255*Math.abs(v-q)/8))
      })
     })
    },mode))
   }
  }
  for(const mode of ['one','side','pair','all']){
   await page.selectOption('#vlMute',mode)
   for(const j of [0,1,4,23]){
    await lab.locator('[data-neuron="'+j+'"]').click()
    const ok=await page.evaluate(({mode,j})=>{
     const ids=Array.from({length:24},(_,i)=>i).filter(i=>mode==='all'||(mode==='one'?i===j:mode==='pair'?i>>1===j>>1:i%2===j%2))
     const action=decide(p,selected,undefined,undefined,undefined,ids)
     const v=[...action.neural113.motor,action.actuators.jaw,...action.neural113.lens.target]
     return [...$('visionLab').querySelectorAll('.vlGrid tbody tr')].every((row,i)=>row.children[2].textContent===v[i].toFixed(3))
    },{mode,j})
    assert(ok,mode+' '+j)
   }
  }
  for(const width of [390,320]){
   await page.setViewportSize({width,height:844})
   assert(await lab.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
   await page.screenshot({path:'/tmp/vision-lab-'+width+'.png'})
  }
  assert(await lab.evaluate(el=>!(/undefined|NaN|Infinity/.test(el.innerText))))
  assert.deepEqual(await state(),before)
  await page.keyboard.press('Escape')
  assert(await page.isVisible('#lensViewer'))
  await page.click('#switchEyes')
  await page.click('#traceVision')
  await lab.waitFor()
  assert.notEqual((await state())[3],before[3])
  await lab.locator('form button').click()
  await page.click('#holdEyes')
  await page.waitForFunction(()=>!paused&&live97.active)
  await page.goto(root+'#vision-lab')
  await page.reload()
  await lab.waitFor()
  await lab.locator('summary').click()
  assert.equal(await lab.locator('details tr').count(),5)
  await page.keyboard.press('Escape')
  await page.locator('#holdEyes').waitFor()
  assert(await page.evaluate(()=>paused&&$('lensViewer').open))
  assert.deepEqual(errors,[])
  console.log('Frozen preview, replay, all layers, pause, fish change, resume and mobile fit passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
