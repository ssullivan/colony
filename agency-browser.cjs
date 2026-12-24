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
 await page.goto(url+'#school')
 await page.waitForSelector('#spawn58')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 const read=id=>page.innerText('#'+id)
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  if(process.env.SHOTS&&!canvas&&width!==320){
   await page.locator('#school58').evaluate(el=>el.scrollIntoView({block:'start'}))
   await page.screenshot({path:'/tmp/school58-'+width+'.png'})
  }
 }
 for(let i=1;i<=15;i++){
  await page.evaluate(n=>{$('size58').value=n;$('size58').oninput()},i)
  assert.match(await read('verdict58'),/Correct/)
  assert.equal((await read('ka58')).split(' · ')[1],(await read('kb58')).split(' · ')[1])
  await page.click('#mix58')
 }
 for(const kind of ['star','fish','pebble','mix','minnow']){
  await page.selectOption('#pattern58',kind)
  assert.match(await read('verdict58'),/Correct/)
 }
 const image=()=>page.evaluate(()=>$('a58').toDataURL())
 const frame=await image()
 await page.selectOption('#course58','shell')
 assert.equal(await image(),frame)
 await page.selectOption('#course58','mixed')
 await page.selectOption('#pattern58','crowd')
 await page.focus('#grips58');await page.keyboard.press('Home')
 assert.match(await read('verdict58'),/No preference/)
 assert.match(await read('choice58'),/Press/)
 await page.selectOption('#rim58','automatic')
 assert.match(await read('choice58'),/Wait/)
 await page.selectOption('#rim58','fragile')
 assert.match(await read('choice58'),/Wait/)
 assert.equal(await page.locator('#history58 span').count(),64)
 await page.focus('#rounds58');await page.keyboard.press('Home')
 assert.equal(await page.locator('#history58 span').count(),2)
 assert.match(await read('shiftResult58'),/changed/)
 await page.selectOption('#shiftTest58','fixed')
 assert.match(await read('shiftResult58'),/stayed/)
 await page.selectOption('#shiftTest58','flip')
 assert(before===await snapshot())
 await page.click('#spawn58')
 assert.equal(await page.inputValue('#founder58'),'mixed')
 assert.equal(await page.inputValue('#nestRule56'),'agency')
 await page.evaluate(()=>{$('newseed').value='weave';$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>{
  for(let t=0;t<70;t++)Passage.advance(strait)
  render();save()
  return strait.basins.every(b=>b.nests?.policy?.founder&&b.nests.policy.mixed&&b.nests.policy.adaptive&&b.nests.policy.shiftStart===0&&b.nests.wash)&&p.nests.placed>0
 }))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const saved=await snapshot()
 await page.reload()
 await page.waitForSelector('#live58')
 assert(saved===await snapshot())
 assert.match(await read('status58'),/School-trained/)
 await page.click('#follow58')
 await page.waitForSelector('#lock')
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','school, equal area, all actions, inspection, saved weights and reload passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
