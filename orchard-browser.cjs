'use strict'
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e))
 await page.goto(url+'#gardens')
 await page.waitForSelector('#chart36')
 const saved=()=>page.evaluate(()=>JSON.stringify(strait))
 const start=await saved()
 const motion=()=>page.textContent('#motion36')
 await page.click('#back36')
 assert((await motion()).includes('Tick +10'))
 assert.equal(await page.inputValue('#drive36'),'-62')
 await page.click('#again36')
 for(const id of ['pitch36','yaw36'])await page.locator('#'+id).evaluate(el=>{el.value=45;el.dispatchEvent(new Event('input'))})
 await page.click('#step36')
 assert.match(await motion(),/Pitch [1-9]\d*° · Heading [1-9]/)
 await page.selectOption('#arch36','1')
 await page.click('#step36')
 await page.click('#auto36')
 await page.waitForSelector('#path35')
 assert.equal(start===await saved(),true)
 await page.selectOption('#labSelect34','garden36')
 for(const width of [320,1120]){
  await page.setViewportSize({width,height:740})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 assert(await page.evaluate(()=>{
  paused=true
  $('exit21').click()
  for(const mode of ['scent36','quiet36','combined','v35']){
   $('reset').click()
   $('system21').value=mode;$('hold').checked=true
   $('newpond').requestSubmit()
   if(currentSystem()!==mode)return false
  }
  if(p.orchard||!p.ledges)return false
  for(let t=0;t<3;t++)Passage.advance(strait)
  const snapshot=()=>JSON.stringify(strait.basins.map(b=>b.cells.map(c=>[c.id,c.rim,c.mouth,c.fly,c.gut])))
  const prev=snapshot()
  $('openLanguage').click();$('add36').click()
  return prev===snapshot()&&currentSystem()==='combined'&&strait.basins.every(b=>b.orchard.since===3)
 }))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 await page.reload()
 await page.waitForSelector('#chart36')
 assert(await page.evaluate(()=>p.t===3&&p.orchard.mode==='return'))
 await page.click('#track36')
 await page.waitForSelector('#attitude35')
 assert.deepEqual(errors,[])
 console.log('Pilot, signed thrust, pitch and yaw, pure copies, sizes, v35 save upgrade, controls and follow passed')
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
