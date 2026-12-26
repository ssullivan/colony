'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const base=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
 await page.goto(base+'#listening',{timeout:90000})
 await page.waitForSelector('#marks93')
 assert.equal(await page.locator('#site93 option').count(),24)
 assert.equal(await page.locator('#bed93 g').count(),3)
 assert(await page.evaluate(()=>populationSize()===40&&strait.basins.flatMap(q=>q.cells).filter(c=>c.hunter).length===10))
 await page.selectOption('#site93','2')
 await page.selectOption('#reader91',{index:1})
 assert(!/NaN|undefined/.test(await page.innerText('#marks93')))
 await page.evaluate(()=>{
  const [a,b]=p.cells.filter(c=>!c.hunter)
  a.age=11999;a.e=90;b.e=.000001
  Passage.advance(strait)
 })
 await page.selectOption('#labSelect34','life53')
 assert.equal(await page.innerText('#energy93'),'1')
 assert.equal(await page.innerText('#age93'),'1')
 await page.click('#start93')
 assert.equal(await page.inputValue('#life38'),'hunters')
 assert.equal(await page.inputValue('#nestRule56'),'free')
 assert(await page.isVisible('#terms93'))
 assert.equal(await page.textContent('#hunters93'),'10')
 await page.selectOption('#life38','coast')
 assert.equal(await page.textContent('#hunters93'),'6')
 await page.selectOption('#life38','hunters')
 await page.evaluate(()=>{
  $('size65').value='3';$('withHunters').checked=true;$('hold').checked=true
  $('newpond').requestSubmit()
 })
 assert.deepEqual(await page.evaluate(()=>strait.basins.map(b=>b.cells.filter(c=>c.hunter).length)),[4,3,3])
 await page.evaluate(()=>$('reset').click())
 await page.evaluate(()=>{
  $('size65').value='3';$('withHunters').checked=false;$('hold').checked=true
  $('newpond').requestSubmit()
  Passage.advance(strait);render()
 })
 assert(await page.evaluate(()=>strait.basins.length===3&&populationSize()===40&&strait.basins.every(b=>b.nests.free&&!b.predation)))
 assert.deepEqual(errors,[])
 console.log('Live beds, mortality, setup and three-basin sea passed',base)
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
