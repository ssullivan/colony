// Stereo evidence in metres. No scene geometry, absolute reef pose or depth buffer.
const F:f64=139.687489, cell:f64=.125, N=128*128*32
const eyes=new Uint8Array(131072), costs=new Int32Array(39)
const xyz=new Float32Array(1024*3), samples=new Float32Array(48*121)
const confidence=new Float32Array(24)
const field=new Float32Array(N), stamps=new Int32Array(N)
const X=new Int32Array(N),Y=new Int32Array(N),Z=new Int32Array(N)
const active=new Int32Array(N), display=new Float32Array(2*128*128)
const danger=new Float32Array(9)
let count:i32=0, matches:i32=0, tick:i32=0
export function input():usize{return eyes.dataStart}
export function patches():usize{return samples.dataStart}
export function weights():usize{return confidence.dataStart}
export function points():usize{return display.dataStart}
export function risks():usize{return danger.dataStart}
export function clear():void{field.fill(0);count=0;tick=0;matches=0;danger.fill(0)}
export function scan():i32{
  matches=0
  samples.fill(0)
  for(let y=12;y<245;y+=9){
    for(let x=15;x<247;x+=8){
      const p=256*y+x, hi=min(38,x-5)
      let k=0, best=100000
      for(let d=0;d<=hi;d++){
        let sum=0
        for(let v=-2;v<=2;v++){
          const q=p+v*256
          for(let u=-2;u<=2;u++){
            sum+=abs(i32(eyes[q+u])-i32(eyes[65536+q+u-d]))
          }
        }
        costs[d]=sum
        if(sum<best){best=sum;k=d}
      }
      if(k==0||k==hi||best>350) continue
      let rival=100000
      for(let d=0;d<=hi;d++) if(abs(d-k)>1)rival=min(rival,costs[d])
      if(best*100>=77*rival || rival-best<37)continue
      const l=costs[k-1],r=costs[k+1]
      const disp=f64(k)+.5*f64(l-r)/max(1,l+r-2*best)
      const z=.06*F/disp
      if(z>7.5)continue
      // Reserve the first 24 slots for the closest central patch pairs.
      let at=matches++
      if(at>=24 && z<2.5 && abs(y-128)<45 && abs(x-128)<85){
        const slot=at%24
        if(z<xyz[3*slot+2]){
          for(let j=0;j<3;j++)xyz[3*at+j]=xyz[3*slot+j]
          at=slot
        }
      }
      xyz[3*at]=f32((f64(x)-127.5)*z/F-.03)
      xyz[3*at+1]=f32((127.5-f64(y))*z/F+.02)
      xyz[3*at+2]=f32(z+.12)
      if(at<24){
        let t=at*121
        for(let v=-5;v<=5;v++)for(let u=-5;u<=5;u++){
          samples[t]=eyes[p+v*256+u];samples[2904+t++]=eyes[p+65536+v*256+u-k]
        }
      }
    }
  }
  return matches
}
function vote(x:f64,y:f64,z:f64,solid:bool):void{
  const a=i32(Math.floor(x/cell)),b=i32(Math.floor(y/cell)),c=i32(Math.floor(z/cell))
  const i=((a&127)*128+(c&127))*32+(b&31)
  if(field[i]==0){active[count++]=i}
  else if(X[i]!=a||Y[i]!=b||Z[i]!=c){field[i]=0}
  else if(abs(stamps[i])==tick){
    if(!solid||stamps[i]>0)return
    field[i]+=.45
  }
  X[i]=a;Y[i]=b;Z[i]=c
  stamps[i]=solid?tick:-tick
  let w=field[i]+(solid?1.:-.45)
  field[i]=f32(w==0?-.001:clamp(w,-3.,4.))
}
function clamp(x:f64,l:f64,h:f64):f64{return min(h,max(l,x))}
export function fuse(x:f64,y:f64,z:f64,yaw:f64,pitch:f64):i32{
  tick++
  const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
  for(let i=0;i<matches;i++){
    if(i<24&&confidence[i]<.55)continue
    const a=f64(xyz[3*i]),b=f64(xyz[3*i+1]),d=f64(xyz[3*i+2])
    const f=d*cp-b*sp,dx=a*c+f*s,dy=d*sp+b*cp,dz=f*c-a*s
    const len=Math.sqrt(dx*dx+dy*dy+dz*dz)
    if(abs(dy)>1.88||len>7.5)continue
    vote(x+dx,y+dy,z+dz,true)
    for(let r=.15;r<len-.19;r+=cell) vote(x+dx*r/len,y+dy*r/len,z+dz*r/len,false)
  }
  danger.fill(0)
  let live=0
  display.fill(0)
  for(let j=0;j<count;j++){
    const i=active[j],age=tick-abs(stamps[i])
    const dx=(X[i]+.5)*cell-x,dy=(Y[i]+.5)*cell-y,dz=(Z[i]+.5)*cell-z
    if(age>=300||dx*dx+dy*dy+dz*dz>56.25||abs(dy)>1.94){
      field[i]=0;continue
    }
    active[live++]=i
    if(age>0)field[i]*=.9930925
    // Project all live voxels. A surface wins over open water at another depth.
    const top=(64+X[i]-i32(Math.floor(x/cell)))+128*(64+Z[i]-i32(Math.floor(z/cell)))
    const profile=16384+(64+i32(Math.floor((dx*s+dz*c)/cell)))+128*(64+Y[i]-i32(Math.floor(y/cell)))
    if(display[top]==0 || field[i]>display[top])display[top]=field[i]
    if(display[profile]==0 || field[i]>display[profile])display[profile]=field[i]
    if(field[i]<.42||abs(dy)>.58)continue
    const side=dx*c-dz*s,forward=dz*c+dx*s
    if(forward<.03||forward>2.5||abs(side)>2.5)continue
    for(let k=0;k<9;k++){
      const angle=f64(k-4)*.265
      const depth=forward*Math.cos(angle)+side*Math.sin(angle)
      if(depth<.04||depth>2.55)continue
      const lateral=side*Math.cos(angle)-forward*Math.sin(angle)
      const width=.26+depth*.16
      const gap=(lateral*lateral+(dy-depth*sp)*(dy-depth*sp))/(width*width)
      if(gap>1.)continue
      const risk=(1.-gap)*(1.-depth/2.55)*min(1.,.7+field[i]*.3)
      danger[k]=max(danger[k],f32(risk))
    }
  }
  count=live
  return live
}
