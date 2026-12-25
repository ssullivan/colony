'use strict'
const assert=require('node:assert/strict'),{chromium}=require('playwright')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/fitness.html').href
const rows=require('./fitness-results.js'),{analyze}=require('./fitness-report.cjs')
const results=analyze(rows)
async function test(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(url.split('#')[0]+'#noDream')
  await page.waitForSelector('#seas button')
  assert.equal(await page.getAttribute('nav button[aria-pressed=true]','value'),'noDream')
  await page.click('button[value="wide"]')
  const download=page.waitForEvent('download')
  await page.click('#download')
  const file=await (await download).path()
  assert.deepEqual(JSON.parse(require('node:fs').readFileSync(file,'utf8')),rows)
  if(process.env.SHOTS)await page.screenshot({path:'/tmp/colony-fitness-85.png',fullPage:true})
  for(const width of [320,1024]){
   await page.setViewportSize({width,height:900})
   for(const [arm,metrics] of Object.entries(results)){
    const end=arm==='wide'?900:2400
    await page.click('button[value="'+arm+'"]')
    assert.equal(await page.isVisible('#tasteResult'),arm==='noTaste')
    if(arm==='noTaste'){
     const note=await page.innerText('#tasteResult')
     for(const k of ['with','without'])assert(note.includes(metrics.harmfulPct[k].toFixed(2)+'%'))
    }
    for(const [i,name] of [[1,'alive'],[2,'adult']]){
     await page.selectOption('#metric',String(i))
     const m=metrics[name+end],scale=i===1?.93:93
     const actual=await page.evaluate(()=>({
      with:+document.getElementById('with').textContent,
      without:+document.getElementById('without').textContent,
      delta:+document.getElementById('delta').textContent,
      n:document.querySelectorAll('#seas button').length,
      points:document.querySelectorAll('#curve circle').length,
      overflow:document.body.scrollWidth>innerWidth
     }))
     for(const k of ['with','without','delta'])assert(Math.abs(actual[k]-scale*m[k])<=.00501)
     const limits=[m.low,m.high].map(v=>(v>0?'+':'')+(v*scale).toFixed(2))
     assert((await page.innerText('#comparison')).includes(limits.join(' to ')))
     assert.equal(actual.n,24)
     assert.equal(actual.points,end/300)
     assert(!actual.overflow)
     await page.click('#seas button:last-child')
     assert.match(await page.innerText('#selection'),/^Sea 24 · /)
    }
   }
  }
  assert.deepEqual(errors,[])
  console.log('All circuits, paired counts, both outcomes, chart and layout passed',url)
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
