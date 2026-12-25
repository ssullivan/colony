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
 await page.goto(url+'#tempo')
 await page.waitForSelector('#spawn62')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 const read=id=>page.innerText('#'+id)
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  if(process.env.SHOTS&&!canvas&&width!==320){
   await page.locator('#tempo62').evaluate(el=>el.scrollIntoView({block:'start'}))
   await page.screenshot({path:'/tmp/tempo62-'+width+'.png'})
  }
 }
 const bars=()=>page.locator('#twins62 b').allTextContents()
 assert.deepEqual(await bars(),['78% push','21% push'])
 await page.selectOption('#edit62','swap')
 assert.deepEqual(await bars(),['21% push','78% push'])
 await page.selectOption('#edit62','erase')
 assert.deepEqual(await bars(),['59% push','59% push'])
 await page.focus('#breaks62');await page.keyboard.press('ArrowRight')
 assert.deepEqual(await bars(),['59% push','12% push'])
 await page.click('#reset62')
 await page.focus('#delay62');await page.keyboard.press('Home')
 assert.equal(await page.inputValue('#delay62'),'8')
 await page.click('#results62 summary')
 assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 assert(before===await snapshot())
 await page.click('#spawn62')
 assert.equal(await page.inputValue('#nestRule56'),'tempo')
 assert.equal(await page.inputValue('#life38'),'long')
 assert.equal(await page.inputValue('#webRule54'),'hunt')
 assert(!await page.isChecked('#bank61'))
 await page.evaluate(()=>{$('newseed').value='weave';$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>{
  for(let t=0;t<85;t++)Passage.advance(strait)
  render();save()
  return strait.basins.every(b=>b.nests?.tempo&&b.nests.wash&&b.web)&&p.cells.some(c=>c.nest.tempo?.lessons>0)
 }))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const saved=await snapshot()
 await page.reload()
 await page.waitForSelector('#live62')
 assert(saved===await snapshot())
 assert.match(await read('summary62'),/predictions changed/)
 assert.equal(await page.locator('#odds62 b').count(),4)
 assert.match(await read('log62'),/timing lessons/)
 await page.selectOption('#subject62',{index:1})
 assert(saved===await snapshot())
 await page.click('#follow62')
 await page.waitForSelector('#lock')
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.match(await read('work56'),/timing lessons/)
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','memory swap, interruption, layout, live probes and reload passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
