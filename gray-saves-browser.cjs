'use strict'
// Verify that unqualified pond and ocean URLs resume the existing eight-bit save.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
 const page=await b.newPage({viewport:{width:900,height:800}})
 page.setDefaultTimeout(60000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 for(const mode of ['', 'ocean=1&seed=precision-check']){
  const open=async (bits,again=false)=>{
   const url=new URL(process.argv[2]||'http://127.0.0.1:8743/')
   if(mode)for(const [k,v] of new URLSearchParams(mode))url.searchParams.set(k,v)
   if(bits)url.searchParams.set('gray',bits)
   url.hash='eyes'
   await page.goto(url.href)
   await page.waitForFunction(()=>document.querySelector('#lensViewer[open]')&&typeof p!=='undefined'&&p)
   if(!again){
    await page.waitForFunction(()=>live97.active&&Retina.last(selected.plasticMind)?.t>2)
    await page.click('#holdEyes')
   }
   await page.waitForFunction(()=>paused&&!live97.active&&$('status').textContent==='Saved on this device')
   const state=await page.evaluate(()=>({key:PondStorage.key,t:p.t,id:p.cells[0].id,w:p.cells[0].plasticMind.unified.visual.slice(0,20),bytes:Retina.scan(p,p.cells[0],80).left.length}))
   assert(state.key.startsWith('stereo-g'+(bits||8)+'-256-v1'))
   assert.equal(state.bytes,bits===4?32768:65536)
   console.log(state.key,state.t,state.bytes)
   return state
  }
  const eight=await open(8),four=await open(4)
  assert.deepEqual(await open(null,true),eight)
  assert.deepEqual(await open(4,true),four)
 }
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
