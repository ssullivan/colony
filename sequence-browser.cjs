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
 await page.goto(url+'#sequence')
 await page.waitForSelector('#spawn59')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 const read=id=>page.innerText('#'+id)
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  if(process.env.SHOTS&&!canvas&&width!==320){
   for(const id of ['sequence59','map59']){
    await page.locator('#'+id).evaluate(el=>el.scrollIntoView({block:'start'}))
    await page.screenshot({path:'/tmp/'+id+'-'+width+'.png'})
   }
  }
 }
 assert.match(await read('outcome59'),/dashed ring/)
 await page.click('#end59')
 assert.match(await read('outcome59'),/picked it up/)
 await page.check('#take59')
 assert.match(await read('outcome59'),/empty spot/)
 await page.selectOption('#track59','blind')
 await page.click('#end59')
 assert.match(await read('outcome59'),/no target/)
 await page.selectOption('#track59','builder')
 await page.uncheck('#take59')
 await page.selectOption('#way59','carry')
 assert.match(await read('estimate59'),/2\.9/)
 await page.check('#erase59')
 assert.match(await read('estimate59'),/0\.99/)
 assert(before===await snapshot())
 await page.click('#spawn59')
 assert.equal(await page.inputValue('#nestRule56'),'builder')
 await page.evaluate(()=>{$('newseed').value='weave';$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>{
  for(let t=0;t<90;t++)Passage.advance(strait)
  render();save()
  return strait.basins.every(b=>b.nests?.kelp?.calls&&b.nests.wash)&&p.nests.placed>0
 }))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const saved=await snapshot()
 await page.reload()
 await page.waitForSelector('#live59')
 assert(saved===await snapshot())
 assert.match(await read('story59'),/strokes searching/)
 await page.click('#inspect59')
 await page.waitForSelector('#lock')
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','memory, intervention, teaching, layout, live builders and reload passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
