'use strict'
importScripts('cortex.js?v=16','metaclock.js?v=18','temporal.js?v=18','time-trial.js?v=17')
for(const seed of ['lagoon','kelp','sand'])for(const light of [true,false]){
 const p=Temporal.create(seed,light)
 for(let i=0;i<4800&&p.cells.length;i++)Temporal.step(p)
 postMessage({seed,light,living:TimeTrial.score(p.cells)})
}
