'use strict'
// Optional GPU regression check. The readbacks below are only in the test.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  await page.goto(url+'#lifespan')
  await page.waitForSelector('#family94')
  const result=await page.evaluate(()=>{
   paused=true;$('languageLab').close()
   const canvas=$('ocean'),gl=canvas.getContext('webgl')
   const state=JSON.stringify(strait)
   let bindings=0
   const bind=gl.framebufferTexture2D.bind(gl)
   gl.framebufferTexture2D=(...args)=>{bindings++;return bind(...args)}
   const camera=name=>document.querySelector('[data-view="'+name+'"]').click()
   const sample=()=>{
    deck.draw()
    const data=new Uint8Array(canvas.width*canvas.height*4)
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data)
    if(gl.getError())throw Error('WebGL error')
    return data
   }
   function difference(a,b){
    let n=0
    for(let i=0;i<a.length;i+=4)if(Math.abs(a[i+1]-b[i+1])>2)n++
    return n
   }
   const changed={}
   for(const view of ['orbit','side']){
    camera(view)
    const reference=sample()
    if(difference(reference,sample()))throw Error('Paused picture changed')
    for(const key of ['shadow98','shafts98','caustics98','ao98']){
     $(key).click()
     changed[key]=(changed[key]||0)+difference(reference,sample())
     $(key).click()
    }
   }
   camera('drift')
   const drift=sample()
   if(!deck.drifting()||!drift.some((v,i)=>i%4===1&&v>30))throw Error('Missing Drift')
   const cached=bindings
   for(const w of [320,900])for(const yaw of [0,Math.PI*.5,Math.PI]){
    const x=W-1,y=2,h=670
    const a=driftPose(w,h,yaw,.51,1,{x,y,z:-9})
    const point=a.unproject(w*.58,h*.43)
    const back=a.project(point)
    if(Math.hypot(back.x-w*.58,back.y-h*.43)>.001)throw Error('Perspective picking drifted')
    const b=driftPose(w,h,yaw,.51,1,{x:x-W,y:y+H,z:-9})
    const other=b.project(point)
    if(Math.hypot(back.x-other.x,back.y-other.y)>.001)throw Error('Discontinuous image across boundary')
   }
   camera('top')
   for(let i=1;i<=5;i++){
    // The menu also saves pause and speed. Test only the renderer here.
    focusBasin(i%5)
    sample()
   }
   const rebuilt=bindings-cached
   $('reefDetail').value='full';$('reefDetail').dispatchEvent(new Event('change'))
   sample()
   return {changed,cached,rebuilt,unchanged:state===JSON.stringify(strait)}
  })
  console.log(result)
  assert(result.unchanged&&result.cached===0&&result.rebuilt===15)
  for(const count of Object.values(result.changed))assert(count>100)
  for(const width of [320,360,390,768,1024,1440]){
   await page.setViewportSize({width,height:812})
   assert(await page.evaluate(()=>{
    const r=$('viewTools').getBoundingClientRect(),left=$('runTools').getBoundingClientRect(),right=$('cameras').getBoundingClientRect()
    return left.left>=0&&right.right<=innerWidth&&r.height<65
   }), 'Clipped camera control at '+width)
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
