'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(b,canvas){
 const page=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(90000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(name,...args){return name==='webgl'?null:get.call(this,name,...args)}
 })
 await page.goto(url+'#nests')
 await page.waitForSelector('#trial56')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const initial=await snapshot()
 assert(!await page.isVisible('#live56'))
 assert.match(await page.innerText('#result56'),/new shelf, shell 4/)
 await page.selectOption('#policy56','timer')
 assert.match(await page.innerText('#result56'),/extra shells/)
 await page.selectOption('#policy56','blank')
 assert.match(await page.innerText('#result56'),/too early/)
 await page.selectOption('#policy56','pulse')
 await page.focus('#tick56');await page.keyboard.press('End')
 assert.equal(await page.innerText('#action56'),'Shelter complete')
 await page.click('#play56')
 await page.waitForFunction(()=>+$('tick56').value>1)
 await page.click('#play56')
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 if(process.env.SHOTS&&!canvas){
  await page.locator('#nest56').evaluate(el=>el.scrollIntoView({block:'start'}))
  await page.screenshot({path:'/tmp/nests56.png'})
 }
 assert(initial===await snapshot())
 await page.click('#build56')
 assert.equal(await page.inputValue('#nestRule56'),'pulse')
 await page.evaluate(()=>{
  $('newseed').value='weave';$('hold').checked=true;$('newpond').requestSubmit()
 })
 assert(await page.evaluate(()=>{
  if(!strait.basins.every(b=>b.nests?.mode==='pulse'))return false
  for(let t=0;t<160;t++){
   Passage.advance(strait)
   if(p.nests.placed&&p.cells.some(c=>c.nest.load!=null))break
  }
  render();save()
  return p.nests.placed&&p.cells.some(c=>c.nest.load!=null)
 }))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const saved=await snapshot()
 await page.reload()
 await page.waitForSelector('#follow56')
 assert(saved===await snapshot())
 await page.click('#follow56')
 await page.waitForSelector('#lock')
 assert.match(await page.innerText('#lock'),/Carrying/)
 if(process.env.SHOTS)await page.screenshot({path:'/tmp/nest-carrier-'+(canvas?'canvas':'gl')+'.png'})
 await page.click('#portrait24')
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','practice, modes, save, live grip, inspector and layout passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
