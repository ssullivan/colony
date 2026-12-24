'use strict'
// A private, two-timescale forecaster for binary effects of discrete actions.
// Scores are computed before the new observation changes either predictor.
const AdaptiveEffects=(()=>{
 function create(actions){
  return Array.from({length:actions},()=>({recent:0,hits:0,score:0}))
 }
 function forecast(arm,lifetime){
  const fast=(1+arm.hits)/(2+arm.recent)
  const weight=1/(1+Math.exp(1.5-4*arm.score))
  return {fast,weight,estimate:lifetime+weight*(fast-lifetime)}
 }
 function learn(arm,lifetime,success){
  const {fast}=forecast(arm,lifetime)
  arm.score=.9*arm.score+(lifetime-success)**2-(fast-success)**2
  arm.recent=.8*arm.recent+1
  arm.hits=.8*arm.hits+Number(success)
 }
 return {create,forecast,learn}
})()
if(typeof module!=='undefined')module.exports=AdaptiveEffects
