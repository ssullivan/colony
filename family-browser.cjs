'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const base=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(60000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
 await page.goto(base)
 await page.click('#question .lifeLink')
 await page.waitForSelector('#family94')
 assert(await page.evaluate(()=>p.web?.shoal?.mode==="learn"&&p.shore95&&p.nursery.mode==='hunters'&&populationSize()===40))
 await page.click('#start93')
 await page.selectOption('#webRule54','learn')
 await page.selectOption('#prey100','legacy')
 assert(await page.isVisible('#starterOption93'))
 await page.selectOption('#prey100','loop')
 assert(await page.isHidden('#starterOption93'))
 await page.check('#hold')
 await page.evaluate(()=>$('newpond').requestSubmit())
 const stats=await page.evaluate(()=>{
  const [c,d]=p.cells.filter(o=>!o.hunter)
  Family.birth(d,c)
  d.age=0
  const answer={silvers:strait.basins.reduce((n,b)=>n+b.web.shoal.founders,0),pods:strait.basins.reduce((n,b)=>n+b.web.pods.founders,0)}
  for(let i=0;i<4;i++)Passage.advance(strait)
  inspect(d,decide(p,d))
  render();save()
  return answer
 })
 assert.deepEqual(stats,{silvers:30,pods:80})
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 await page.reload()
 await page.waitForFunction(()=>typeof p!=='undefined'&&!!p?.web)
 assert(await page.evaluate(()=>p.cells.some(c=>c.temporal.mind.family?.adult.some(Boolean))))
 await page.click('#question .lifeLink')
 assert(await page.isVisible('#family94'))
 assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 assert.deepEqual(errors,[])
 console.log('Family tab, food web, imprint, save, reload and phone layout passed',base)
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
