'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const root=process.argv[2]||'http://127.0.0.1:8743/'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  page.setDefaultTimeout(90000)
  await page.goto(root)
  await page.waitForFunction(()=>typeof live97!=='undefined'&&live97?.active&&live97.view()?.t>1)
  await page.click('#see122')
  await page.waitForFunction(()=>$('lensViewer').open&&Retina.last(selected.plasticMind)?.detail.some(x=>x.length>0))
  await page.click('#holdEyes')
  await page.waitForFunction(()=>paused&&!$('holdEyes').disabled)
  for(const mode of ['pixels','mean','0','1','2','3']){
   await page.selectOption('#eyeLayer',mode)
   assert(await page.evaluate(mode=>{
    const f=Retina.last(selected.plasticMind),size=mode==='pixels'?256:32
    const box=$('lensViewer')
    if(box.scrollWidth>box.clientWidth+1)return false
    const canvases=Array.from(box.querySelectorAll('canvas'))
    return canvases.length===2&&canvases.every((canvas,i)=>{
     if(canvas.width!==size||canvas.height!==size)return false
     const rgb=canvas.getContext('2d').getImageData(0,0,size,size).data
     const bytes=i?f.right:f.left,sums=Retina.graySums(bytes)
     let n=0
     for(let j=0;j<size*size;j++){
      const fine=Spectral.grayBits===8
      const val=mode==='pixels'?fine?bytes[j]:17*(bytes[j>>1]>>((1-j%2)*4)&15):
       mode==='mean'?Math.round(sums[j]*(fine?1:17)/64):null
      if(val!==null){
       for(let k=0;k<3;k++)if(rgb[4*j+k]!==val)return false
      }else{
       const v=sums[j]?f.detail[i][4*n++ + Number(mode)]:0
       const tint=v>=0?[85,239,222]:[255,170,79]
       for(let k=0;k<3;k++)if(Math.abs(rgb[4*j+k]-tint[k]*Math.tanh(90*Math.abs(v)))>.501)return false
      }
     }
     return true
    })
   },mode),mode)
   if(mode==='pixels'||mode==='0')await page.screenshot({path:'/tmp/gray-'+mode+'.png'})
  }
  const [file]=await Promise.all([page.waitForEvent('download'),page.click('#saveEyes')])
  const raw=require('node:fs').readFileSync(await file.path())
  const fine=new URL(root).searchParams.get('gray')!=='4'
  assert.equal(raw.length,fine?131072:65536)
  assert(file.suggestedFilename().startsWith(fine?'stereo-g8-256-v1-':'stereo-g4-256-v1-'))
  assert.equal(raw.toString('base64'),await page.evaluate(()=>{
   const f=Retina.last(selected.plasticMind)
   return btoa(String.fromCharCode(...f.left)+String.fromCharCode(...f.right))
  }))
  await page.click('#switchEyes')
  assert.deepEqual(errors,[])
  console.log('Both eyes match the committed pixels and all five patch views. Raw download verified.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
