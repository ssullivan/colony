'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser,phone){
 const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1260,height:900},isMobile:phone,hasTouch:phone})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
 if(phone)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(k,...args){return k==='webgl'?null:get.call(this,k,...args)}
 })
 await page.goto(url+'#hunters')
 await page.waitForSelector('#swim90 svg')
 if(process.env.SHOTS)await page.screenshot({path:'/tmp/hunt90-'+(phone?'phone':'desk')+'.png'})
 assert(await page.evaluate(()=>strait.basins.every(q=>q.hunt90.mode==='learn'&&q.fly.association===2048)))
 assert.equal(await page.locator('#swim90 section').count(),3)
 const state=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await state()
 const text=()=>page.locator('#swim90').textContent(),first=await text()
 await page.selectOption('#side90','-1')
 await page.selectOption('#lessons90','6')
 await page.selectOption('#speed90','-2')
 await page.selectOption('#part90','both')
 assert.notEqual(first,await text())
 const twins=await page.locator('#swim90 svg').evaluateAll(all=>all.map(el=>el.innerHTML))
 assert.equal(twins[1],twins[2])
 await page.selectOption('#hunter90','1')
 assert(await page.evaluate(()=>{const lab=document.getElementById('languageLab');return lab.scrollWidth<=lab.clientWidth+1}))
 assert(before===await state(),'trial changed the pond')
 await page.click('#freeze90')
 assert(await page.evaluate(()=>strait.basins.every(q=>q.hunt90.mode==='fixed')))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 await page.reload()
 await page.waitForSelector('#swim90 svg')
 assert(await page.evaluate(()=>strait.basins.every(q=>q.hunt90.mode==='fixed')))
 await page.click('#freeze90')
 assert(await page.evaluate(()=>strait.basins.every(q=>q.hunt90.mode==='learn')))
 await page.selectOption('#labSelect34','reef86')
 await page.waitForSelector('#map86 button')
 await page.click('#exit21')
 await page.click('#question .huntLink90')
 await page.waitForSelector('#swim90 svg')
 assert.deepEqual(errors,[])
 console.log(phone?'phone':'desktop','trial, separation, freeze and lab switching passed')
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{for(const phone of [true,false])await check(b,phone)}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
