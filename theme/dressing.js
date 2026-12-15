const slots={0:'全部',3:'时装',1:'发型',11:'帽饰',16:'眼镜',4:'围巾',23:'耳饰',24:'胸针',27:'背饰',2:'面容',101:'魔杖',103:'猫头鹰',104:'神奇动物',15:'眼妆',28:'脸部妆饰',26:'眉色',22:'瞳纹',21:'肤色',20:'唇色',18:'瞳色',19:'发色',999:'收藏'};
const tagNames={yifu_waiguan:'时装',yifu_texiao:'特效',yifu_zc:'臻藏',yifu_jx:'精选',chongwu_waiguan:'宠物'};
const itemMap=new Map(wearItems.map(r=>[r.id,r])),waitAssets=new Map(),installed=new Map(),versions=new Map();
let chosen,category=0,previewVersion=0,selectionReady=false,baseParts=[],rig=new Map(),initializedModel,shown=0,candidates=[];
let favorites=new Set(store.get('favorites',[]));let outfitFxPreviewUntil=0;
const keyBone=name=>name.toLowerCase().replace(/\s+/g,'_');
function outfit(){return store.get('outfit.'+avatarSex,{})}
function resource(key){
 if(!key)return Promise.resolve('');
 if(window.playerMotionCatalog?.bundles[key])return loadMotionResource(key);
 if(waitAssets.has(key))return waitAssets.get(key).promise;
 let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});waitAssets.set(key,{promise,resolve});
 const s=document.createElement('script');s.src=window.materialResources?.[key]||window.faceRuntime?.resources[key]||window.motionResources?.[key]||window.fxResources?.[key]||'editable/wear/'+key+'.js';s.onload=()=>{s.remove();waitAssets.delete(key)};s.onerror=()=>{s.remove();waitAssets.delete(key);reject(Error('素材读取失败'))};document.head.append(s);return promise
}
window.wearResource=(k,v)=>waitAssets.get(k)?.resolve(v);
async function loadPetAction(scene,key){
   const [frames,fps,channels]=await resource(key);const tracks=[];
   for(const [name,prop,raw,packing] of channels){
     if(!scene.getObjectByName(name))continue;
     const values=decodeMotionValues(prop,raw,packing);
     const count=values.length/(prop==='quaternion'?4:3);
     const times=Float32Array.from({length:count},(_,i)=>i/fps);
     const Track=prop==='quaternion'?THREE.QuaternionKeyframeTrack:THREE.VectorKeyframeTrack;
     tracks.push(new Track(name+'.'+prop,times,values))
   }
   return tracks.length?new THREE.AnimationClip(key,(frames-1)/fps,tracks):null
}
async function readWear(item){
 let gltf;
 if(location.protocol!=='file:'&&window.wearURLs?.[item.m]){
   gltf=await loader.loadAsync(wearURLs[item.m])
 }else{
 const [raw,deps]=await resource(item.m);const urls=new Map(await Promise.all(Object.entries(deps).map(async ([uri,k])=>[uri,await resource(k)])));
 const mgr=new THREE.LoadingManager();mgr.setURLModifier(u=>urls.get(u)||u);
 gltf=await new Promise((yes,no)=>new THREE.GLTFLoader(mgr).parse(Uint8Array.from(atob(raw),v=>v.charCodeAt(0)).buffer,'',yes,no));
 }
 const materials=new Map();gltf.scene.traverse(o=>{if(o.material)materials.set(o.material,gltf.parser.associations.get(o.material)?.materials??0)});
 await Promise.all([...materials].map(async ([mat,i])=>{if(!item.t[i])return;const data=(location.protocol!=='file:'&&window.wearURLs?.[item.t[i]])||await resource(item.t[i]);const t=await new Promise((yes,no)=>new THREE.TextureLoader().load(data,yes,undefined,no));t.flipY=false;t.encoding=THREE.sRGBEncoding;mat.map?.dispose();mat.map=t;if(item.alphaTest!==undefined)mat.alphaTest=item.alphaTest;mat.needsUpdate=true}));
 if([103,104].includes(item.s)&&window.petClips?.[item.m]){
   const pet=gltf.scene,mix=new THREE.AnimationMixer(pet);const keys=petVariants[item.m]||[petClips[item.m]];
   const first=await loadPetAction(pet,keys[0]);if(first){const action=mix.clipAction(first).play();pet.userData.motion={mix,keys,idx:0,elapsed:0,action,actions:new Map([[keys[0],action]]),pending:false};mix.update(0)}
 }
 return gltf.scene
}
function initRig(){
 if(initializedModel===model)return;
 initializedModel=model;appearanceChoices.clear();decals.clear();rig=new Map();baseParts=[];installed.clear();versions.clear();
 model.traverse(o=>{if(!o.isSkinnedMesh)return;
   o.skeleton.bones.forEach((b,i)=>rig.set(keyBone(b.name),[b,o.skeleton.boneInverses[i]]));
   baseParts.push([classifyBase(o),o]);
 });for(const [s,o] of baseParts)if(s===2)retainLimbs(o)
}
const outfitHeads=new WeakMap();
function syncOutfitSkin(){
 const outfit=installed.get(3);
 const customFace=installed.has(2);
 const outfitHead=outfit?.userData.defaultHead;
 for(const [slot,mesh] of baseParts){
   if(slot!==2)continue;
   mesh.visible=!customFace&&!outfitHead;
   if(mesh.userData.limbs)mesh.userData.limbs.visible=customFace&&!outfitHead
 }
 const cached=outfitHeads.get(model)?.head;
 if(cached)cached.visible=!!outfitHead&&!customFace
}
function loadOutfitHead(owner){
 const cached=outfitHeads.get(owner);
 if(cached)return cached.ready;
 const face=defaultFace(),entry={head:null};
 entry.ready=(async()=>{
   const donor=await readWear(face);
   try{
     await assembleFace(face,donor);
     if(owner!==model){freeRoom(donor);return null}
     const head=attach(face,donor);
     head.visible=false;
     try{await faceAppearance(head)}
     catch(error){head.removeFromParent();throw error}
     entry.head=head;return head
   }catch(error){freeRoom(donor);throw error}
 })().catch(error=>{outfitHeads.delete(owner);throw error});
 outfitHeads.set(owner,entry);
 return entry.ready
}
async function assembleOutfit(item,donor){
 const part=outfitBodies[item.g];
 if(!part)return;
 const owner=model;
 const [head]=await Promise.all([loadOutfitHead(owner),readWear(part).then(body=>{
   body.name='服装配套身体';donor.add(body)
 })]);
 return head
}
function removeItem(slot){const old=installed.get(slot);if(old){old.parent?.remove(old);freeRoom(old);installed.delete(slot)}for(const [k,o] of baseParts)if(k===slot){o.visible=true;if(o.userData.limbs)o.userData.limbs.visible=false}if(slot===2||slot===3)syncOutfitSkin()}
function attach(item,donor){
 donor.traverse(o=>{if(o.isMesh)o.castShadow=true});const group=new THREE.Group();group.name=item.n;group.userData.gim=item.g;group.userData.item=item;model.add(group);
 const socket=wearSockets[avatarSex]?.[item.b[0]];
 if(item.s===103||(item.s===104&&!socket)){donor.position.set(-5,0,1);group.add(donor)}
 else if(socket&&rig.has(socket[0])){
   const [bone,inverse]=rig.get(socket[0]);bone.add(group);
   group.matrix.multiplyMatrices(inverse,new THREE.Matrix4().fromArray(socket[1]));group.matrix.decompose(group.position,group.quaternion,group.scale);group.add(donor)
 }else{
   let skinned=false;donor.traverse(o=>{if(!o.isSkinnedMesh)return;skinned=true;
     const bones=[],inverses=[];for(const b of o.skeleton.bones){
       let n=b,pair;while(n&&!pair){pair=rig.get(keyBone(n.name));n=n.parent}
       pair=pair||rig.get('bip001');bones.push(pair[0]);inverses.push(pair[1].clone())
     }o.bind(new THREE.Skeleton(bones,inverses),o.bindMatrix.clone());o.frustumCulled=false
   });
   if(!skinned&&item.b.length){group.removeFromParent();throw Error('此配件的挂点尚未匹配')}
   group.add(donor)
 }
 return group
}
const decals=new Map();
function paintFace(){
 const head=installed.get(2)||installed.get(3)?.userData.defaultHead;
 if(head)return updateFaceDecals(head);
 return Promise.resolve()
}
async function setSlot(slot,item){
 const owner=model;const version=(versions.get(slot)||0)+1;versions.set(slot,version);
 if([18,19,21,22,26].includes(slot)&&(item?.color||detailAssets.makeup[item?.id]||faceRuntime.makeup[item?.id]||!item)){await applyChoice(slot,item);return owner===model&&versions.get(slot)===version}
 if(item?.empty){decals.delete(slot);await paintFace();removeItem(slot);if(slot===101)playMovement('idle');for(const [k,o] of baseParts)if(k===slot)o.visible=false;return true}
 if(!item){removeItem(slot);if(slot===101)playMovement('idle');if(decals.delete(slot)||slot===2)paintFace();return true}
 if(item.decal){
   if(!installed.has(2)){const f=defaultFace();if(f)await setSlot(2,f)}
   if(owner!==model||versions.get(slot)!==version)return false;
   decals.set(slot,{item});await paintFace();return true
 }
 if(!item.m)throw Error(item.unavailable||(item.config?'该'+slots[item.s]+'的专用材质尚未适配，预览保留当前装扮':'此件尚无可用网页模型'));
 const donor=await readWear(item);const outfitHead=slot===3?await assembleOutfit(item,donor):null;if(slot===2)await assembleFace(item,donor);if(slot===101){await wandEffects(item,donor)}if(owner!==model||versions.get(slot)!==version){freeRoom(donor);return false}
 let effects=null;if(slot===3&&window.OutfitFX?.info(item.id)){
   try{effects=await OutfitFX.create(item.id)}catch(error){console.warn('服装特效预览不可用',error)}
   if(owner!==model||versions.get(slot)!==version){freeRoom(donor);if(effects)freeRoom(effects);return false}
 }
 let group;try{group=attach(item,donor);if(effects){group.add(effects);group.userData.outfitFxGroup=effects}}catch(e){freeRoom(donor);if(effects)freeRoom(effects);throw e}
 removeItem(slot);installed.set(slot,group);if(outfitHead)group.userData.defaultHead=outfitHead;for(const [k,o] of baseParts)if(k===slot){o.visible=false;if(o.userData.limbs)o.userData.limbs.visible=true}if(slot===2||slot===3)syncOutfitSkin();if(slot===2||outfitHead)paintFace();if(slot===2)await faceAppearance(group);if(slot===1)await hairAppearance();if(slot===101)playMovement('idle');return true
}
async function restoreWardrobe(){if(!model||!avatarSex)return;initRig();const owner=model;for(const [slot,k] of Object.entries(outfit())){if(model!==owner)return;if(itemMap.has(k)&&!versions.has(Number(slot)))await setSlot(itemMap.get(k).s,itemMap.get(k)).catch(console.warn)}}
function undoPreview(){if(!chosen)return;const saved=outfit()[chosen.s];if(saved!==chosen.id)setSlot(chosen.s,itemMap.get(saved)).catch(console.warn)}
async function selectItem(item){
 cancelReference();showHairVariants(item);
 if(chosen&&chosen.s!==item.s)undoPreview();chosen=item;const token=++previewVersion;
 selectionReady=false;id('equip').disabled=true;id('wandDemo').hidden=item.s!==101||(!item.salute&&!item.attack);id('itemName').textContent=item.n;id('itemDesc').textContent=item.d?.replace(/<[^>]*>|#[a-f0-9]{6}/gi,'')||'';
 const fx=window.OutfitFX?.info(item.id);id('outfitFxDemo').hidden=!fx;id('outfitFxDemo').disabled=true;id('outfitFxDemo').textContent=fx?.move?'预览服装与移动特效':'重播服装特效';
 id('points').textContent=item.p?'收集度　+'+item.p:'';id('itemTags').replaceChildren();
 for(const text of [...new Set([slots[item.s],...item.tags.map(k=>tagNames[k]||(!/^[a-z0-9_]+$/i.test(k)?k:''))].filter(Boolean))]){const span=document.createElement('span');span.textContent=text;id('itemTags').append(span)}
 if(fx){const badge=document.createElement('span');badge.textContent='原始粒子特效 · 网页预览';id('itemTags').append(badge)}
 id('star').textContent=favorites.has(item.id)?'★':'☆';id('wearState').textContent='正在试穿…';markCards();
 try{if(await setSlot(item.s,item)&&token===previewVersion){selectionReady=true;id('outfitFxDemo').disabled=!installed.get(3)?.userData.outfitFxGroup;if(!referencePieces.length){id('equip').disabled=false;id('wearState').textContent=outfit()[item.s]===item.id?'正在使用':'试穿中'}}}
 catch(e){if(token===previewVersion){id('wearState').textContent=e.message;setSlot(item.s,itemMap.get(outfit()[item.s])).catch(console.warn)}}
}
function markCards(){const current=outfit();id("unequip").hidden=!chosen||!current[chosen.s];for(const b of id('wardList').children){b.setAttribute('aria-current',String(chosen?.id===b.dataset.id));const entry=itemMap.get(b.dataset.id);const off=entry?.empty&&entry.s!==4&&!current[entry.s];b.querySelector('b').hidden=!off&&!Object.values(current).includes(b.dataset.id)}}
function appendCards(){
 const list=id('wardList');for(const item of candidates.slice(shown,shown+60)){
  const b=document.createElement('button');b.className='wearCard';b.dataset.rarity=item.r??2;b.dataset.id=item.id;b.setAttribute('aria-label',item.n);
  const circ=document.createElement('i'),tick=document.createElement('b'),name=document.createElement('span');tick.textContent='✓';circ.append(tick);
  if(item.empty){circ.append(document.createTextNode('⊘'))}else if(item.color){circ.style.background=item.color}else if(item.i){const img=new Image();img.loading='lazy';img.alt='';img.src=item.i;circ.prepend(img)}
  name.textContent=item.n;b.append(circ,name);b.onclick=()=>selectItem(item);list.append(b)
 }shown+=60;markCards()
}
function listItems(){id('dyePicker').hidden=![18,19,26].includes(category);const q=id('wardSearch').value.trim().toLowerCase(),sex=avatarSex==='female'?2:1;
 candidates=wearItems.filter(r=>(r.sex===sex||r.sex===3||!r.sex)&&(!category||(category===999?favorites.has(r.id):r.s===category))&&(!r.hidden||category===999)&&(!q||(r.n+r.g).toLowerCase().includes(q)));
 candidates.sort((a,b)=>(a.sort||0)-(b.sort||0));candidates=wardrobeGrouping(candidates);
 const defaultItem=candidates.findIndex(r=>r.n==='火龙服');if(defaultItem>=0)candidates.unshift(...candidates.splice(defaultItem,1));
 if(!category&&!q){
   const committed=Object.values(outfit()),top=[];
   for(const slot of [3,101,1,11,24,103,16,4,2,15,23,27]){
     const featured=candidates.find(r=>r.s===slot&&committed.includes(r.id))||candidates.find(r=>r.s===slot&&(r.m||r.decal)&&r.i);
     if(featured)top.push(featured)
   }
   const seen=new Set(top);candidates=top.concat(candidates.filter(r=>!seen.has(r)))
 }
 if(clearSlots.includes(category)&&!q)candidates.unshift(itemMap.get('none-'+category));
 shown=0;id('wardList').replaceChildren();id('wardList').scrollTop=0;appendCards();
 for(const b of id('wearSlots').children)b.setAttribute('aria-pressed',String(+b.dataset.slot===category))
}
const clearSlots=[4,11,16,23,24,27,15,28,101,103,104];
for(const s of clearSlots)itemMap.set('none-'+s,{id:'none-'+s,s,n:'取消选择',empty:true,sex:3,b:[],t:[],tags:[],g:'',d:'卸下当前部位的装扮',r:1});
for(const key of [0,3,1,11,16,4,23,24,27,2,15,28,26,22,21,20,18,19,101,103,104,999]){const b=document.createElement('button');b.title=slots[key];b.setAttribute('aria-label',slots[key]);const img=new Image();img.alt='';img.src=slotIcons[key]||slotIcons[103];b.append(img);b.dataset.slot=key;b.onclick=()=>{category=key;wardrobeGroup='';faceFamilyFilter='';listItems();if(key!==0&&key!==999){const current=itemMap.get(outfit()[key]);const first=current||candidates.find(r=>!r.empty&&(r.m||r.decal||r.color||detailAssets.makeup[r.id]));if(first)selectItem(first)}};id('wearSlots').append(b)}
function openMirror(resume=null){if(!id('mirror').hidden)return;if(!model||!avatarSex){window.mirrorPending=true;if(model)starter(store.get('playerSex','male'));return}window.saveRoomPose?.();initRig();pressed.clear();walkingGoal=null;playMovement('idle');model.rotation.y=Math.atan2(-12,-29);
 document.body.classList.add('dressing');id('mirror').hidden=false;frameAvatar();category=slots[resume?.category]?resume.category:0;id('wardSearch').value=resume?.search||'';wardrobeGroup=resume?.group||'';faceFamilyFilter=resume?.family||'';listItems();const item=itemMap.get(resume?.chosen)||itemMap.get(outfit()[3])||candidates[0];if(resume?.reference)previewReference();else if(item)selectItem(item);if(resume?.scroll){while(shown<candidates.length&&id('wardList').scrollHeight<resume.scroll+id('wardList').clientHeight)appendCards();id('wardList').scrollTop=resume.scroll}if(resume?.camera)applyCameraSnapshot(resume.camera);window.saveMirrorState?.()
}
function leaveMirror(){previewVersion++;cancelReference();undoPreview();chosen=null;id('mirror').hidden=true;document.body.classList.remove('dressing');store.set('mirror',null);restoreRoomView()}
id('equip').onclick=()=>{if(selectionReady&&chosen){const s=outfit();if(referencePieces.length){for(const part of referencePieces)s[part.s]=part.id;referencePieces=[];id('equip').textContent='使用'}if(chosen.empty&&chosen.s!==4)delete s[chosen.s];else s[chosen.s]=chosen.id;store.set('outfit.'+avatarSex,s);id('wearState').textContent='正在使用 · 已保存在本机';markCards()}};
id('star').onclick=()=>{if(!chosen)return;if(favorites.has(chosen.id))favorites.delete(chosen.id);else favorites.add(chosen.id);store.set('favorites',[...favorites]);id('star').textContent=favorites.has(chosen.id)?'★':'☆';if(category===999)listItems()};
id('leaveMirror').onclick=leaveMirror;id('wardSearch').oninput=listItems;id('wardList').onscroll=e=>{const el=e.target;if(shown<candidates.length&&el.scrollTop+el.clientHeight>=el.scrollHeight-60)appendCards()};
id('outfitFxDemo').onclick=()=>{const effect=installed.get(3)?.userData.outfitFxGroup;if(!effect)return;OutfitFX.restart(effect);outfitFxPreviewUntil=performance.now()+5000;id('wearState').textContent='正在预览服装的光效与粒子'};
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!id('mirror').hidden)leaveMirror()});
if(model&&avatarSex)restoreWardrobe();

let effectTime=0;
function stepCompanion(dt){
 const effect=installed.get(3)?.userData.outfitFxGroup;
 if(effect)OutfitFX.step(effect,dt,performance.now()<outfitFxPreviewUntil||(!id('mirror').hidden?false:pressed.size>0||!!walkingGoal));
 for(const slot of [103,104]){
   const pet=installed.get(slot)?.children[0],state=pet?.userData.motion;if(!state)continue;
   state.mix.update(dt);state.elapsed+=dt;
   if(state.keys.length>1&&state.elapsed>Math.max(5,state.action.getClip().duration)&&!state.pending){
     state.elapsed=0;state.pending=true;state.idx=(state.idx+1)%state.keys.length;const key=state.keys[state.idx];
     (async()=>{let action=state.actions.get(key);if(!action){const clip=await loadPetAction(pet,key);if(!clip)return;action=state.mix.clipAction(clip);state.actions.set(key,action)}state.action.fadeOut(.22);action.reset().fadeIn(.22).play();state.action=action})().catch(console.warn).finally(()=>state.pending=false)
   }
 }
 const wand=installed.get(101);
 if(wand){
   effectTime+=dt;
   wand.traverse(o=>{
     if(o.userData.nativeEffect)stepNativeEffect(o,dt);
     if(o.userData.wandParticles)OutfitFX.step(o,dt);
     if(o.userData.wandGlow)stepWandGlow(o,dt);
     const track=o.userData.colorTrack;
     if(track&&o.material.emissive){
       const color=effectFrame(track.frames,(effectTime/track.life)%1,[255,255,255,255]);
       o.material.emissive.setRGB(color[1]/255,color[2]/255,color[3]/255);
     }
   });
 }
}
let referencePieces=[];
function cancelReference(){
 if(!referencePieces.length)return;
 const old=referencePieces;referencePieces=[];const saved=outfit();
 for(const item of old)setSlot(item.s,itemMap.get(saved[item.s])).catch(console.warn);
 id('equip').textContent='使用'
}
async function previewReference(){
 const ids=avatarSex==='female'?['10440033','10425001','10436003','10424008']:['10440032','10415001','10416003','10414008'];
 const pieces=ids.map(k=>itemMap.get(k));if(pieces.some(v=>!v))return;
 const first=selectItem(pieces[0]);const token=previewVersion;referencePieces=pieces;
 id('equip').textContent='使用搭配';id('equip').disabled=true;
 try{
   const results=await Promise.all([first,...pieces.slice(1).map(item=>setSlot(item.s,item))]);
   if(token!==previewVersion||!referencePieces.length)return;
   selectionReady=selectionReady&&results.slice(1).every(Boolean);id('equip').disabled=!selectionReady;
   id('wearState').textContent=selectionReady?'试穿中 · 火龙服、狮头帽、单边眼镜、学院围巾':'部分装扮未能试穿'
 }catch{if(token===previewVersion){selectionReady=false;id('equip').disabled=true;id('wearState').textContent='搭配读取失败，请重新试穿'}}
 window.saveMirrorState?.()
}
id('referenceLook').onclick=previewReference;



function addCustomColor(slot,hex){
 if(![18,19,26].includes(slot)||!/^#[0-9a-f]{6}$/i.test(hex))return;
 const key='custom-'+slot+'-'+hex.slice(1);if(itemMap.has(key))return itemMap.get(key);
 const item={id:key,s:slot,n:'自定义'+slots[slot]+' '+hex,i:'',r:2,sex:3,m:'',b:[],g:'',t:[],d:'',tags:[],p:0,color:hex};
 itemMap.set(key,item);wearItems.unshift(item);if(slot!==19)detailAssets.makeup[key]={color:hex};
 return item
}
for(const [slot,hex] of store.get('customColors',[]))addCustomColor(slot,hex);
id('dyeInput').onchange=()=>{const hex=id('dyeInput').value,item=addCustomColor(category,hex);if(!item)return;store.set('customColors',wearItems.filter(r=>r.id.startsWith('custom-')).map(r=>[r.s,r.color]));listItems();selectItem(item)};
