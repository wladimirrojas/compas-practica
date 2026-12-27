let context, output, scheduler, origin, interval
const Pulse={
 halt(){
  clearInterval(scheduler)
  if(output)output.disconnect()
  output=null
 },
 pulseIndex(){
  return output?Math.floor((context.currentTime-origin)/interval):-1
 },
 begin(data,bpm){
  this.halt()
  context??=new AudioContext()
  context.resume().catch(()=>alert('Activa el audio del navegador'))
  const score=JSON.parse(data)
  output=context.createGain()
  output.gain.value=.85
  output.connect(context.destination)
  interval=60/bpm
  origin=context.currentTime+.08
  let next=0
  function queue(){
   next=Math.max(next,Math.floor((context.currentTime-origin)/interval))
   while(origin+next*interval<context.currentTime+.25){
    const at=origin+next*interval
    for(const [offset,hz,length,level] of score[next%score.length]){
     const source=context.createOscillator()
     const gain=context.createGain()
     const start=at+offset
     const end=start+Math.min(length,interval-offset)
     source.type='triangle'
     source.frequency.value=hz
     gain.gain.setValueAtTime(0,start)
     gain.gain.linearRampToValueAtTime(level,start+.005)
     gain.gain.exponentialRampToValueAtTime(.00001,end)
     source.connect(gain).connect(output)
     source.start(start)
     source.stop(end)
    }
    next++
   }
  }
  queue()
  scheduler=setInterval(queue,40)
 }
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopBeat()})
