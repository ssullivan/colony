'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv.slice(2).find(x=>!x.startsWith('--'))||require('node:url').pathToFileURL(__dirname+'/index.html').href
const current=process.argv.includes('--current'),practice=process.argv.includes('--practice')
async function check(browser,canvas){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(60000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(name,...args){return name==='webgl'?null:get.call(this,name,...args)}
 })
 await page.goto(url+(current?'#current':practice?'#practice':'#graze'))
 await page.waitForSelector('#flank71')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 const result=()=>page.innerText('#result71')
 if(current){
  assert.match(await result(),/Watches reef · meal collected.*No drift cue · algae scattered/)
  assert.match(await page.innerText('#estimate73'),/Estimated drift .*26% → 12%/)
  await page.locator('#chart73').scrollIntoViewIfNeeded()
  if(process.env.SHOTS&&!canvas)await page.screenshot({path:'/tmp/current73.png'})
  await page.selectOption('#compare71','invert')
  assert.match(await result(),/Reversed · algae scattered/)
  await page.selectOption('#compare71','ignore')
  await page.selectOption('#shape73','bent')
  assert.match(await result(),/meal collected.*No drift cue · meal collected/)
  await page.selectOption('#shape73','straight')
  await page.selectOption('#flow71','-.55')
  assert.match(await result(),/meal collected.*No drift cue · out of time/)
  await page.selectOption('#source72','practice')
  assert(await page.isHidden('#closing73'))
  await page.selectOption('#source72','closing')
 }else if(practice){
  assert.match(await result(),/Own memory · meal collected.*Erased · out of time/)
  assert.match(await page.innerText('#learned71'),/39%.*24%/)
  await page.click('#training72 summary')
  assert.match(await page.innerText('#errors72'),/32 adjustments/)
  if(process.env.SHOTS&&!canvas)await page.screenshot({path:'/tmp/practice72.png'})
  await page.selectOption('#source72','learn')
  assert.match(await result(),/Erased · algae scattered/)
  await page.selectOption('#source72','practice')
 }else{
  assert.match(await result(),/Own memory · meal collected.*Erased · algae scattered/)
  if(process.env.SHOTS&&!canvas)await page.screenshot({path:'/tmp/graze71.png'})
 }

 await page.focus('#practice71');await page.keyboard.press('Home')
 if(current)assert.equal(await page.inputValue('#practice71'),'0')
 else if(practice)assert.match(await result(),/Own memory · out of time.*Erased · out of time/)
 else assert.match(await result(),/Own memory · algae scattered.*Erased · algae scattered/)
 await page.keyboard.press('End')
 await page.selectOption('#compare71','swap')
 assert.match(await result(),/Swapped/)
 if(practice){
  await page.selectOption('#body71','2')
  assert.match(await result(),/Swapped · algae scattered/)
 }
 await page.selectOption('#flow71','-.14')
 await page.selectOption('#body71','3')
 await page.selectOption('#compare71','tuned')
 assert(!/NaN/.test(await page.innerText('#land71')))
 await page.click('#play71')
 await page.waitForFunction(()=>+$('frame71').value<+$('frame71').max)
 await page.waitForFunction(()=>$('play71').textContent==='Replay')
 assert.equal(before===await snapshot(),true)
 await page.click('#setup71')
 const method=current?'closing':practice?'practice':'learn'
 assert.equal(await page.inputValue('#graze71'),method)
 assert(await page.isVisible('#filmConfig71'))
 await page.selectOption('#webRule54','draw')
 assert(await page.isHidden('#filmConfig71'))
 await page.selectOption('#webRule54','pods')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(m=>strait.basins.every(b=>b.film?.mode===m&&b.film.beds.length>0&&b.cells.every(c=>c.graze)),method))
 await page.evaluate(()=>{
  for(let i=0;i<55;i++)Passage.advance(strait)
  render();save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 if(current||practice)assert(await page.evaluate(()=>strait.basins.every(b=>b.cells.some(c=>c.graze.cruise?.updates>0))))
 const saved=await snapshot()
 await page.reload();await page.waitForSelector('#flank71')
 assert.equal(saved===await snapshot(),true)
 assert.match(await page.innerText('#live71'),/ripe patches/)
 await page.click('#copy71')
 assert(await page.isDisabled('#practice71'))
 if(current||practice){
  assert(await page.isDisabled('#source72'))
  assert.match(await page.innerText('#trace71'),/swimming updates/)
 }
 assert.match(await page.innerText('#learned71'),/calibration of #/)
 assert.equal(saved===await snapshot(),true)
 assert(await page.evaluate(()=>strait.basins.every(b=>Math.abs(FoodWeb.audit(b).error)<.00001)))
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 if(current){
  assert(await page.evaluate(()=>{
   for(const b of strait.basins){
    let count=0
    for(const bed of b.film.beds)reefBlades(b,bed,null,(a,d,e)=>{
     if(![...a,...d,...e].every(Number.isFinite))throw Error('Non-finite blade')
     count++
    })
    if(count!==5*b.film.beds.length)return false
    fronds(b,(_,curve)=>{
     for(const t of [0,.5,1])if(!curve(t).every(Number.isFinite))throw Error('Non-finite frond')
    })
   }
   return true
  }))
  assert.equal(saved===await snapshot(),true)
 }
 assert.deepEqual(errors,[])
 console.log(method,canvas?'Canvas':'WebGL','grazing, practice, replay, mobile, live reef, food ledger and reload passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
