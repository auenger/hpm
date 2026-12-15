// Lightweight original synthesized arrangements; no source-game audio or external media.
let ctx,master,active=[];
export async function unlock(){
  if(!ctx){ctx=new AudioContext();master=ctx.createGain();master.gain.value=.32;master.connect(ctx.destination);}
  await ctx.resume();
}
export function volume(value){if(master)master.gain.value=value;}
export function stop(){for(const o of active){try{o.stop()}catch{}}active=[];}
function tone(freq,at,length,gain,type='sine',end=freq){
  const o=ctx.createOscillator(),g=ctx.createGain();
  o.type=type;o.frequency.setValueAtTime(freq,at);o.frequency.exponentialRampToValueAtTime(Math.max(1,end),at+length);
  g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(gain,at+.012);g.gain.exponentialRampToValueAtTime(.0001,at+length);
  o.connect(g);g.connect(master);o.start(at);o.stop(at+length+.01);active.push(o);
}
const hz=n=>440*2**((n-69)/12);
export function play(track,serverStart,serverNow){
  if(!ctx||ctx.state!=='running')return;
  stop();
  const beat=60/track.bpm,origin=ctx.currentTime+(serverStart-serverNow)/1000;
  const progression=[0,5,9,7],melody=[0,4,7,9,7,4,2,7,4,2,0,4,7,11,9,7];
  for(let i=0;i<track.beats;i++){
    const at=origin+i*beat;if(at<ctx.currentTime+.015)continue;
    const chord=progression[Math.floor(i/(track.meter*2))%4],root=track.root+chord;
    tone(hz(root-24),at,beat*.72,.18,'triangle');
    tone(hz(track.root+melody[(i+(track.id==='comet'?4:0))%melody.length]+12),at+.02,beat*.66,.13,'sine');
    if(i%track.meter===0){
      tone(100,at,.14,.26,'sine',43);
      for(const n of [0,4,7])tone(hz(root+n),at+.035,beat*1.6,.06,'triangle');
    }else{
      tone(hz(root+7),at+.04,beat*.45,.075,'triangle');
      tone(1300,at,.055,.035,'triangle',650);
    }
    if(track.id==='comet'||i%2===0)tone(hz(root+12+(i%2)*7),at+beat/2,beat*.23,.065,'triangle');
  }
}
