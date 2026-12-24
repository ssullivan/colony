'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]
if(!url?.startsWith('http'))throw Error('Supply a served Colony URL')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{
  const page=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  const errors=[]
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await page.goto(url+'#shared')
  await page.waitForSelector('#results50')
  const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
  const initial=await snapshot()
  assert.equal(await page.locator('#task50 option').count(),7)
  assert.equal(await page.locator('#water50 option').count(),7)
  assert.equal(await page.locator('#errors50>div').count(),7)
  assert.equal(await page.locator('#borrow50 tr').count(),2)
  assert.equal(await page.locator('#cost50 tr').count(),3)
  assert.match(await page.innerText('#effect50'),/5 of 6/)
  assert.match(await page.innerText('#borrow50'),/0.043862/)
  await page.click('#spend50 summary')
  await page.click('#trustStudy50 summary')
  assert.equal(await page.locator('#trustRows50 tr').count(),6)
  for(const width of [320,390,1120]){
   await page.setViewportSize({width,height:844})
   assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  }
  await page.setViewportSize({width:320,height:844})
  await page.selectOption('#task50','0')
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  assert(!await page.isVisible('#transfer50'))
  assert.equal(await page.locator('#trustRows50 tr').count(),5)
  assert.match(await page.innerText('#trustRows50'),/48.9%/)
  assert.match(await page.innerText('#errors50'),/0.017231/)
  assert.match(await page.innerText('#target50'),/12,632/)
  for(let i=0;i<=6;i++){
   await page.selectOption('#task50',String(i))
   await page.selectOption('#water50','sparse-reef-'+i%6)
   assert(!(await page.innerText('#results50')).includes('NaN'))
  }
  assert.equal(await page.locator('#neuron33 option').count(),26)
  assert(initial===await snapshot())
  assert.deepEqual(errors,[])
  console.log('Sparse comparison, transfer controls, seven outcomes, seed filters, widths and unchanged live brain passed')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
