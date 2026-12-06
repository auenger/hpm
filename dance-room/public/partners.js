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
  const mode=['off','classic','gala'].includes(saved.mode)?saved.mode:'gala';
  return {sex,outfits,mode,order:createGalaOrder(ballroomGalaStyles.length),wardrobe:null}
 });
 const dresses={};
 for(const [sex,gender] of [['male',1],['female',2]]){
  dresses[sex]=wearItems.filter(item=>item.s===3&&item.sex===gender&&item.m&&outfitBodies[item.g])
   .sort((a,b)=>a.n.localeCompare(b.n,'zh-CN'));
 }
 function save(){
  ballroomSave('ballroom.partners',dancers.map(({sex,outfits,mode})=>({sex,outfits,mode})))
 }
 function sync(index){
  const role=roles[index],dancer=dancers[index],dress=$(role+'Dress');
  $(role+'Sex').value=dancer.sex;$(role+'Auto').value=dancer.mode;
  dress.replaceChildren(new Option('学院校服',''),...dresses[dancer.sex].map(item=>new Option(item.n,item.id)));
  dress.value=dancer.outfits[dancer.sex];
  if(dancer.mode!=='off'){const auto=new Option('自动换装中，可选定服装','auto');auto.disabled=true;dress.prepend(auto);dress.value='auto'}
  $(role+'Name').textContent=dancer.sex==='male'?'男巫师':'女巫师'
 }
 roles.forEach((role,i)=>{
  sync(i);
  $(role+'Sex').onchange=event=>{dancers[i].sex=event.target.value;sync(i);save();reload(i).catch(onError)};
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
 const classicCount=classicLooks('male').length;
 return {
  get automatic(){return dancers.some(d=>d.mode!=='off')},
  setEnabled(enabled){for(const role of roles)for(const suffix of ['Sex','Dress','Auto'])$(role+suffix).disabled=!enabled},
  swap(){dancers.reverse();roles.forEach((role,i)=>sync(i));save()},
  async load(i,time){
   const dancer=dancers[i],{sex,mode}=dancer,id=dancer.outfits[sex];
   dancer.wardrobe?.close();dancer.wardrobe=null;
   const suit=ballroomGalaStyles.find(style=>style[sex][0]===id);
   const outfit=id?{3:id,...(suit?{1:suit[sex][1]}:{})}:undefined;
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
