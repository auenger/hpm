// Fixed-step training rules. Coordinates and combat state have no Three.js dependency.
// Native level-one values seed this prototype; special engine handlers are reconstructed.
(function(scope){
 'use strict';
 const STEP=1/60, EPS=1e-8;
 const RULES={fire:{damage:27,radius:30,speed:220,ticks:[0,.3,.6,1.4]},bolt:{damage:78,speed:180,radius:5,bounceRange:90,maxHits:3},shield:{hp:352,radius:25,duration:12,decayEvery:2,decay:35}};
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 function circleHit(a,b,center,radius){
  const x=a.x-center.x,z=a.z-center.z,dx=b.x-a.x,dz=b.z-a.z,c=x*x+z*z-radius*radius;
  if(c<=0)return 0;
  const aa=dx*dx+dz*dz;if(aa<EPS)return null;
  const bb=2*(x*dx+z*dz),disc=bb*bb-4*aa*c;if(disc<0)return null;
  const t=(-bb-Math.sqrt(disc))/(2*aa);return t>=0&&t<=1?t:null
 }
 class DuelSimulation{
  constructor(cards,stoneRules=null){this.cards=new Map(cards.map(c=>[c.id,c]));this.stoneRules=stoneRules;this.unlimited=true;this.retaliate=false;this.paused=false;this.reset()}
  emit(type,extra={}){this.events.push({type,time:this.time,...extra})}
  drain(){return this.events.splice(0)}
  reset(){
   this.time=0;this.accumulator=0;this.events=[];this.scheduled=[];this.projectiles=[];this.units=[];this.nextId=1;this.shield=null;this.castUntil=0;this.nextAttack=2;
   this.player={id:'player',x:66,z:0,hp:1000,maxHp:1000,mp:10,angle:-Math.PI/2,deadUntil:0};
   this.targets=[[-42,-24],[-57,8],[-32,28]].map(([x,z],i)=>({id:'target-'+i,name:['木桩甲','木桩乙','木桩丙'][i],x,z,hp:500,maxHp:500,radius:5,deadUntil:0}));
   this.stats={damage:0,hits:0,casts:0,blocked:0,stoneDamage:0,summoned:0,taunts:0};this.moveGoal=null;this.moveInput={x:0,z:0};this.emit('reset')
  }
  setPaused(value){this.paused=Boolean(value);this.accumulator=0;this.moveInput={x:0,z:0}}
  setMove(x,z){this.moveInput={x,z};if(x||z)this.moveGoal=null}
  moveTo(point){if(Number.isFinite(point.x)&&Number.isFinite(point.z))this.moveGoal={x:clamp(point.x,4,94),z:clamp(point.z,-71,71)}}
  schedule(delay,run){this.scheduled.push({at:this.time+delay,run})}
  cast(cardId,point){
   const c=this.cards.get(cardId),p=this.player;
   if(!c)return {ok:false,reason:'这张卡尚未加入训练'};
   if(this.paused)return {ok:false,reason:'先继续训练'};
   if(p.hp<=0)return {ok:false,reason:'巫师正在恢复'};
   if(this.time+EPS<this.castUntil)return {ok:false,reason:'正在施法'};
   if(!this.unlimited&&p.mp<c.cost)return {ok:false,reason:'魔力不足，稍等片刻'};
   if(c.kind!=='shield'&&(!point||!Number.isFinite(point.x)||!Number.isFinite(point.z)))return {ok:false,reason:'请选择场地上的位置'};
   if(c.kind==='stone'){
    if(!this.stoneRules)return {ok:false,reason:'石像士兵尚未准备好'};
    if(point.x<4||point.x>94||Math.abs(point.z)>71)return {ok:false,reason:'请在左侧己方半场召唤'};
    if(this.units.filter(u=>u.hp>0).length+this.stoneRules.count>this.stoneRules.limit)return {ok:false,reason:'场上最多同时存在 '+this.stoneRules.limit+' 个石像士兵'}
   }
   const aim=c.kind==='shield'?{x:p.x,z:p.z}:{x:clamp(point.x,-98,98),z:clamp(point.z,-76,76)};
   if(!this.unlimited)p.mp-=c.cost;
   this.moveGoal=null;this.castUntil=this.time+c.castTime;this.stats.casts++;
   if(c.kind!=='shield')p.angle=Math.atan2(aim.x-p.x,aim.z-p.z);
   this.emit('cast',{cardId:c.id,kind:c.kind,action:c.action,duration:c.castTime,point:{...p},aim});
   this.schedule(c.releaseTime,()=>{
    if(p.hp<=0)return;
    if(c.kind==='shield'){
     if(this.shield)this.emit('shieldEnd',{point:{...this.shield}});
     this.shield={x:aim.x,z:aim.z,hp:RULES.shield.hp,maxHp:RULES.shield.hp,expires:this.time+RULES.shield.duration,nextDecay:this.time+RULES.shield.decayEvery};
     this.emit('shieldBorn',{point:{...this.shield}})
    }else if(c.kind==='stone')this.spawnSoldiers(aim);
    else this.spawn(c.kind,{x:p.x,z:p.z},aim)
   });return {ok:true}
  }
  spawn(kind,start,aim,extra={}){
   let dx=aim.x-start.x,dz=aim.z-start.z,len=Math.hypot(dx,dz);if(len<EPS){dx=-1;dz=0;len=1}
   const speed=kind==='enemy'?85:RULES[kind].speed;
   const projectile={id:this.nextId++,kind,x:start.x,z:start.z,dx:dx/len,dz:dz/len,speed,remaining:kind==='fire'?len:320,seen:[],aim:{...aim},...extra};
   this.projectiles.push(projectile);this.emit('projectile',{projectile:{...projectile}});return projectile
  }
  damage(target,amount,kind){
   if(target.hp<=0)return;
   if(target.kind==='stone'&&this.time<target.tauntUntil)amount*=1-this.stoneRules.reduction;
   const actual=Math.round(Math.min(target.hp,amount)*100)/100;target.hp=Math.max(0,Math.round((target.hp-actual)*100)/100);
   if(target.id!=='player'&&target.kind!=='stone'){this.stats.damage+=actual;this.stats.hits++;if(kind==='stone')this.stats.stoneDamage+=actual}
   this.emit('damage',{targetId:target.id,point:{x:target.x,z:target.z},amount:actual,kind});
   if(target.hp<=0){
    if(target.kind==='stone'){target.removeAt=this.time+this.stoneRules.deathTime;target.attackHitAt=null;target.tauntUntil=0;this.stonePhase(target,'dead');this.emit('stoneDead',{id:target.id,point:{x:target.x,z:target.z}})}
    else{target.deadUntil=this.time+3;this.emit('down',{targetId:target.id});if(target.id==='player'){this.moveGoal=null;this.castUntil=this.time}}
   }
  }
  stonePhase(unit,phase){if(unit.phase!==phase){unit.phase=phase;unit.phaseAt=this.time}}
  taunt(unit,stopMoving=false){
   unit.tauntUntil=this.time+this.stoneRules.tauntDuration;this.stats.taunts++;
   if(stopMoving)this.stonePhase(unit,'taunting');
   this.emit('stoneTaunt',{id:unit.id,point:{x:unit.x,z:unit.z},duration:this.stoneRules.tauntDuration})
  }
  spawnSoldiers(point){
   const r=this.stoneRules,centerZ=clamp(point.z,-46,46);
   for(const offset of r.formation){
    const unit={id:'stone-'+this.nextId++,kind:'stone',x:clamp(point.x,6,92),z:centerZ+offset,hp:r.hp,maxHp:r.hp,radius:r.radius,angle:-Math.PI/2,phase:'born',phaseAt:this.time,bornUntil:this.time+r.birthTime,tauntUntil:0,attackCount:0,attackHitAt:null,attackEnd:0,targetId:null,removeAt:Infinity};
    this.units.push(unit);this.stats.summoned++;this.emit('stoneBorn',{id:unit.id,point:{x:unit.x,z:unit.z}});this.taunt(unit)
   }
  }
  tickSoldiers(dt){
   const r=this.stoneRules;if(!r)return;
   this.units=this.units.filter(u=>u.hp>0||this.time<u.removeAt);
   for(const u of this.units){
    if(u.hp<=0)continue;
    if(u.phase==='born'){if(this.time+EPS<u.bornUntil)continue;this.stonePhase(u,'idle')}
    if(u.phase==='taunting'){if(this.time+EPS<u.tauntUntil)continue;this.stonePhase(u,'idle')}
    if(u.phase==='attacking'){
     if(u.attackHitAt!==null&&this.time+EPS>=u.attackHitAt){
      const target=this.targets.find(t=>t.id===u.targetId);u.attackHitAt=null;
      if(target?.hp>0&&distance(u,target)<=r.attackRange+target.radius){this.damage(target,r.damage,'stone');this.emit('stoneStrike',{id:u.id,point:{x:u.x,z:u.z},angle:u.angle})}
     }
     if(this.time+EPS<u.attackEnd)continue;
     if(u.attackCount%r.tauntEvery===0){this.taunt(u,true);continue}
     this.stonePhase(u,'idle')
    }
    const target=this.targets.filter(t=>t.hp>0).sort((a,b)=>distance(u,a)-distance(u,b)||a.id.localeCompare(b.id))[0];
    if(!target){this.stonePhase(u,'idle');continue}
    const length=distance(u,target);u.angle=Math.atan2(target.x-u.x,target.z-u.z);u.targetId=target.id;
    if(length>r.attackRange+EPS){
     this.stonePhase(u,'moving');const step=Math.min(r.speed*dt,length-r.attackRange);u.x+=(target.x-u.x)/length*step;u.z+=(target.z-u.z)/length*step
    }else{
     this.stonePhase(u,'attacking');u.attackCount++;u.attackHitAt=this.time+r.hitDelay;u.attackEnd=this.time+r.attackPeriod;
     this.emit('stoneAttack',{id:u.id,targetId:target.id})
    }
   }
   // Small deterministic separation keeps repeated summons from occupying one spot.
   for(let i=0;i<this.units.length;i++)for(let j=i+1;j<this.units.length;j++){
    const a=this.units[i],b=this.units[j];if(a.hp<=0||b.hp<=0||a.phase==='born'||b.phase==='born')continue;
    const length=distance(a,b),required=a.radius+b.radius;if(length>=required)continue;
    const dx=length>EPS?(b.x-a.x)/length:0,dz=length>EPS?(b.z-a.z)/length:1,push=Math.min((required-length)/2,8*dt);
    for(const [unit,sign] of [[a,-1],[b,1]]){unit.x=clamp(unit.x+dx*push*sign,-94,94);unit.z=clamp(unit.z+dz*push*sign,-71,71)}
   }
  }
  retaliationTarget(attacker){
   const alive=this.units.filter(u=>u.hp>0),taunters=alive.filter(u=>this.time<u.tauntUntil&&distance(attacker,u)<=this.stoneRules.tauntRadius);
   return (taunters.length?taunters:[...alive,...(this.player.hp>0?[this.player]:[])]).sort((a,b)=>distance(attacker,a)-distance(attacker,b)||a.id.localeCompare(b.id))[0]
  }
  explode(point){
   this.emit('fireArea',{point:{...point},radius:RULES.fire.radius,duration:1.9});
   for(const delay of RULES.fire.ticks)this.schedule(delay,()=>{
    this.emit('firePulse',{point:{...point}});
    for(const target of this.targets)if(target.hp>0&&distance(target,point)<=RULES.fire.radius+target.radius)this.damage(target,RULES.fire.damage,'fire')
   })
  }
  endProjectile(projectile){this.emit('projectileEnd',{id:projectile.id});projectile.ended=true}
  advance(dt){
   if(this.paused||!Number.isFinite(dt)||dt<=0)return;
   this.accumulator+=Math.min(dt,.25);
   while(this.accumulator+EPS>=STEP){this.tick(STEP);this.accumulator-=STEP}
  }
  tick(dt){
   this.time+=dt;const p=this.player;
   p.mp=this.unlimited?10:Math.min(10,p.mp+dt/.85);
   for(const entity of [p,...this.targets])if(entity.hp<=0&&this.time>=entity.deadUntil){entity.hp=entity.maxHp;entity.deadUntil=0;this.emit('respawn',{targetId:entity.id})}
   if(p.hp>0&&this.time>=this.castUntil){
    let {x,z}=this.moveInput;const goal=this.moveGoal;
    if(goal){x=goal.x-p.x;z=goal.z-p.z;if(Math.hypot(x,z)<.3){this.moveGoal=null;x=z=0}}
    const len=Math.hypot(x,z);if(len>0){const step=Math.min(27*dt,goal?len:Infinity);p.x=clamp(p.x+x/len*step,4,94);p.z=clamp(p.z+z/len*step,-71,71);p.angle=Math.atan2(x,z)}
   }
   const due=this.scheduled.filter(s=>s.at<=this.time+EPS);this.scheduled=this.scheduled.filter(s=>s.at>this.time+EPS);for(const s of due)s.run();
   if(this.shield){
    const s=this.shield;if(this.time+EPS>=s.nextDecay){s.hp-=RULES.shield.decay;s.nextDecay+=RULES.shield.decayEvery}
    if(s.hp<=0||this.time>=s.expires){this.emit('shieldEnd',{point:{...s}});this.shield=null}
   }
   this.tickSoldiers(dt);
   if(this.retaliate&&p.hp>0&&this.time>=this.nextAttack){
    const living=this.targets.filter(t=>t.hp>0);if(living.length){const t=living[Math.floor(this.time/2)%living.length],target=this.retaliationTarget(t);if(target)this.spawn('enemy',t,target,{targetId:target.id})}this.nextAttack=this.time+2.2
   }else if(!this.retaliate)this.nextAttack=this.time+1;
   for(const q of this.projectiles){
    const before={x:q.x,z:q.z},step=Math.min(q.remaining,q.speed*dt);q.x+=q.dx*step;q.z+=q.dz*step;q.remaining-=step;
    if(q.kind==='fire'){if(q.remaining<EPS){this.explode(q.aim);this.endProjectile(q)}continue}
    if(q.kind==='enemy'){
     const shieldT=this.shield?circleHit(before,q,this.shield,RULES.shield.radius):null;
     let hit=null,hitT=Infinity;
     for(const entity of [p,...this.units]){if(entity.hp<=0)continue;const t=circleHit(before,q,entity,entity.radius||4);if(t!==null&&t<hitT){hit=entity;hitT=t}}
     if(shieldT!==null&&shieldT<=hitT){
      const amount=Math.min(40,this.shield.hp);this.shield.hp-=amount;this.stats.blocked+=amount;
      this.emit('shieldHit',{point:{x:before.x+(q.x-before.x)*shieldT,z:before.z+(q.z-before.z)*shieldT},amount});this.endProjectile(q)
      if(this.shield.hp<=0){this.emit('shieldEnd',{point:{...this.shield}});this.shield=null}
     }else if(hit){this.damage(hit,40,'enemy');this.endProjectile(q)}
    }else{
     let first=null,at=Infinity;
     for(const target of this.targets){
      if(target.hp<=0||q.seen.includes(target.id))continue;
      const t=circleHit(before,q,target,target.radius+RULES.bolt.radius);if(t!==null&&t<at){first=target;at=t}
     }
     if(first){
      q.x=before.x+(q.x-before.x)*at;q.z=before.z+(q.z-before.z)*at;q.seen.push(first.id);this.damage(first,RULES.bolt.damage,'bolt');
      const next=this.targets.filter(t=>t.hp>0&&!q.seen.includes(t.id)&&distance(t,first)<=RULES.bolt.bounceRange).sort((a,b)=>distance(a,first)-distance(b,first)||a.id.localeCompare(b.id))[0];
      if(next&&q.seen.length<RULES.bolt.maxHits){const len=distance(next,q);q.dx=(next.x-q.x)/len;q.dz=(next.z-q.z)/len;q.remaining=len+10;this.emit('bounce',{id:q.id,targetId:next.id})}else this.endProjectile(q)
     }
    }
    if(!q.ended&&(q.remaining<EPS||Math.abs(q.x)>170||Math.abs(q.z)>145))this.endProjectile(q)
   }
   this.projectiles=this.projectiles.filter(q=>!q.ended)
  }
 }
 scope.DuelCore={DuelSimulation,RULES,circleHit};
})(typeof globalThis==='object'?globalThis:window);
