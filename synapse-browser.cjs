'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser,canvas){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const errors=[]
 page.setDefaultTimeout(30000)
 page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(name,...args){return name==='webgl'?null:get.call(this,name,...args)}
 })
 await page.goto(url+'#synapses')
 await page.waitForSelector('#transfer84')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const initial=await snapshot()
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('dream84').querySelector('i').offsetWidth>100))
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 if(process.env.SHOTS&&!canvas)await page.screenshot({path:'/tmp/synapse84.png'})
 const values=()=>page.locator('#readouts84 strong').allTextContents()
 const original=await values()
 assert.deepEqual(original,['9% safe','Away','Spit out'])
 await page.click('#transfer84 [value=erase]')
 assert.deepEqual(await values(),['16% safe','Straight','Swallow'])
 await page.click('#transfer84 [value=twin]')
 assert.deepEqual(await values(),['51% safe','Toward','Swallow'])
 await page.selectOption('#area84','taste')
 assert.deepEqual(await values(),[...original.slice(0,2),'Swallow'])
 for(const id of ['mouth34','taste28','smell29','social22'])await page.selectOption('#labSelect34',id)
 if(await page.isVisible('#preview22')){
  await page.click('#preview22')
  await page.waitForSelector('#contacts22 button')
  await page.click('#contacts22 button:first-child')
 }
 assert.equal(await snapshot()===initial,true)
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 const time=new URL('temporal.html',url)
 time.search=new URL(url).search
 await page.goto(time.href)
 await page.waitForFunction(()=>document.getElementById('episodeCount').textContent.includes('/ 12'))
 await page.click('[data-rate="64"]')
 await page.waitForFunction(()=>parseInt(document.getElementById('episodeCount').textContent)>0)
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','memory swaps, live inspectors, dream states and isolation passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
