'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser,canvas){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(90000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(name,...args){return name==='webgl'?null:get.call(this,name,...args)}
 })
 await page.goto(url+'#pleasure')
 await page.waitForSelector('#spawn63')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 const read=id=>page.innerText('#'+id)
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  if(process.env.SHOTS&&!canvas&&width!==320){
   await page.locator('#joy63').evaluate(el=>el.scrollIntoView({block:'start'}))
   await page.screenshot({path:'/tmp/joy63-'+width+'.png'})
  }
 }
 const amber=async()=>Number((await read('share63')).match(/Amber (\d+)/)[1])
 const initial=await amber()
 assert(initial>50)
 await page.selectOption('#memory63','erase')
 assert(await amber()<50)
 await page.selectOption('#memory63','swap')
 const moved=await amber()
 await page.selectOption('#memory63','keep')
 assert(initial>moved)
 await page.focus('#hunger63');await page.keyboard.press('Home')
 assert(await amber()<initial)
 await page.click('#reset63')
 await page.click('#bad63')
 assert.match(await read('last63'),/Less pleasant/)
 assert(await amber()<initial)
 await page.click('#pearl63')
 await page.click('#reset63')
 assert.equal(await amber(),initial)
 await page.click('#results63 summary')
 assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 assert(before===await snapshot())
 await page.click('#spawn63')
 assert.equal(await page.inputValue('#pleasure63'),'full')
 await page.evaluate(()=>{$('newseed').value='weave';$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>{
  for(let t=0;t<140;t++)Passage.advance(strait)
  render();save()
  return strait.basins.every(b=>b.pleasure?.mode==='full'&&b.cells.every(c=>c.pleasure))&&p.pleasure.lessons>0
 }))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const saved=await snapshot()
 await page.reload()
 await page.waitForSelector('#live63')
 assert(saved===await snapshot())
 assert.match(await read('basin63'),/preference lessons/)
 assert.equal(await page.locator('#body63 b').count(),3)
 assert.match(await read('recent63'),/gut response/)
 await page.selectOption('#subject63',{index:1})
 assert(saved===await snapshot())
 await page.click('#follow63')
 await page.waitForSelector('#lock')
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.match(await read('feeling63'),/Pleasure .*Anticipation/)
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','pleasure, transfer, layout, delayed lessons and reload passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
