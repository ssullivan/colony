'use strict'
// Reuse the loaded, versioned simulation scripts in their original order.
function liveScripts(){
 const src=Array.from(document.scripts,s=>s.src).filter(Boolean)
 const file=url=>new URL(url).pathname.split('/').pop()
 const first=src.findIndex(s=>file(s)==='tank-width.js'),last=src.findIndex(s=>file(s)==='passage.js')
 if(first<0||last<first)throw Error('Missing simulation scripts')
 return src.filter((url,i)=>i>=first&&i<=last&&!/-(ui|trial)\.js$/.test(file(url))||
  ['longevity.js','swim-frames.js'].includes(file(url)))
}
