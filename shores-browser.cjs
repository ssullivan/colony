'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser,canvas){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(60000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const original=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl'?null:original.call(this,kind,...args)}
 })
 await page.goto(url)
 await page.waitForSelector('#visit95')
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 const initial=await page.evaluate(()=>{
  paused=true
  const basins=strait.basins
  return basins.map(b=>[b.shore95.sites.length,b.web.shoal.mode,b.web.shoal.founders,b.web.pods.founders,
    b.signals,b.cells.every(c=>c.deep&&c.temporal.g.type===4),b.web.shoal.fish.every(s=>s.mind.x.length===6)])
 })
 assert.deepEqual(initial,[4,2,4,2,4].map(n=>[n,'learn',6,16,true,true,true]))
 const poses=await page.evaluate(()=>{
  let count=0
  for(const depth of [1,3])for(const [width,height] of [[390,844],[1440,800]]){
   const scale=cameraPose(width,height,0,0,1,null,depth).sx
   for(let j=0;j<=360;j+=5)for(const pitch of [0,.45,1.2,Math.PI/2]){
    const pose=cameraPose(width,height,j*Math.PI/180,pitch,1,null,depth)
    if(pose.sx!==scale||pose.sy!==scale)throw Error('Camera changed magnification')
    const point=pose.unproject(width*.52,height*.48),q=pose.project(point)
    if(Math.hypot(q.x-width*.52,q.y-height*.48)>1e-6)throw Error('Picking drifted')
    for(const v of [pose.right,pose.down]){
     const r=pose.project({x:point.x+24*v[0],y:point.y+24*v[1],z:point.z+(24/depth)*v[2]})
     if(Math.abs(Math.hypot(r.x-q.x,r.y-q.y)-24*scale)>1e-6)throw Error('Distorted axis')
    }
    count++
   }
  }
  return count
 })
 assert.equal(poses,1168)
 const unchanged=await page.evaluate(()=>{
  const state=JSON.stringify(strait)
  const cloud=p.plumes.field,signals=p.field
  const forbidden=new Proxy([],{get(){throw Error('Aquarium read chemical field')}})
  try{
   p.plumes.field=p.field=forbidden
   for(const overlay of ['bloom','all','off']){const copy={...p,overlay};const saved=p;p=copy;try{deck.draw()}finally{p=saved}}
  }finally{p.plumes.field=cloud;p.field=signals}
  return state===JSON.stringify(strait)
 })
 assert(unchanged)
 if(process.env.PREVIEW95&&!canvas)await page.screenshot({path:'/tmp/shore95-initial.png'})
 await page.click('#visit95')
 await page.click('#next95')
 assert.match(await page.innerText('#bankLabel95'),/2 \/ 4/)
 if(process.env.PREVIEW95&&!canvas)await page.screenshot({path:'/tmp/shore95-bed.png'})
 for(const width of [320,390,1120]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>{
   const r=$('bank95').getBoundingClientRect()
   return r.x>=0&&r.right<=innerWidth&&r.bottom<=$('viewTools').getBoundingClientRect().top
  }))
 }
 await page.click('#leave95')
 await page.click('.lifeLink')
 assert.match(await page.innerText('#cover95'),/16 planted beds/)
 await page.click('#new95')
 assert.equal(await page.inputValue('#webRule54'),'learn')
 assert(await page.isChecked('#shores95'))
 await page.selectOption('#webRule54','draw')
 await page.uncheck('#shores95')
 await page.check('#hold')
 await page.evaluate(()=>$('newpond').requestSubmit())
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 await page.reload()
 await page.waitForFunction(()=>typeof p!=='undefined'&&!!p?.nursery)
 assert(await page.evaluate(()=>!p.web&&!p.shore95&&$('visit95').hidden))
 await page.click('.lifeLink')
 await page.click('#new95')
 await page.evaluate(()=>$('newpond').requestSubmit())
 assert(await page.evaluate(()=>strait.basins.every(b=>b.shore95&&b.web?.pods&&b.web.shoal?.mode==='learn')))
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','nursery visit, invisible chemicals, mobile layout and save isolation passed')
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{for(const canvas of [false,true])await check(b,canvas)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
