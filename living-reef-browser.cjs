'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser,phone){
 const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1260,height:900},isMobile:phone,hasTouch:phone})
 page.setDefaultTimeout(60000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
 if(phone)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(k,...args){return k==='webgl'?null:get.call(this,k,...args)}
 })
 await page.goto(url+'#living-reef')
 await page.waitForSelector('#map86 button')
 const shot=async name=>{if(process.env.SHOTS)await page.screenshot({path:'/tmp/reef86-'+(phone?'phone':'desk')+name+'.png'})}
 await shot('-panel')
 assert.equal(await page.getAttribute('#ocean','data-renderer'),phone?'Canvas':'WebGL')
 assert(await page.evaluate(()=>strait.basins.every(q=>q.fly.association===2048&&q.reef86.beds.length===24)))
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 for(const i of ['0','1','2','3','4']){
  await page.selectOption('#basin86',i)
  const states=()=>page.locator('#map86 button').evaluateAll(els=>els.map(e=>e.dataset.open==='true'))
  const now=await states()
  assert.equal(now.length,24);assert.equal(now.filter(Boolean).length,12)
  await page.click('#flip86')
  assert.deepEqual(await states(),now.map(v=>!v))
  await page.click('#flip86')
 }
 await page.click('#map86 button:last-child')
 assert.equal(await page.getAttribute('#map86 button:last-child','aria-pressed'),'true')
 assert.equal(before===await snapshot(),true)
 assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 await page.click('#exit21')
 await page.evaluate(()=>{paused=true;render()})
 await shot('-pond')
 await page.click('#question .reefLink86')
 await page.waitForSelector('#live86')
 await page.click('#reef86 summary')
 await page.click('#reef86 .flyLink')
 await page.waitForSelector('#preview85')
 await page.click('#exit21')
 await page.evaluate(()=>{
  paused=true
  for(let t=0;t<14;t++)Passage.advance(strait)
  render();save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const saved=await snapshot()
 await page.reload()
 await page.waitForSelector('#live86')
 assert.equal(saved===await snapshot(),true)
 await page.evaluate(()=>{
  $('exit21').click()
  $('reset').click()
  if($('ground39').value!=='living')throw Error('wrong habitat on reload')
  $('ground39').value='off'
  $('hold').checked=true
  $('newpond').requestSubmit()
  document.querySelector('#question .reefLink86').click()
 })
 await page.waitForSelector('#add86')
 assert(await page.evaluate(()=>strait.basins.every(q=>!q.reef86)))
 await page.click('#add86')
 await page.waitForSelector('#live86')
 assert(await page.evaluate(()=>strait.basins.every(q=>q.reef86&&q.fly.association===2048)))
 assert.deepEqual(errors,[])
 console.log(phone?'Canvas phone':'WebGL desktop','map, phase, isolation, pond, persistence and upgrade passed')
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{for(const phone of [true,false])await check(b,phone)}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
