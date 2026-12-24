'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(b,canvas){
 const page=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(90000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl'?null:get.call(this,kind,...args)}
 })
 await page.goto(url+'#patience')
 await page.waitForSelector('#twins50 strong')
 const click=id=>page.click('#'+id)
 const read=id=>page.innerText('#'+id)
 const choices=()=>page.locator('#twins50 strong').allTextContents()
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 const split=['Test first','Eat now']
 assert.deepEqual(await choices(),split)
 assert.deepEqual(await page.locator('#twins50 span').allTextContents(),['+9 energy','+10 energy'])
 await click('sting50')
 assert.deepEqual(await choices(),split)
 assert.deepEqual(await page.locator('#twins50 span').allTextContents(),['-1 energy','-10 energy'])
 await click('swap50')
 assert.deepEqual(await choices(),[...split].reverse())
 await page.focus('#hunger50')
 await page.keyboard.press('End')
 assert.deepEqual(await choices(),['Eat now','Eat now'])
 await page.click('#ready50 details summary')
 await click('reset50')
 assert.deepEqual(await choices(),split)
 assert.match(await read('values50'),/83%.*50%/)
 await page.selectOption('#rule50','innate')
 assert.deepEqual(await choices(),['Test first','Test first'])
 await page.focus('#gene50')
 await page.keyboard.press('Home')
 assert.deepEqual(await choices(),['Eat now','Eat now'])
 await click('reset50')
 if(url.startsWith('http')){
  await page.click('#study50 summary')
  assert.equal(await page.locator('#seed50 option').count(),17)
  assert.equal(await page.locator('#rows50 tr').count(),5)
  assert.match(await read('rows50'),/38.1%/)
  await page.selectOption('#group50','memory')
  assert.match(await read('rows50'),/2184.*625.*0.205/)
  for(const key of ['test','memory','life']){
   await page.selectOption('#group50',key)
   await page.selectOption('#seed50','crown-15')
   assert(!(await read('study50')).includes('NaN'))
  }
 }
 for(const width of [320,390,1120]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  assert(await page.evaluate(()=>document.querySelector('#twins50 svg').clientWidth>=110))
 }
 assert(before===await snapshot())
 await click('apply50')
 assert(await page.evaluate(()=>strait.basins.every(b=>b.anemones.fins.patience==='learn'&&b.anemones.fins.inquiry==='tap'&&
  b.anemones.hubs.length===12&&b.anemones.season.next===451)))
 await page.evaluate(()=>{
  for(let i=0;i<64;i++)Passage.advance(strait)
  const o={shut:12,fold:2}
  if(crownSpread(o,2)!==1||crownSpread(o,5)>.15||crownSpread(o,11)<=crownSpread(o,10)||crownSpread(o,12)!==1)
   throw Error('Missing retraction')
  let tips=0,petals=0
  reefBlooms({t:11,anemones:{beds:[{x:5,y:5,z:2,kind:0,...o}]}},false,()=>tips++,()=>petals++)
  if(petals!==7||tips!==8)throw Error('Wrong crown detail')
  render();save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const stored=await snapshot()
 await page.reload()
 await page.waitForSelector('#twins50 strong')
 assert.equal(await page.inputValue('#mode50'),'learn')
 assert(stored===await snapshot())
 assert(await page.evaluate(()=>strait.basins.some(b=>b.cells.some(c=>c.anemone.context.patience?.choices))))
 await page.selectOption('#mode50','innate')
 await click('apply50')
 await click('prior49')
 await page.waitForSelector('#map49 svg')
 await page.evaluate(()=>{
  $('languageLab').close();$('reset').click()
  if($('patience50').value!=='innate'||$('setupWait50').hidden)throw Error('Missing feeding rule')
  $('tailsRule48').value='neutral';$('tailsRule48').dispatchEvent(new Event('change'))
  if(!$('setupWait50').hidden)throw Error('Feeding rule still shown')
  $('tailsRule48').value='local';$('tailsRule48').dispatchEvent(new Event('change'))
  $('patience50').value='test'
  $('hold').checked=true;$('newpond').requestSubmit()
 })
 assert(await page.evaluate(()=>strait.basins.every(b=>b.anemones.fins.patience==='test')))
 await page.click('.webLink:visible')
 await page.click('#prior53')
 await click('prior52')
 await click('prior51')
 await click('prior50')
 assert.equal(await page.inputValue('#mode50'),'test')
 await click('wide50')
 await page.waitForSelector('#shared50[open]')
 if(url.startsWith('http'))await page.waitForSelector('#results50')
 const renderer=await page.getAttribute('#ocean','data-renderer')
 assert.equal(renderer,canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(renderer,'timely meal swap, hunger, inheritance, sting, folds, chart, layout, save, restart and sparse navigation passed')
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
