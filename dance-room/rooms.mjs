import {randomBytes} from 'node:crypto';
import {chartFor,Round,TRACKS,LEVELS} from './public/game.mjs';

const token=()=>randomBytes(24).toString('base64url');
const short=()=>randomBytes(5).toString('hex');
const fail=message=>{throw new Error(message)};
export class DanceRooms {
  constructor(now=Date.now){this.now=now;this.rooms=new Map();this.sessions=new Map();}
  join({name,code,session}){
    if(session&&this.sessions.has(session)){
      const p=this.sessions.get(session);p.lastSeen=this.now();return p;
    }
    name=String(name??'').trim().slice(0,18);if(!name)fail('请填写舞者昵称');
    code=String(code??'').trim().toUpperCase();
    let room;
    if(code){room=this.rooms.get(code);if(!room)fail('房间不存在，请检查房间码');}
    else{do{code=randomBytes(3).toString('hex').toUpperCase()}while(this.rooms.has(code));room={code,players:new Map(),pairs:new Map(),invites:new Map(),dirty:true};this.rooms.set(code,room);}
    if(room.players.size>=16)fail('舞厅已经满员');
    const p={id:short(),session:token(),name,room,pair:null,connected:false,lastSeen:this.now(),lastHit:new Map(),stream:null};
    room.players.set(p.id,p);this.sessions.set(p.session,p);room.dirty=true;return p;
  }
  remove(p){
    const r=p.room;if(p.pair)this.unpair(p,true);
    for(const [id,inv] of r.invites)if(inv.from===p.id||inv.to===p.id)r.invites.delete(id);
    r.players.delete(p.id);this.sessions.delete(p.session);r.dirty=true;
    if(!r.players.size)this.rooms.delete(r.code);
  }
  unpair(p,force=false){
    const r=p.room,pair=r.pairs.get(p.pair);
    if(!pair)return;
    if(!force&&pair.phase==='playing')fail('舞曲进行中，请先完成本轮');
    for(const id of pair.members){const member=r.players.get(id);if(member)member.pair=null;}
    r.pairs.delete(pair.id);r.dirty=true;
  }
  action(p,a){
    const r=p.room;let pair=r.pairs.get(p.pair);
    p.lastSeen=this.now();
    switch(a.type){
      case 'invite': {
        const to=r.players.get(a.to);
        if(!to||to===p||!to.connected||to.pair||p.pair)fail('该舞者暂时无法接受邀请');
        for(const [id,inv] of r.invites)if(inv.from===p.id||inv.to===to.id)r.invites.delete(id);
        r.invites.set(short(),{from:p.id,to:to.id,expires:this.now()+30000});break;
      }
      case 'accept': {
        const inv=r.invites.get(a.id);
        if(!inv||inv.to!==p.id||inv.expires<this.now())fail('邀请已失效');
        const from=r.players.get(inv.from);
        if(!from||!from.connected||from.pair||p.pair)fail('舞者已组队或离线');
        pair={id:short(),members:[from.id,p.id],ready:[],track:TRACKS[0].id,difficulty:1,phase:'lobby',startAt:null,endAt:null,rounds:new Map()};
        r.pairs.set(pair.id,pair);from.pair=p.pair=pair.id;
        for(const [id,i] of r.invites)if(pair.members.some(m=>i.from===m||i.to===m))r.invites.delete(id);break;
      }
      case 'decline': {const inv=r.invites.get(a.id);if(inv?.to===p.id||inv?.from===p.id)r.invites.delete(a.id);break;}
      case 'unpair': this.unpair(p);break;
      case 'configure': {
        if(!pair||pair.members[0]!==p.id||pair.phase==='playing')fail('仅组队发起者可选择曲目和难度');
        chartFor(a.track,a.difficulty);
        Object.assign(pair,{track:a.track,difficulty:a.difficulty,phase:'lobby',ready:[],rounds:new Map(),startAt:null,endAt:null});break;
      }
      case 'ready': {
        if(!pair||pair.phase==='playing')fail('请先组队或等待当前舞曲结束');
        if(pair.phase==='finished')Object.assign(pair,{phase:'lobby',ready:[],rounds:new Map(),startAt:null,endAt:null});
        if(pair.ready.includes(p.id))pair.ready=pair.ready.filter(id=>id!==p.id);else pair.ready.push(p.id);
        if(pair.ready.length===2){
          if(!pair.members.every(id=>r.players.get(id)?.connected)){pair.ready=[];fail('舞伴已离线');}
          const chart=chartFor(pair.track,pair.difficulty);
          pair.phase='playing';pair.startAt=this.now()+3200;pair.endAt=pair.startAt+chart.duration*1000;
          pair.rounds=new Map(pair.members.map(id=>[id,new Round(chart)]));
        }break;
      }
      case 'hit': {
        if(!pair||pair.phase!=='playing'||this.now()<pair.startAt||!Number.isFinite(a.at))break;
        const now=this.now();
        // Bounded compensation for ordinary network delay. Scores are never accepted from clients.
        const at=Math.max(now-180,Math.min(now+35,a.at));
        const key=String(a.key);
        if(!pair.rounds.get(p.id).chart.level.keys.includes(key)||now-(p.lastHit.get(key)??0)<12)break;
        p.lastHit.set(key,now);
        pair.rounds.get(p.id).hit(key,(at-pair.startAt)/1000);
        break;
      }
      default: fail('未知操作');
    }
    r.dirty=true;
  }
  tick(){
    const now=this.now();
    for(const r of this.rooms.values()){
      for(const p of [...r.players.values()])if(!p.connected&&now-p.lastSeen>30000)this.remove(p);
      for(const [id,inv] of r.invites)if(inv.expires<now){r.invites.delete(id);r.dirty=true;}
      for(const pair of r.pairs.values())if(pair.phase==='playing'){
        for(const round of pair.rounds.values())if(round.advance((now-pair.startAt-180)/1000))r.dirty=true;
        if(now>pair.endAt+400){
          for(const round of pair.rounds.values())round.advance(Infinity);
          pair.phase='finished';pair.ready=[];r.dirty=true;
        }
      }
    }
  }
  snapshot(r){
    return {code:r.code,players:[...r.players.values()].map(({id,name,pair,connected})=>({id,name,pair,connected})),
      invites:[...r.invites].map(([id,i])=>({id,...i})),
      pairs:[...r.pairs.values()].map(p=>({id:p.id,members:p.members,ready:p.ready,track:p.track,difficulty:p.difficulty,phase:p.phase,startAt:p.startAt,endAt:p.endAt,
        scores:Object.fromEntries([...p.rounds].map(([id,round])=>[id,round.summary()]))}))};
  }
}
