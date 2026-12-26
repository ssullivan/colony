const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
 const page=await browser.newPage({viewport:{width:1320,height:1010}})
 const errors=[]
 page.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
 page.setDefaultTimeout(60000)
 const root=process.argv[2]||'file://'+process.cwd()+'/'
 await page.goto(root+'color-shapes.html')
 await page.waitForFunction(()=>document.querySelector('#lensViewer[open] .eyeTick')?.textContent.includes('Stroke'))
 await page.click('#holdEyes')
 await page.waitForFunction(()=>paused&&!live97.active)
 assert(await page.evaluate(()=>{
  const visible=strait.basins.flatMap(b=>b.food.filter(f=>f.look!=null).map(f=>f.look))
  return FoodLooks.enabled&&PondStorage.key.includes('shapes')&&visible.every(x=>FoodLooks.food.includes(x))&&new Set(visible).size===10
 }))
 assert(await page.evaluate(()=>paused&&PondStorage.key.startsWith('cones-256-v1')))
 await page.screenshot({path:'/tmp/cones-view.png'})
 const [file]=await Promise.all([page.waitForEvent('download'),page.click('#saveEyes')])
 const sample=JSON.parse(fs.readFileSync(await file.path(),'utf8'))
 assert.equal(sample.format,'cones-256-v1')
 for(const [i,eye] of ['left','right'].entries()){
  const buf=Buffer.from(sample[eye],'base64')
  assert.equal(buf.length,sample.cones[i].length*8192)
  for(let j=0;j<sample.cones[i].length;j++){
   await page.locator('#lensViewer select').nth(i).selectOption(String(j))
   const bits=await page.locator('#lensViewer canvas').nth(i).evaluate(c=>{
    const p=c.getContext('2d').getImageData(0,0,256,256).data,arr=new Uint8Array(8192)
    for(let n=0;n<65536;n++){
     const k=n*4
     if(p[k]!==p[k+1]||p[k+1]!==p[k+2]||![0,255].includes(p[k]))throw Error('raw value')
     if(p[k])arr[n>>3]|=128>>(n&7)
    }
    return btoa(String.fromCharCode(...arr))
   })
   assert.equal(Buffer.from(bits,'base64').compare(buf.subarray(j*8192,(j+1)*8192)),0)
  }
 }
 await page.click('#switchEyes')
 await page.setViewportSize({width:360,height:800})
 await page.screenshot({path:'/tmp/cones-phone.png'})
 assert(await page.locator('#lensViewer').evaluate(el=>el.scrollWidth<=el.clientWidth))
 await page.keyboard.press('Escape')
 await page.goto(root+'index.html?cones=1&shapes=1&ocean=1&seed=unified-open-01#eyes')
 await page.waitForFunction(()=>document.querySelector('#lensViewer[open] select'))
 assert(await page.evaluate(()=>FoodLooks.enabled&&strait.basins.every(p=>p.looks)&&!!(Retina.last(selected.plasticMind)?.cones||selected.plasticMind.genes?.cones)))
 await page.goto(root+'index.html#eyes')
 await page.locator('#lensViewer[open]').waitFor()
 assert(await page.evaluate(()=>PondStorage.key.startsWith('stereo-g4-256-v1')&&!FoodLooks.enabled&&!(Retina.last(selected.plasticMind)?.cones||selected.plasticMind.genes?.cones)))
 assert.deepEqual(errors,[])
 console.log('Verified saved bands vs individual canvases, mobile layout and isolated mono.')
 }finally{await browser.close()}
})().catch(e=>{console.error(String(e).slice(0,350));process.exitCode=1})
