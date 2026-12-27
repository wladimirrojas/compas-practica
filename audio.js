let context, output, scheduler, origin, interval, failed
function renderSound([offset,hz,length,level,kind]){
 const rate=24000
 const size=Math.ceil(rate*length)
 const buffer=context.createBuffer(1,size,rate)
 const samples=buffer.getChannelData(0)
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
     if(!cache.has(key)){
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
