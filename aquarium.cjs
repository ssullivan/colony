'use strict'

// Optional browser regression test. Requires Playwright and Chromium.
// Each pass uses a disposable browser context, never a player's saved world.
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const url=process.argv[2]||pathToFileURL(__dirname+'/index.html').href

async function check(browser,backend){
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e))
 if(backend==='Canvas')await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(kind,...args){
   return kind==='webgl'?null:get.call(this,kind,...args)
  }
 })
 await page.goto(url+'#return')
 await page.waitForSelector('#readout30 tr')
 assert.equal(await page.getAttribute('#ocean','data-renderer'),backend)
 const run=await page.evaluate(()=>{
  paused=true
  $('languageLab').close()
  for(let i=0;i<50;i++)Passage.advance(strait)
  update()
  const start=JSON.stringify(strait)
  const canvas=$('ocean'),gl=canvas.getContext('webgl')
  const bytes=[]
  if(gl){
   const upload=gl.bufferData.bind(gl)
   gl.bufferData=(target,data,usage)=>{
    bytes.push(data.byteLength)
    return upload(target,data,usage)
   }
  }
  const sample=()=>{
   bytes.length=0
   render()
   if(gl&&gl.getError())throw Error('WebGL draw failed')
   return {pixels:canvas.width*canvas.height,bytes:bytes.reduce((a,b)=>a+b,0)}
  }
  const auto=sample()
  const change=value=>{
   $('reefDetail').value=value
   $('reefDetail').dispatchEvent(new Event('change'))
  }
  change('full')
  const full=sample()
  change('light')
  const light=sample()
  return {auto,full,light,unchanged:start===JSON.stringify(strait)}
 })
 console.log(backend,run)
 assert(run.unchanged)
 assert.deepEqual(run.auto,run.light)
 assert(run.light.pixels<.55*run.full.pixels)
 if(backend==='WebGL')assert(run.light.bytes>0&&run.light.bytes<run.full.bytes)
 const mode=m=>page.click('[data-mode="'+m+'"]')
 await mode('inspect')
 await page.waitForSelector('#neural')
 await page.click('#portrait24')
 assert(await page.evaluate(()=>$('ocean').width===Math.round($('viewport').clientWidth*1.6)))
 await mode('experiment')
 assert(await page.evaluate(()=>$('alive').textContent===String(p.cells.length)))
 await mode('observe')
 await page.click('#guideOcean')
 assert.equal(await page.inputValue('#reefDetail'),'light')
 await page.selectOption('#reefDetail','full')
 await page.click('#guide .x')
 await page.evaluate(()=>save())
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 await page.reload()
 await page.waitForSelector('#readout30 tr')
 assert.equal(await page.inputValue('#reefDetail'),'full')
 // Force a slow first tick at maximum speed. Check the entire resulting
 // two-basin state against a single ordinary advance from the same save.
 const exact=await page.evaluate(()=>{
  $('languageLab').close()
  const expected=structuredClone(strait)
  Passage.advance(expected)
  const frame=window.requestAnimationFrame
  const clock=performance.now.bind(performance)
  let n=0
  try{
   window.requestAnimationFrame=()=>0
   performance.now=()=>n++*30
   previous=0;paused=false;speed=16;remainder=0
   $('measure32').click()
   loop(200)
   timingReport()
   if(!$('timed32').textContent.includes('1 of 120')||timing.steps.length!==1||timing.steps[0]!==30)return false
   return p.t===51&&JSON.stringify(expected)===JSON.stringify(strait)
  }finally{
   paused=true
   window.requestAnimationFrame=frame
   performance.now=clock
  }
 })
 assert(exact)
 assert.deepEqual(errors,[])
 await page.close()
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{
  for(const mode of ['WebGL','Canvas'])await check(browser,mode)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
