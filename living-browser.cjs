'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser,canvas){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(60000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(name,...args){return name==='webgl'?null:get.call(this,name,...args)}
 })
 await page.goto(url+'#touch')
 await page.waitForSelector('#skin70')
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 assert.equal(await page.evaluate(()=>W),1440)
 assert(await page.evaluate(()=>{
  const pose=cameraPose(800,480,0,0,1)
  const point=pose.project({x:1344,y:360,z:80})
  return Math.abs(pose.unproject(point.x,point.y).x-1344)<1e-6
 }))
 assert.equal(await page.locator('#visits70 button').count(),5)
 assert.equal(await page.locator('#skin70 title').count(),14)
 const read=()=>page.innerText('#report70')
 assert.match(await read(),/right · 80%/)
 if(process.env.SHOTS&&!canvas)await page.screenshot({path:'/tmp/skin70.png'})
 await page.selectOption('#roll70','1.2')
 assert.match(await read(),/back · 75%/)
 await page.focus('#hold70');await page.keyboard.press('End')
 assert.match(await read(),/back · 39%/)
 await page.selectOption('#probe70','live')
 assert(await page.isDisabled('#roll70'))
 for(let i=1;i<=5;i++){
  await page.click('#visits70 button:nth-child('+i+')')
  assert.equal(await page.evaluate(()=>strait.focus),i-1)
  if(process.env.SHOTS&&!canvas)await page.screenshot({path:'/tmp/basin70-'+i+'.png'})
  await page.click('#question .detourLink75')
  await page.selectOption('#labSelect34','living70')
 }
 await page.evaluate(()=>{
  paused=true
  for(let i=0;i<75;i++)Passage.advance(strait)
  render();save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const before=await page.evaluate(()=>JSON.stringify(strait))
 assert(await page.evaluate(()=>strait.basins.every(b=>b.hydro.touch&&b.navigation.trail&&b.ledges.relief&&b.cells.every(c=>c.hydro.touch.signal.length===14))))
 await page.click('#living70 .width70')
 await page.waitForFunction(()=>typeof strait!=='undefined'&&W===960&&!!strait)
 await page.click('#question .detourLink75')
 await page.selectOption('#labSelect34','living70')
 await page.click('#living70 .width70')
 await page.waitForFunction(()=>typeof strait!=='undefined'&&W===1440&&!!strait)
 assert.equal(await page.evaluate(()=>JSON.stringify(strait))===before,true)
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','touch, all five habitats, mobile layout, independent widths & reload passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
