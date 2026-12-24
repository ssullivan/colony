'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(b,canvas){
 const page=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(60000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl'?null:get.call(this,kind,...args)}
 })
 await page.goto(url+'#look')
 await page.waitForSelector('#bars47 .meter47')
 const click=id=>page.click('#'+id)
 const read=()=>page.locator('#bars47 .meter47 span:last-child').allTextContents()
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const initial=await snapshot(),before=await read()
 assert.deepEqual(before,['0.49 skip','0.34 skip','0.34 skip','0.16 visit','0.16 visit'])
 await click('slow47')
 assert.equal((await read())[3],'0.57 skip')
 await click('swap47')
 assert.equal((await read())[3],'0.16 visit')
 await click('swap47')
 await click('quick47')
 await page.check('#blind47')
 assert.deepEqual(await read(),Array(5).fill('0.49 skip'))
 await page.uncheck('#blind47')
 await page.check('#mask47')
 assert.deepEqual((await read()).slice(3),['0.16 visit','0.49 skip'])
 await page.uncheck('#mask47')
 await page.selectOption('#count47','0')
 assert.deepEqual(await read(),Array(5).fill('0.49 skip'))
 await page.selectOption('#count47','2')
 assert.deepEqual(await read(),before)
 if(url.startsWith('http')){
  await page.click('#study47 summary')
  assert.equal(await page.locator('#seed47 option').count(),17)
  assert.equal(await page.locator('#rows47 tr').count(),4)
  assert.deepEqual(await page.locator('#accuracy47 .meter47 span:last-child').allTextContents(),['0.279','0.293','0.292','0.209','0.234','0.079'])
  await page.selectOption('#seed47','glimpse-3')
  assert(!(await page.innerText('#study47')).includes('NaN'))
 }
 assert(initial===await snapshot())
 for(const width of [320,390,1120]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  assert(await page.evaluate(()=>document.querySelector('#bars47 .meter47 div').offsetWidth>65))
 }
 await click('apply47')
 assert(await page.evaluate(()=>strait.basins.every(b=>b.lateral.mode==='adaptive'&&b.anemones.mode==='faces'&&
  b.anemones.hubs.length===12&&b.anemones.mirror==='motion'&&b.anemones.season.next===451)))
 await page.evaluate(()=>{
  for(let i=0;i<100;i++)Passage.advance(strait)
  render();save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const stored=await snapshot()
 await page.reload()
 await page.waitForSelector('#bars47 .meter47')
 assert.equal(await page.inputValue('#mode47'),'motion')
 assert(await page.evaluate(()=>p.t===100&&p.cells.some(c=>c.anemone.context.mirror?.watched)))
 assert(stored===await snapshot())
 assert((await page.innerText('#last47')).includes('Last sighting'))
 await page.selectOption('#mode47','both')
 await click('apply47')
 await click('prior46')
 await page.waitForSelector('#snap46')
 await page.evaluate(()=>{
  $('languageLab').close();$('reset').click()
  if($('policy47').value!=='both'||$('setupLook47').hidden)throw Error('Missing live observation rule')
  $('sense46').value='off';$('sense46').dispatchEvent(new Event('change'))
  if(!$('setupLook47').hidden)throw Error('Dependent setting still shown')
  $('sense46').value='fixed';$('policy47').value='delay'
  $('hold').checked=true;$('newpond').requestSubmit()
 })
 assert(await page.evaluate(()=>strait.basins.every(b=>b.lateral.mode==='fixed'&&b.anemones.mirror==='delay')))
 await page.click('.shadowLink:visible')
 await click('prior50')
 await click('prior49')
 await click('prior48')
 await click('prior47')
 await click('facesLink47')
 await page.waitForSelector('#pair45 strong')
 const renderer=await page.getAttribute('#ocean','data-renderer')
 assert.equal(renderer,canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(renderer,'second view, swap, same amplitude, widths, save, live controls, restart and navigation passed')
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
