let events, bars
// Tempo, compás, teclado, fraseo, bajo, línea, kit y niveles de mezcla.
const styles={
 'Swing':[112,4,'Piano','Sincopado','Contrabajo','Caminante','Baquetas',80,78,57,70,45,55,85],
 'Swing rápido':[184,4,'Rhodes','Sincopado','Contrabajo','Caminante','Baquetas',68,80,60,60,60,68,90],
 'Swing lento':[76,4,'Piano','Sincopado','Contrabajo','Raíz y quinta','Escobillas',76,78,50,58,60,65,50],
 'Bossa nova':[128,4,'Rhodes','Sincopado','Eléctrico','Raíz y quinta','Escobillas',76,78,65,80,64,85,22],
 'Balada':[64,4,'Piano','Sostenido','Contrabajo','Raíz','Escobillas',78,72,45,55,65,34,28],
 'Vals de jazz':[126,3,'Piano','Por pulsos','Contrabajo','Raíz y quinta','Baquetas',74,82,58,80,50,35,80],
 'Recto':[100,4,'Órgano','Por pulsos','Eléctrico','Raíz','Baquetas',63,80,65,88,75,80,15]
}
const controls=['keyboard','phrasing','instrument','line','kit','keys','bass','drums','kick','snare','hat','ride']
for(const name of Object.keys(styles))get('feel').add(new Option(name,name))
function applyStyle(name){
 const [speed,meter,...settings]=styles[name]
 try{validateChart(song.chart,meter)}catch(error){
 get('feel').value=localStorage.getItem('feel')||'Swing'
 alert(error.message)
 return
 }
 get('tempo').value=speed
 get('meter').value=meter
 controls.forEach((id,i)=>get(id).value=settings[i])
 changeTempo()
}
for(const id of ['engine','tuning','register','feel',...controls]){
 const control=get(id)
 const stored=localStorage.getItem(id==='engine'?'engine13':id)
 if(stored!==null)control.value=stored
 if(control.selectedIndex===-1)control.selectedIndex=0
 control.onchange=()=>{
 const playing=!!timer
 if(id==='tuning')control.value=Math.max(400,Math.min(480,+control.value||440))
 if(id==='feel'){stopBeat();applyStyle(control.value)}
 for(const key of [id,...controls])localStorage.setItem(key==='engine'?'engine13':key,get(key).value)
 if(playing)startBand()
 }
}
for(const id of ['keys','bass','drums']){
 const button=get('mute-'+id)
 button.onclick=()=>{
 const muted=button.getAttribute('aria-pressed')==='true'
 button.setAttribute('aria-pressed',String(!muted))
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
 if(!/^(?:(?:maj|M|Δ|m|-|mMaj|mM)?(?:6|7|9|11|13)?|dim7?|o7?|ø7?|aug|\+|sus[24]?|7sus[24]?|add9|madd9|m7b5|7(?:b5|#5|b9|#9))$/.test(type)){
 throw Error('Acorde no compatible: '+symbol)
 }
 const minor=/^(m(?!aj)|-|dim|ø|o)/.test(type)
 const dim=/^(dim|ø|o)/.test(type)
 const third=type.includes('sus2')?2:type.includes('sus')?5:minor?3:4
 const fifth=dim||type.includes('b5')?6:/aug|\+|#5/.test(type)?8:7
 const tones=[0,third,fifth]
 if(/7|9|11|13|ø|Δ/.test(type)&&!type.includes('add')){
 tones.push(/maj|M|Δ/.test(type)?11:/^(dim|o)7/.test(type)?9:10)
 }else if(type.includes('6'))tones.push(9)
 if(/9|11|13/.test(type))tones.push(type.includes('b9')?13:type.includes('#9')?15:14)
 if(type.includes('11'))tones.push(17)
 if(type.includes('13'))tones.push(21)
 return {low:36+(noteNumber(low||root)+12)%12,keys:tones.map(n=>53+(noteNumber(root)+n+19)%12)}
}
function validateChart(chart,meter){
 const measures=chart.split(/[|\n]/).map(x=>x.trim()).filter(Boolean)
 if(!measures.length)throw Error('Añade un acorde')
 if(measures.length>256)throw Error('Máximo 256 compases por tema.')
 return measures.map((measure,i)=>{
 const parts=measure.split(/\s+/)
 try{
 if(parts.length>meter)throw Error('Usa como máximo un acorde por pulso.')
 return parts.map(parseChord)
 }catch(error){throw Error('Compás '+(i+1)+' · '+error.message)}
 })
}
// Cada modo contiene frecuencia en Hz, amplitud relativa y atenuación en s⁻¹.
function acousticModel(kind,hz,strong){
 const bank=profiles[kind]
 if(!bank)return null
 if(kind!=='Piano'&&kind!=='Contrabajo')return bank[0]
 const reference=hz*440/+get('tuning').value
 const cost=entry=>Math.abs(12*Math.log2(reference/entry[0]))+(entry[1]===+strong?0:3)
 const closest=bank.reduce((best,item)=>cost(item)<cost(best)?item:best)
 return closest[2].map(([ratio,amp,loss],i)=>[i===0?hz:hz*ratio,amp,loss])
}
const takes=new Map()
function recordedVoice(kind,hz,strong,length){
 const pitched=kind==='Piano'||kind==='Contrabajo'
 if(!pitched&&!['hat','snare','ride','kick'].includes(kind))return null
 const target=hz*440/+get('tuning').value
 const candidates=[]
 recordings.forEach(([name,root,velocity],id)=>{
 if(name!==kind)return
 const distance=pitched?Math.abs(12*Math.log2(target/root)):0
 // Prioriza la nota cercana y reserva el ataque fuerte para acentos.
 const layer=kind==='Piano'?(strong?3:2):(strong?3:1)
 const score=distance+(pitched&&velocity!==layer?(kind==='Piano'?1.45:2.4):0)
 candidates.push({id,root,score})
 })
 candidates.sort((a,b)=>a.score-b.score)
 const take=takes.get(kind)||0
 takes.set(kind,take+1)
 const item=candidates[pitched?0:take%candidates.length]
 const speed=pitched?hz/item.root:1+((take*7)%11-5)*.0017
 const duration=pitched?length+(kind==='Piano'?.32:.049):{ride:1.55,kick:.35,snare:.34,hat:.13}[kind]
 const scale={Piano:1.44,Contrabajo:1.16,ride:.67,kick:1.35,snare:.76,hat:.94}[kind]
 return [item.id,speed,duration,scale]
}
function voice(time,hz,length,volume,kind,strong=false){
 if(volume<=0)return
 const engine=get('engine').value
 const sample=engine==='C'?recordedVoice(kind,hz,strong,length):null
 const modes=engine!=='A'&&!sample?acousticModel(kind,hz,strong):null
 if(sample){
 length=sample[2]
 volume*=1.22*sample[3]
 }
 events.push([time,hz,length,volume*(modes?1.085:1),kind,modes,sample])
}
function connectKeys(keys){
 const ordered=[...keys].sort((a,b)=>a-b)
 let best=ordered,minimum=Infinity
 for(let i=0;i<ordered.length;i++){
 const candidate=ordered.slice(i).concat(ordered.slice(0,i).map(x=>x+12))
 for(const delta of [-12,0]){
 const notes=candidate.map(x=>x+delta)
 if(notes[0]<48||notes.at(-1)>77)continue
 const distance=notes.reduce((sum,n,j)=>sum+Math.abs(n-previousKeys[Math.min(j,previousKeys.length-1)]),0)
 if(distance<minimum){minimum=distance;best=notes}
 }
 }
 previousKeys=best
 return best
}
let previousKeys
function accompaniment(index,time,period){
 const meter=song.meter
 const barIndex=Math.floor(index/meter)
 const bar=bars[barIndex]
 const step=index%meter
 const part=Math.floor(step*bar.length/meter)
 const chord=bar[part]
 const onset=step===Math.ceil(part*meter/bar.length)
 const remaining=Math.ceil((part+1)*meter/bar.length)-step
 const style=get('feel').value
 const swing=style.startsWith('Swing')||style==='Vals de jazz'
 const bossa=style==='Bossa nova'
 const off=period*(swing?2/3:.5)
 const level=id=>get('mute-'+id)?.getAttribute('aria-pressed')==='true'?0:+get(id).value/100
 const drum=(id,hz,duration,volume,delay=0)=>{
 const kind=id==='snare'&&get('kit').value==='Escobillas'?'brush':id
 voice(delay,hz,duration,volume*level('drums')*level(id),kind)
 }
 if(step===0||step===2)drum('kick',65,.22,.28)
 if(bossa&&step%2===1)drum('kick',65,.13,.18,off)
 if(step%2===1||meter===3&&step===2)drum('snare',185,.18,.14)
 drum('ride',710,.38,step===0?.085:.055)
 if(swing&&step%2===1)drum('ride',710,.16,.047,off)
 if(!swing||step%2===1)drum('hat',5800,.075,.095)
 if(!swing&&style!=='Balada')drum('hat',5800,.055,.06,off)
 const pattern=get('phrasing').value
 function keys(delay,duration,accent){
 const studio=get('engine').value==='C'&&get('keyboard').value==='Piano'
 const natural=get('engine').value!=='A'
 const notes=natural?connectKeys(chord.keys):chord.keys
 let finger=0
 for(const key of notes){
 // Conserva el mismo timbre durante el compás y marca el uno solo con la ganancia.
 const downbeat=step===0&&delay===0
 const attack=!studio&&accent>.9&&downbeat&&barIndex%3!==1
 const intensity=studio&&accent===1?(downbeat?.89:.84):accent
 const held=studio?Math.min(period*remaining-delay,Math.max(duration,Math.min(.54,period*1.16))):duration
 const stagger=natural?finger++*.004:0
 voice(delay+stagger,frequency(key + +get('register').value),held,.067*level('keys')*intensity,get('keyboard').value,attack)
 }
 }
 if(onset||pattern==='Por pulsos')keys(0,period*(pattern==='Sostenido'?remaining:.88),1)
 if(pattern==='Sincopado'&&(get('engine').value==='A'||barIndex%3!==1)&&!onset&&(bossa?step%2===0:step%2===1))keys(off,period*.44,.76)
 const line=get('line').value
 let midi=chord.low
 if(line==='Caminante'&&!onset){
 if(remaining===1){
 const next=bar[part+1]||bars[(barIndex+1)%bars.length][0]
 midi=get('engine').value==='A'?next.low-1:next.low+(chord.low>next.low?1:-1)
 }else midi=chord.keys[step%chord.keys.length]-24
 }else if(line==='Raíz y quinta'&&!onset&&step===2)midi+=7
 if(line==='Caminante'||onset||step===2){
 const length=line==='Caminante'?1:Math.min(2,remaining)
 voice(0,frequency(midi),period*length*.94,.24*level('bass'),get('instrument').value,onset&&barIndex%2===0)
 }
}
function startBand(){
 stopBeat()
 try{
 const selection=Array.from(get('grid').children).slice(+get('fromBar').value-1,+get('toBar').value)
 bars=validateChart(selection.map(cell=>cell.lastChild.textContent).join('|'),song.meter)
 }catch(error){alert(error.message);return}
 const period=60/song.speed
 previousKeys=[53,57,60,64,67,70]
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
 const cell=cells[+get('fromBar').value-1+Math.floor(index/song.meter)%bars.length]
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
