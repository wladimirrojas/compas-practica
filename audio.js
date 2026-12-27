const decoded=new Map()
function recordedSound(samples,rate,recording,level,kind){
 const [id,speed]=recording
 if(!decoded.has(id)){
  const raw=atob(recordings[id][3])
  const data=new Float32Array(raw.length/2)
  for(let i=0;i<data.length;i++){
   const code=raw.charCodeAt(i*2)+256*raw.charCodeAt(i*2+1)
   data[i]=(code>=32768?code-65536:code)/32768
  }
  decoded.set(id,data)
 }
 const data=decoded.get(id)
 const step=speed*24000/rate
 const end=Math.min(samples.length,Math.floor((data.length-1)/step))
 const fade=Math.min(end*.32,rate*(kind==='Piano'?.135:kind==='ride'?.32:.055))
 for(let i=0;i<end;i++){
  const pos=i*step, j=Math.floor(pos)
  const value=data[j]+(data[j+1]-data[j])*(pos-j)
  samples[i]=level*value*Math.min(1,(end-i)/fade)*Math.min(1,i/(rate*.0008))
 }
}
function modalSound(samples,rate,modes,kind,level){
 const size=samples.length
 const drums=['snare','hat','ride','kick'].includes(kind)
 const attack=kind==='Contrabajo'?.005:drums?.0007:.0025
 const release=Math.min(.085,size/rate*.22)
 for(const [hz,weight,loss] of modes){
  if(hz>=rate*.47||weight<.003)continue
  const omega=2*Math.PI*hz/rate
  const pole=Math.exp(-loss/rate)
  const c=2*Math.cos(omega)*pole, r=pole*pole
  let a=0,b=-Math.sin(omega)/pole
  for(let i=0;i<size;i++){
   samples[i]+=weight*a
   const next=c*a-r*b
   b=a
   a=next
  }
 }
 let last=0
 const noiseGain={ride:.57,hat:.9,snare:.8,kick:.09,Piano:.085,Contrabajo:.15}[kind]
 const balance={Piano:.78,Contrabajo:.64,ride:.53,hat:.76,kick:1.12,snare:.66}[kind]
 for(let i=0;i<size;i++){
  const t=i/rate
  const noise=Math.random()*2-1
  const residual=(kind==='kick'?noise:noise-last)*noiseGain*Math.exp(-(drums?16:105)*t)
  last=noise
  samples[i]=level*balance*(samples[i]+residual)*Math.min(1,t/attack)*Math.min(1,(size-i)/(rate*release))
 }
}
let context, output, scheduler, origin, interval, failed
function renderSound([offset,hz,length,level,kind,modes,recording]){
 const rate=24000
 const size=Math.ceil(rate*length)
 const buffer=context.createBuffer(1,size,rate)
 const samples=buffer.getChannelData(0)
 if(recording){recordedSound(samples,rate,recording,level,kind);return buffer}
 if(modes){modalSound(samples,rate,modes,kind,level);return buffer}
 let previous=0
 const sin=x=>Math.sin(2*Math.PI*x)
 for(let i=0;i<size;i++){
  const t=i/rate, p=hz*t
  const noise=Math.random()*2-1, high=noise-previous
  previous=noise
  let value, attack=.004, decay=3
  switch(kind){
   case 'kick':value=sin(p+2.4*(1-Math.exp(-55*t)));attack=.001;decay=5;break
   case 'snare':value=.65*noise+.35*sin(p);attack=.001;decay=5;break
   case 'brush':value=.62*high;attack=.028;break
   case 'hat':value=.55*high;attack=.001;decay=6;break
   case 'ride':value=.27*high+.24*sin(4.13*p)+.2*sin(6.71*p)+.19*sin(8.49*p);attack=.001;break
   case 'Órgano':value=.72*sin(p)+.31*sin(2*p)+.16*sin(3*p);attack=.016;decay=.35;break
   case 'Rhodes':value=sin(p)+.36*sin(3.01*p)*Math.exp(-8*t);decay=2;break
   case 'Eléctrico':value=.78*sin(p)+.38*sin(2*p)+.13*sin(4*p);decay=1.9;break
   case 'Contrabajo':value=sin(p)+.45*sin(2*p)+.26*sin(3*p)*Math.exp(-9*t);attack=.009;break
   default:value=sin(p)+.4*sin(2.001*p)+.23*sin(3.004*p)*Math.exp(-6*t)
  }
  samples[i]=level*value*Math.min(1,t/attack)*Math.exp(-decay*i/size)*Math.min(1,(size-i)/240)
 }
 return buffer
}
const Pulse={
 halt(){
  clearInterval(scheduler)
  if(output)output.disconnect()
  output=null
 },
 pulseIndex(){
  if(failed)return -2
  return output?Math.floor((context.currentTime-origin)/interval):-1
 },
 begin(data,bpm){
  this.halt()
  failed=false
  context??=new AudioContext()
  context.resume().catch(()=>failed=true)
  const score=JSON.parse(data)
  output=context.createDynamicsCompressor()
  output.threshold.value=-10
  output.ratio.value=8
  output.connect(context.destination)
  interval=60/bpm
  origin=context.currentTime+.12
  let next=0
  const cache=new Map()
  function queue(){
   next=Math.max(next,Math.floor((context.currentTime-origin)/interval))
   while(origin+next*interval<context.currentTime+.36){
    const at=origin+next*interval
    for(const event of score[next%score.length]){
     const key=event.join(':')
     if(!cache.has(key)||event[5]&&["snare","ride","hat"].includes(event[4])){
      if(cache.size>=120)cache.delete(cache.keys().next().value)
      cache.set(key,renderSound(event))
     }
     const source=context.createBufferSource()
     source.buffer=cache.get(key)
     source.connect(output)
     source.start(at+event[0])
    }
    next++
   }
  }
  queue()
  scheduler=setInterval(queue,40)
 }
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopBeat()})
