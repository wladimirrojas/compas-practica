let events, bars
const settingNames=['tuning','keys','bass','drums','feel']
for(const id of settingNames){
 const control=get(id)
 control.value=localStorage.getItem(id)??control.value
 control.onchange=()=>{
 if(id==='tuning')control.value=Math.max(400,Math.min(480,+control.value||440))
 localStorage.setItem(id,control.value)
 if(timer)startBand()
 }
}
function tune(hz){
 get('tuning').value=hz
 get('tuning').onchange()
}
function frequency(midi){
 return +get('tuning').value*2**((midi-69)/12)
}
function noteNumber(name){
 const n='C D EF G A B'.indexOf(name[0])
 return n+(name[1]==='#'?1:name[1]==='b'?-1:0)
}
function parseChord(symbol){
 const match=/^([A-G][b#]?)([^/]*)(?:\/([A-G][b#]?))?$/.exec(symbol)
 if(!match)throw Error('Revisa el acorde '+symbol)
 const [,root,type,low]=match
 const minor=/^(m(?!aj)|-|dim|ø|o)/.test(type)
 const dim=/^(dim|ø|o)/.test(type)
 const tones=[0, type.includes('sus')?5:minor?3:4, dim||type.includes('b5')?6:/aug|\+|#5/.test(type)?8:7]
 if(/7|9|11|13|ø/.test(type))tones.push(/maj|M|Δ/.test(type)?11:/^dim7/.test(type)?9:10)
 else if(type.includes('6'))tones.push(9)
 if(type.includes('9'))tones.push(type.includes('b9')?13:type.includes('#9')?15:14)
 return {low:36+(noteNumber(low||root)+12)%12,keys:tones.map(n=>53+(noteNumber(root)+n+19)%12)}
}
function voice(time,hz,length,volume){
 if(volume)events.push([time,hz,length,volume])
}
function accompaniment(index,time,period){
 const meter=song.meter
 const bar=bars[Math.floor(index/meter)%bars.length]
 const step=index%meter
 const part=Math.floor(step*bar.length/meter)
 const swing=get('feel').value==='Swing'
 const soft=get('feel').value==='Balada'
 const drums=+get('drums').value/100
 voice(time,step===0?86:1650,.085,drums*(step===0?.34:.045),'triangle')
 if(!soft)voice(time+period*(swing?2/3:.5),2800,.045,.027*drums,'square')
 const count=Math.ceil((part+1)*meter/bar.length)-step
 function piano(chord,when,duration){
 for(const key of chord.keys){
 voice(when,frequency(key),duration,.043*get('keys').value/100,'triangle')
 }
 }
 if(step===Math.ceil(part*meter/bar.length)||(!soft&&step%2===0)){
 piano(bar[part],time,period*Math.min(count,soft?3:1.45))
 }
 if(!soft||step===0||step===Math.ceil(part*meter/bar.length)){
 voice(time,frequency(bar[part].low),period*(soft?1.85:.94),.19*get('bass').value/100,'sine')
 }
 if(swing&&count>1&&step===1)piano(bar[part],time+period*2/3,period*.32)
}
function startBand(){
 stopBeat()
 try{
 bars=Array.from(get('grid').children,cell=>cell.lastChild.textContent.trim().split(/\s+/).map(parseChord))
 if(!bars.length||bars.some(bar=>bar.length>song.meter))throw Error('Usa como máximo un acorde por pulso.')
 }catch(error){alert(error.message);return}
 const period=60/song.speed
 const sequence=bars.flatMap((bar,i)=>Array.from({length:song.meter},(_,step)=>{
 events=[]
 accompaniment(i*song.meter+step,0,period)
 return events
 }))
 Pulse.begin(JSON.stringify(sequence),song.speed)
 timer=setInterval(display,50)
 get('play').textContent='■ Detener'
 function display(){
 const index=Pulse.pulseIndex()
 if(index===-2){stopBeat();alert('Error de audio');return}
 if(index>=0&&index!==beat){
 beat=index
 const step=index%song.meter
 get('count').textContent='Pulso '+(step+1)
 const cells=get('grid').children
 const cell=cells[Math.floor(index/song.meter)%cells.length]
 if(!cell.classList.contains('now')){
 document.querySelectorAll('.now').forEach(el=>el.classList.remove('now'))
 cell.classList.add('now')
 }
 }

 }
 beat=-1
 display()
}
function toggle(){
 if(timer)return stopBeat()
 changeTempo()
 startBand()
}
