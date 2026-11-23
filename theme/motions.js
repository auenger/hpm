let manualMotion='';
async function playAvatarAction(name,{loop=false}={}){
 const owner=model;await prepareWandAction(name);if(owner!==model||!actions[name])throw Error('这个角色尚未找到对应动作');
 const action=actions[name];manualMotion=name;walkingGoal=null;pressed.clear();playing=true;
 actions[motion]?.fadeOut(.2);motion=name;action.reset().setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,loop?Infinity:1);action.clampWhenFinished=false;action.fadeIn(.2).play();
 if(!loop){const current=mixer;const finish=e=>{if(e.action!==action)return;current.removeEventListener('finished',finish);if(model===owner&&manualMotion===name){manualMotion='';playMovement('idle')}};current.addEventListener('finished',finish)}
 id('motionState').textContent='正在播放 · '+(id('nativeMotions').querySelector('[data-motion="'+name+'"]')?.textContent||'魔杖展示');
 return action
}
function showNativeMotions(){
 const holder=id('nativeMotions');holder.replaceChildren();id('motionState').textContent='动作随当前角色与魔杖切换，开始走动即可退出展示。';
 const wand=installed.get(101)?.userData.item;
 const entries=[['idle','原地待机',true],['walk','行走',true],['run','奔跑',true],['zx_sayhello','挥手问候',false],['idle_dance','舞会待机',true]];
 if(wand?.pose)entries.push([wand.pose,'持杖待机 · '+wand.n,true]);
 if(wand?.salute)entries.push([wand.salute,'魔杖致意 · '+wand.n,false]);
 if(installed.get(3)?.userData.gim?.includes('huolong'))entries.push(['idle_hl','火龙服待机',true],['pvp_salute_sz_hl','火龙服展示',false]);
 for(const [name,label,loop] of entries){
  if(!actions[name]&&!window.wandActions?.[avatarSex]?.[name]&&!window.nativeMotions?.[avatarSex]?.[name])continue;
  const button=document.createElement('button');button.textContent=label;button.dataset.motion=name;
  button.onclick=async()=>{button.disabled=true;try{await playAvatarAction(name,{loop});for(const b of holder.children)b.setAttribute('aria-pressed',String(b===button))}catch(e){id('motionState').textContent=e.message}finally{button.disabled=false}};holder.append(button)
 }
}
id('stopNativeMotion').onclick=()=>{manualMotion='';playMovement('idle');id('motionState').textContent='已恢复原地待机';for(const b of id('nativeMotions').children)b.setAttribute('aria-pressed','false')};

window.manualMotionActive=()=>!!manualMotion;window.cancelManualMotion=()=>{manualMotion=''};
