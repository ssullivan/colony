const {chromium}=require('playwright')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true})
 page.on('pageerror',e=>console.log(e.message))
 await page.goto(require('node:url').pathToFileURL((process.argv[2]||__dirname)+'/index.html').href+'#lifespan')
 await page.waitForSelector('#family94')
 const stats=await page.evaluate(async()=>{
 paused=true;$('languageLab').close()
 const el=$('ocean'),gl=el.getContext('webgl'),feed=gl.bufferData.bind(gl)
 let bytes=0
 gl.bufferData=(t,d,u)=>{bytes+=d.byteLength;feed(t,d,u)}
 const ms=()=>performance.now(),ticks=[],renders=[],uploads=[],frames=[]
 const raf=()=>new Promise(r=>requestAnimationFrame(r))
 const report=a=>{a.sort((a,b)=>a-b);return [a[Math.floor(a.length*.5)],a[Math.floor(a.length*.95)]]}
 for(let i=0;i<60;i++){const t=ms();Passage.advance(strait);if(i>9)ticks.push(ms()-t)}
 for(let i=0;i<32;i++){
  const t=await raf();bytes=0;const s=ms();render();const e=ms()
  const end=await raf()
  if(i>1){renders.push(e-s);uploads.push(bytes);frames.push(end-t)}
 }
 return {ticks:report(ticks),submit:report(renders),raf:report(frames),bytes:report(uploads)}
 })
 console.log(stats)
 }finally{await browser.close()}
})()
