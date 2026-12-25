'use strict'
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/../../index.html').href
async function test(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2})
  page.setDefaultTimeout(90000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
   window.pondOpens=0
   const open=indexedDB.open.bind(indexedDB)
   indexedDB.open=(name,...args)=>{
    if(name==='colony-habitat')window.pondOpens++
    return open(name,...args)
   }
  })
  for(const [n,model] of [[63,'both'],[108,'both'],[108,'control'],[63,'control'],[63,'compact'],[63,'wide']]){
   await page.goto(url+'?lab=associations&school='+n+'&model='+model)
   await page.waitForFunction(()=>window.document.getElementById('labClock')&&p.t>=85)
   await page.click('#labPause')
   const info=await page.evaluate(()=>{
    window.dispatchEvent(new Event('pagehide'))
    return {clock:$('labClock').textContent,timing:$('labTimes').textContent,
     opens:window.pondOpens,overflow:document.body.scrollWidth>innerWidth,
     local:localStorage.getItem('colony.wide70'),size:$('life38').value}
   })
   console.log(n,model,info.clock,info.timing)
   assert(info.timing.includes('ticks/s'))
   assert.equal(info.opens,0);assert.equal(info.local,null)
   assert.equal(info.overflow,false);assert.equal(info.size,n===63?'small':'standard')
   assert(await page.evaluate(()=>strait.basins.every(b=>!b.fly.association)))
   if(model==='control')continue
   assert(!/NaN|Infinity/.test(await page.innerText('#labScores')))
   await page.selectOption('#labBaseline','offset')
   assert.equal(await page.innerText('#labRef'),'One wt.')
   await page.selectOption('#labReadout','loss')
   await page.selectOption('#labBasin','3')
   await page.click('#labCells summary')
   await page.waitForSelector('#labPattern canvas',{timeout:12000})
   assert.equal(await page.locator('#labPattern canvas').count(),model==='both'?2:1)
   await page.waitForSelector('#labLessons td')
   await page.selectOption('#labFish',{index:1})
   await page.selectOption('#labReadout','trusted')
   assert(!/NaN|undefined/.test(await page.innerText('#labLessons')))
   await page.selectOption('#labRenderer','Canvas')
   assert.match(await page.innerText('#labTimes'),/Canvas/)
   const t=await page.evaluate(()=>p.t)
   await page.click('#labPause')
   await page.waitForFunction(t=>p.t>t,t)
  }
  await page.selectOption('[name=school]','108')
  await page.click('#memoryLab .primary')
  await page.waitForFunction(()=>document.getElementById('labClock')&&p.t>0)
  assert.equal(await page.inputValue('[name=school]'),'108')
  await page.setViewportSize({width:1280,height:800})
  await page.click('#memoryLab a')
  await page.waitForFunction(()=>document.getElementById('ocean').dataset.renderer)
  assert.equal(await page.evaluate(()=>window.pondOpens),1)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
