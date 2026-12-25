'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function test(browser,phone){
 const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1260,height:900},isMobile:phone,hasTouch:phone})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
 if(phone)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(k,...args){return k==='webgl'?null:get.call(this,k,...args)}
 })
 await page.goto(url+'#listening')
 await page.waitForSelector('#plates91 svg')
 const state=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await state()
 const labels=()=>page.locator('#plates91 b').allTextContents()
 console.log(phone?'phone':'desk',await labels())
 if(process.env.SHOTS)await page.screenshot({path:'/tmp/listening-'+(phone?'phone':'desk')+'.png'})
 assert(await page.evaluate(()=>{const l=document.getElementById('languageLab');return l.scrollWidth<=l.clientWidth+1}))
 const initial=await labels()
 assert(!initial.includes('No mark'))
 await page.selectOption('#mapping91','reverse')
 const after=await labels()
 for(const [i,word] of initial.entries())if(word!=='Undecided')assert.notEqual(after[i],word)
 await page.selectOption('#channel91','4')
 await page.selectOption('#angle91','45')
 await page.selectOption('#control91','erased')
 assert.deepEqual(await labels(),['Undecided','Undecided'])
 await page.selectOption('#control91','missing')
 assert.deepEqual(await labels(),['No mark','No mark'])
 await page.selectOption('#control91','unpaired')
 assert.deepEqual(await labels(),['Undecided','Undecided'])
 await page.selectOption('#reader91',{index:1})
 await page.selectOption('#caller91',{index:1})
 assert.equal(await page.locator('#weights91 b').count(),8)
 assert(before===await state(),'the experiment changed the sea')
 await page.selectOption('#labSelect34','hunt90')
 await page.selectOption('#lessons90','6')
 await page.selectOption('#baseline91','absolute')
 await page.click('#exit21')
 await page.click('#question .listenLink91')
 await page.waitForSelector('#plates91 svg')
 assert.deepEqual(errors,[])
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{for(const phone of [true,false])await test(b,phone)}finally{await b.close()}
 console.log('Shell lesson, erasure, isolation and live weight inspector passed')
})().catch(e=>{console.error(e);process.exitCode=1})
