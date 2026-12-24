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
 await page.goto(url+'#inquire')
 await page.waitForSelector('#map49 svg')
 const click=id=>page.click('#'+id)
 const read=id=>page.innerText('#'+id)
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 assert.match(await read('outcome49'),/Tap · Rose · -1 energy/)
 assert.match(await read('test49'),/0.11 pain and visits/)
 await click('shift49')
 assert.match(await read('test49'),/0.50 pain and skips/)
 await click('shift49')
 for(const [key,contact] of [['passive','Honey · +10'],['near','Honey · -1'],['visit','Rose · -10'],['tap','Rose · -1']]){
  await page.selectOption('#rule49',key)
  assert((await read('outcome49')).includes(contact))
 }
 await click('replay49')
 await page.waitForFunction(()=>$('frame49').value!==$('frame49').max)
 await page.waitForFunction(()=>$('frame49').value===$('frame49').max)
 await page.focus('#frame49')
 await page.keyboard.press('Home')
 assert.match(await read('outcome49'),/Swimming/)
 await page.keyboard.press('End')
 assert.match(await read('outcome49'),/Tap/)
 if(url.startsWith('http')){
  await page.click('#study49 summary')
  assert.equal(await page.locator('#seed49 option').count(),17)
  assert.equal(await page.locator('#rows49 tr').count(),4)
  assert.match(await read('shadow49'),/684.*0.2171.*0.2210/)
  assert.match(await read('example49'),/#144/)
  await page.selectOption('#score49','cost')
  assert((await read('rows49')).includes('37.4%'))
  await page.selectOption('#seed49','search-1')
  assert((await read('example49')).includes('No forecast'))
  assert(!(await read('study49')).includes('NaN'))
 }
 for(const width of [320,390,1120]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  assert(await page.evaluate(()=>document.querySelector('#map49 svg').clientWidth>=225))
 }
 assert(before===await snapshot())
 await click('apply49')
 assert(await page.evaluate(()=>strait.basins.every(b=>b.anemones.fins.inquiry==='tap'&&b.anemones.fins.mode==='local'&&
  b.anemones.hubs.length===12&&b.anemones.season.next===451)))
 await page.evaluate(()=>{
  for(let i=0;i<90;i++)Passage.advance(strait)
  render();save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const stored=await snapshot()
 await page.reload()
 await page.waitForSelector('#map49 svg')
 assert.equal(await page.inputValue('#mode49'),'tap')
 assert(stored===await snapshot())
 await page.selectOption('#mode49','near')
 await click('apply49')
 await click('prior48')
 await page.waitForSelector('#pair48 strong')
 await page.evaluate(()=>{
  $('languageLab').close();$('reset').click()
  if($('inquiry49').value!=='near'||$('setupInquiry49').hidden)throw Error('Missing investigation rule')
  $('tailsRule48').value='neutral';$('tailsRule48').dispatchEvent(new Event('change'))
  if(!$('setupInquiry49').hidden)throw Error('Investigation still shown')
  $('tailsRule48').value='local';$('tailsRule48').dispatchEvent(new Event('change'))
  $('inquiry49').value='visit'
  $('hold').checked=true;$('newpond').requestSubmit()
 })
 assert(await page.evaluate(()=>strait.basins.every(b=>b.anemones.fins.inquiry==='visit')))
 await page.click('.webLink:visible')
 await page.click('#prior53')
 await click('prior52')
 await click('prior51')
 await click('prior50')
 await click('prior49')
 assert.equal(await page.inputValue('#mode49'),'visit')
 const renderer=await page.getAttribute('#ocean','data-renderer')
 assert.equal(renderer,canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(renderer,'fin taps, seasonal reversal, replay, investigation rules, layout, study, save, restart and navigation passed')
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
