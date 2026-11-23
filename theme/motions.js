let manualMotion='',motionRequest=0,motionCategory='推荐',motionQuery='',motionFinished=null;
const motionActionLRU=new Map();let hiddenMotionWand=[];
const basicMotions=[
 {anim:'idle',name:'原地待机',group:'基础',loop:true,icon:'sprites/8ccfea48c2599d/18.webp',sex:['male','female']},
 {anim:'walk',name:'行走',group:'基础',loop:true,icon:'sprites/8ccfea48c2599d/11.webp',sex:['male','female']},
 {anim:'run',name:'奔跑',group:'基础',loop:true,icon:'sprites/8ccfea48c2599d/11.webp',sex:['male','female']}
];
function resetMotionWand(){for(const [object,visible] of hiddenMotionWand)object.visible=visible;hiddenMotionWand=[]}
function cancelManualMotion(){const wasActive=!!manualMotion;motionRequest++;manualMotion='';motionFinished?.();motionFinished=null;resetMotionWand();if(wasActive)markActiveMotion()}
function markActiveMotion(){for(const button of id('nativeMotions').querySelectorAll('[data-motion]'))button.setAttribute('aria-pressed',String(button.dataset.motion===manualMotion))}
function motionLabel(entry){
 const item=installed.get(entry.group==='魔杖'?101:3)?.userData.item;
 return item&&entry.items?.includes(item.id)?item.n+' · '+entry.name.split(' · ').at(-1):entry.name
}
function motionEntries(){return [...basicMotions,...(window.playerMotionCatalog?.items||[])].filter(entry=>entry.sex.includes(avatarSex))}
function isCurrentMotion(entry){return [3,101].some(slot=>entry.items?.includes(installed.get(slot)?.userData.item?.id))}
function pruneMotionActions(){
 for(const name of motionActionLRU.keys()){
  if(motionActionLRU.size<=24)break;
  if(name===motion||['idle','walk','run'].includes(name))continue;
  const action=actions[name];if(action){action.stop();mixer.uncacheAction(action.getClip(),model);delete actions[name]}
  motionActionLRU.delete(name)
 }
}
async function playAvatarAction(name,{loop=false,wand=true,label='',note=''}={}){
 const owner=model,request=++motionRequest;
 if(!owner||!avatarSex)throw Error('请先选择一位巫师');
 label ||= motionEntries().find(entry=>entry.anim===name)?.name||'巫师动作';
 await prepareWandAction(name);
 if(request!==motionRequest||owner!==model)return null;
 if(!actions[name])throw Error('这个角色尚未找到对应动作');
 motionFinished?.();motionFinished=null;resetMotionWand();
 const action=actions[name];manualMotion=name;walkingGoal=null;route=[];pressed.clear();playing=true;id('play').textContent='暂停动作';
 if(!wand){
  const objects=[installed.get(101),...baseParts.filter(([slot])=>slot===101).map(([,object])=>object)].filter(Boolean);
  hiddenMotionWand=objects.map(object=>[object,object.visible]);for(const [object] of hiddenMotionWand)object.visible=false
 }
 actions[motion]?.fadeOut(.2);motion=name;
 action.reset().setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,loop?Infinity:1);action.clampWhenFinished=!loop;action.fadeIn(.2).play();
 motionActionLRU.delete(name);motionActionLRU.set(name,true);pruneMotionActions();
 if(!loop){
  const current=mixer,finish=event=>{
   if(event.action!==action)return;
   if(model===owner&&manualMotion===name){cancelManualMotion();playMovement('idle');id('motionState').textContent=(label||'动作')+' · 已完成'}
  };
  current.addEventListener('finished',finish);motionFinished=()=>current.removeEventListener('finished',finish)
 }
 id('motionState').textContent='正在播放 · '+(label||name)+(note?'\n'+note:'');markActiveMotion();return action
}
function showNativeMotions(){
 const all=motionEntries(),holder=id('nativeMotions');holder.replaceChildren();
 const query=motionQuery.trim().toLocaleLowerCase();
 let entries=all.filter(entry=>motionCategory==='全部'||(motionCategory==='推荐'?(entry.group==='基础'||isCurrentMotion(entry)||['zx_sayhello','zx_jingya','zx_yaotou','zx_gaoxing','idle_dance'].includes(entry.anim)):entry.group===motionCategory));
 if(query)entries=all.filter(entry=>[entry.name,entry.anim,...(entry.aliases||[])].join(' ').toLocaleLowerCase().includes(query));
 const seen=new Set();entries=entries.filter(entry=>{if(seen.has(entry.anim))return false;seen.add(entry.anim);return true});
 id('motionCount').textContent=entries.length+' 个动作';
 if(!entries.length){const empty=document.createElement('p');empty.className='motionEmpty';empty.textContent='暂时没有匹配的动作，换个关键词试试。';holder.append(empty)}
 // A fragment lets the browser lazily decode icons only as the list is scrolled.
 const fragment=document.createDocumentFragment();
 for(const entry of entries){
  const button=document.createElement('button');button.type='button';button.className='motionCard';button.dataset.motion=entry.anim;button.setAttribute('aria-pressed',String(entry.anim===manualMotion));
  const label=motionLabel(entry);button.title=label+(entry.note?'\n'+entry.note:'');button.setAttribute('aria-label',label);
  const img=new Image();img.src=entry.icon||'sprites/8ccfea48c2599d/11.webp';img.alt='';img.loading='lazy';img.decoding='async';
  const title=document.createElement('span');title.textContent=label;
  button.append(img,title);
  if(entry.loop){const badge=document.createElement('small');badge.className='motionLoop';badge.textContent='↻';badge.setAttribute('aria-label','持续动作');button.append(badge)}
  button.onclick=async()=>{
   button.disabled=true;const request=motionRequest+1;id('motionState').textContent='正在准备 · '+label;
   try{await playAvatarAction(entry.anim,{loop:entry.loop||id('repeatMotion').checked,wand:entry.wand!==false,label,note:entry.note})}
   catch(error){if(request===motionRequest)id('motionState').textContent=error.message}
   finally{button.disabled=false}
  };fragment.append(button)
 }
 holder.append(fragment);
 for(const button of id('motionGroups').children)button.setAttribute('aria-pressed',String(button.dataset.group===motionCategory&&!query))
}
for(const group of ['推荐','全部','日常','互动','姿态','时装','魔杖','舞会','基础']){
 const button=document.createElement('button');button.type='button';button.textContent=group;button.dataset.group=group;
 button.onclick=()=>{motionCategory=group;motionQuery='';id('motionSearch').value='';showNativeMotions();id('nativeMotions').scrollTop=0};id('motionGroups').append(button)
}
function closeMotionPanel(){const focused=id('motionsPanel').contains(document.activeElement);id('motionsPanel').hidden=true;document.body.classList.remove('actionsOpen');const trigger=document.querySelector('[data-panel="motions"]');trigger.setAttribute('aria-expanded','false');if(focused)trigger.focus()}
function toggleMotions(){
 if(!id('motionsPanel').hidden){closeMotionPanel();return}
 if(panel.open)panel.close();showNativeMotions();id('motionsPanel').hidden=false;document.body.classList.add('actionsOpen');document.querySelector('[data-panel="motions"]').setAttribute('aria-expanded','true')
}
id('motionSearch').oninput=event=>{motionQuery=event.target.value;showNativeMotions()};
id('closeMotions').onclick=()=>{closeMotionPanel();document.querySelector('[data-panel="motions"]').focus()};
id('stopNativeMotion').onclick=()=>{cancelManualMotion();if(motion==='idle')motion='';playMovement('idle');id('motionState').textContent='已恢复原地待机'};
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!id('motionsPanel').hidden){closeMotionPanel();event.preventDefault()}});
window.manualMotionActive=()=>!!manualMotion;window.cancelManualMotion=cancelManualMotion;window.closeMotionPanel=closeMotionPanel;
