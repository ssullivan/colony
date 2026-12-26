'use strict'
// Run with Playwright installed, optionally passing a locally served site URL.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {existsSync}=require('node:fs')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const atlas=require('./brain-data')
const url=new URL('brain.html',process.argv[2]||pathToFileURL(__dirname+'/')).href
const parents=new Map()
function visit(id,parent){
 assert(atlas[id]&&!parents.has(id),id)
 parents.set(id,parent)
 for(const child of atlas[id].children||[])visit(child,id)
 for(const {href} of atlas[id].sources||[])assert(existsSync(join(__dirname,href)),href)
}
visit('root')
assert.equal(parents.size,Object.keys(atlas).length)

async function check(browser,width){
 const page=await browser.newPage({viewport:{width,height:900},hasTouch:width<600})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(6000)
 const ready=id=>page.waitForFunction(title=>document.querySelector('h1')?.textContent===title,
  id==='anatomy'?'Body map':atlas[id].title)
 const fit=async id=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id+' overflows at '+width)
 await page.goto(url+'#senses')
 await ready('senses')
 await page.click('.card[href="#vision"]')
 await ready('vision')
 await page.click('.card[href="#retina"]')
 await ready('retina')
 await page.click('.up')
 await ready('vision')
 assert.equal(await page.evaluate(()=>document.activeElement.hash),'#retina')
 await page.click('.explore')
 await ready('anatomy')
 assert.equal(await page.locator('.region.related').getAttribute('href'),'#vision')
 await fit('anatomy')
 const regions=await page.locator('.region').evaluateAll(items=>items.map(a=>a.hash.slice(1)))
 assert.equal(new Set(regions).size,8)
 for(const id of regions){
  assert(atlas[id])
  const pin=page.locator('.pin[href="#'+id+'"]')
  if(width<600)await pin.tap()
  else await pin.click()
  await ready(id)
  await page.goBack()
  await ready('anatomy')
 }
 await page.locator('.region[href="#body"]').press('Enter')
 await ready('body')
 await page.goBack()
 await ready('anatomy')
 await page.goForward()
 await ready('body')
 await page.click('.crumbs a[href="#root"]')
 await ready('root')
 for(const [id,node] of Object.entries(atlas)){
  await page.evaluate(key=>location.hash=key,id)
  await ready(id)
  await fit(id)
  const layout=await page.evaluate(()=>({
   cards:[...document.querySelectorAll('.card')].map(a=>a.hash.slice(1)),
   files:[...document.querySelectorAll('.sources a')].map(a=>a.getAttribute('href')),
   up:document.querySelector('.up')?.hash.slice(1)
  }))
  assert.deepEqual(layout.cards,node.children||[],id)
  assert.deepEqual(layout.files,(node.sources||[]).map(s=>s.href),id)
  assert.equal(layout.up,parents.get(id))
  for(const area of node.body||[])assert(regions.includes(area),area)
 }
 await page.goto(url+'#%xx')
 await ready('root')
 assert.deepEqual(errors,[])
 console.log(width+'px · '+parents.size+' sections and '+regions.length+' body links passed')
 await page.close()
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{for(const width of [1280,320])await check(browser,width)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
