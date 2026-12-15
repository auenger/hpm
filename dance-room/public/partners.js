// Actor slots stay in choreography order, even when both dancers use the same rig.
function createDancePartners({leadSex, interval, classicLooks, galaLooks, preparePart, reload, onError}){
 const $=id=>document.getElementById(id);
 const roles=['lead','follow'];
 const stored=ballroomStored('ballroom.partners',[]);
 const oldDress=ballroomGalaStyles.find(style=>style.name===ballroomStored('ballroom.pairDress',''));
 const dancers=roles.map((role,index)=>{
  const saved=stored?.[index]||{};
  const fallback=index===0?leadSex:(leadSex==='male'?'female':'male');
  const sex=['male','female'].includes(saved.sex)?saved.sex:fallback;
  const outfits={male:oldDress?.male[0]||'',female:oldDress?.female[0]||'',...saved.outfits};
  // Older saves also persisted the implicit random default on role changes.
  const mode=saved.autoEnabled&&['classic','gala'].includes(saved.mode)?saved.mode:'off';
  return {sex,outfits,hair:{male:'',female:'',...saved.hair},mode,order:createGalaOrder(ballroomGalaStyles.length),wardrobe:null}
 });
 const dresses={male:[],female:[]},hairstyles={male:[],female:[]};
 let enabled=false;
 let wardrobeReady;
 function prepareWardrobe(){
  if(wardrobeReady)return wardrobeReady;

  const scripts=$('wardrobeScripts').content.querySelectorAll('script');
  wardrobeReady=Promise.all(Array.from(scripts,source=>new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.async=false;script.src=source.getAttribute('src');script.onload=resolve;
   script.onerror=()=>reject(Error('衣柜读取失败，请重新进入舞厅'));
   document.head.append(script)
  }))).then(()=>{
   for(const [sex,gender] of [['male',1],['female',2]]){
    // Only list hairstyles included by the static dance build.
    const ids=new Set([...ballroomGalaStyles.map(s=>s[sex][1]),...ballroomClassicStyles.map(s=>s[gender])]);
    hairstyles[sex]=wearItems.filter(item=>ids.has(item.id)&&item.s===1&&item.sex===gender&&item.m)
     .sort((a,b)=>a.n.localeCompare(b.n,'zh-CN'));
    dresses[sex]=wearItems.filter(item=>item.s===3&&item.sex===gender&&item.m&&outfitBodies[item.g])
     .sort((a,b)=>a.n.localeCompare(b.n,'zh-CN'));
   }
   roles.forEach((role,i)=>sync(i))
  });
  return wardrobeReady
 }
 function save(){
  ballroomSave('ballroom.partners',dancers.map(({sex,outfits,hair,mode})=>({sex,outfits,hair,mode,autoEnabled:mode!=='off'})))
 }
 function sync(index){
  const role=roles[index],dancer=dancers[index],dress=$(role+'Dress');
  $('pairType').value=dancers.map(d=>d.sex).join('-');$(role+'Auto').value=dancer.mode;
  const hair=$(role+'Hair');
  hair.replaceChildren(new Option('随礼服搭配',''),...hairstyles[dancer.sex].map(item=>new Option(item.n,item.id)));
  hair.value=dancer.hair[dancer.sex];
  hair.disabled=!enabled||!hairstyles[dancer.sex].length||dancer.mode!=='off';
  dress.disabled=!enabled||!dresses[dancer.sex].length;
  dress.replaceChildren(new Option('学院校服',''),...dresses[dancer.sex].map(item=>new Option(item.n,item.id)));
  dress.value=dancer.outfits[dancer.sex];
  if(dancer.mode!=='off'){const auto=new Option('自动换装中，可选定服装','auto');auto.disabled=true;dress.prepend(auto);dress.value='auto'}
  $(role+'Name').textContent=dancer.sex==='male'?'男巫师':'女巫师'
 }
 $('pairType').onchange=event=>{
  const pair=event.target.value.split('-');
  const changed=[];
  dancers.forEach((d,i)=>{if(d.sex!==pair[i]){d.sex=pair[i];changed.push(i)}});
  roles.forEach((role,i)=>sync(i));save();
  if(changed.length)reload(changed.length===1?changed[0]:undefined).catch(onError)
 };
 roles.forEach((role,i)=>{
  sync(i);
  $(role+'Hair').onchange=event=>{
   const dancer=dancers[i];dancer.hair[dancer.sex]=event.target.value;
   save();reload(i).catch(onError)
  };
  $(role+'Dress').onchange=event=>{
   const dancer=dancers[i];dancer.outfits[dancer.sex]=event.target.value;dancer.mode='off';
   sync(i);save();reload(i).catch(onError)
  };
  $(role+'Auto').onchange=event=>{dancers[i].mode=event.target.value;sync(i);save();reload(i).catch(onError)}
 });
 function slot(dancer,time){
  const n=Math.floor(time/interval());
  return dancer.mode==='classic'?n%classicCount:dancer.order(n)
 }
 const classicCount=ballroomClassicStyles.length;
 return {
  prepareWardrobe,
  get sexes(){return dancers.map(d=>d.sex)},
  get automatic(){return dancers.some(d=>d.mode!=='off')},
  setEnabled(value){
   enabled=value;$('pairType').disabled=!enabled;
   roles.forEach((role,i)=>{
    const {sex,mode}=dancers[i];
    $(role+'Auto').disabled=!enabled;
    $(role+'Dress').disabled=!enabled||!dresses[sex].length;
    $(role+'Hair').disabled=!enabled||!hairstyles[sex].length||mode!=='off'
   })
  },
  swap(){dancers.reverse();roles.forEach((role,i)=>sync(i));save()},
  async load(i,time){
   const dancer=dancers[i],{sex,mode}=dancer,id=dancer.outfits[sex];
   dancer.wardrobe?.close();dancer.wardrobe=null;
   if(mode==='off'&&!id&&!dancer.hair[sex])return createBallroomAvatar(sex,false,{baseOnly:true});
   await prepareWardrobe();
   const suit=ballroomGalaStyles.find(style=>style[sex][0]===id);
   const hair=dancer.hair[sex]||suit?.[sex][1];
   const outfit={...(id?{3:id}:{}),...(hair?{1:hair}:{})};
   const looks=mode==='off'?null:mode==='classic'?classicLooks(sex):galaLooks(sex);
   const actor=await createBallroomAvatar(sex,false,{outfit,looks,firstLook:looks?slot(dancer,time):0,streamLooks:true,preparePart});
   dancer.wardrobe=looks?createGalaWardrobe([actor],onError):null;
   return actor
  },
  pose(time){
   for(const dancer of dancers)if(dancer.wardrobe){
    const n=Math.floor(time/interval());
    const current=slot(dancer,time),next=dancer.mode==='classic'?(current+1)%classicCount:dancer.order(n+1);
    dancer.wardrobe.show(current,next)
   }
  }
 }
}
