'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser,canvas){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(90000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(name,...args){return name==='webgl'?null:get.call(this,name,...args)}
 })
 await page.goto(url+'#water')
 await page.waitForSelector('#spawn64')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 const read=id=>page.innerText('#'+id)
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  if(process.env.SHOTS&&!canvas&&width!==320){
   await page.locator('#water64').evaluate(el=>el.scrollIntoView({block:'start'}))
   await page.screenshot({path:'/tmp/water64-'+width+'.png'})
  }
 }
 const count=async()=>parseInt(await read('seen64'))
 await page.focus('#level64');await page.keyboard.press('Home')
 const top=await count()
 await page.keyboard.press('End')
 assert(await count()<top)
 await page.focus('#cloud64');await page.keyboard.press('End')
 assert(await count()<top)
 await page.focus('#glide64');await page.keyboard.press('Home')
 assert.deepEqual(await page.locator('#drift64 b').allTextContents(),['0%','0%'])
 await page.keyboard.press('ArrowRight')
 const [broad,nose]=(await page.locator('#drift64 b').allTextContents()).map(x=>parseInt(x))
 assert(broad>nose&&nose>0&&broad<100)
 assert(before===await snapshot())
 await page.click('#spawn64')
 assert.equal(await page.inputValue('#physics64'),'water')
 await page.check('#bank61')
 await page.evaluate(()=>{$('newseed').value='weave';$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>{
  for(let t=0;t<30;t++)Passage.advance(strait)
  render();save()
  return strait.basins.every(b=>b.hydro.senses&&b.hydro.ticks>0&&b.cells.every(c=>c.hydro.skin&&Number.isFinite(c.roll+c.z)))
 }))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const saved=await snapshot()
 await page.reload()
 await page.waitForSelector('#live64')
 assert(saved===await snapshot())
 assert.match(await read('state64'),/Flow across flank/)
 await page.click('#follow64')
 await page.waitForSelector('#lock')
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.match(await read('senses64'),/Light .*Sight/)
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','depth, drift, layout, live senses and reload passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
