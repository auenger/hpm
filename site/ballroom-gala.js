const ballroomClassicStyles=[
  ['流金时光','10450067','10450068'],['落羽之舞','10450145','10450146'],
  ['宴会风雅','10450610','10450611'],['黑暗之息','10450191','10450192'],
  ['摇曳兰芒','10450076','10450075'],['纯白思念','10450420','10450421'],
  ['不渝之爱','10450250','10450251']
 ];

// Each row pairs the original male and female clothing and hairstyle IDs.
const ballroomGalaStyles = [
 {name:'午夜魅影', male:['10453061','10450065'], female:['10453062','10450066']},
 {name:'雪鸟香颂', male:['10453095','10450095'], female:['10453096','10450096']},
 {name:'回廊拾梦', male:['10453101','10450101'], female:['10453102','10450102']},
 {name:'朦胧灯影', male:['10453103','10450103'], female:['10453104','10450104']},
 {name:'渡鸦迷影', male:['10453109','10450127'], female:['10453110','10450128']},
 {name:'梦境边缘', male:['10453129','10450129'], female:['10453130','10450130']},
 {name:'抒情韵调', male:['10453165','10450165'], female:['10453166','10450166']},
 {name:'喧嚣年代', male:['10453167','10450167'], female:['10453168','10450168']},
 {name:'隐秘星空', male:['10453189','10450189'], female:['10453190','10450190']},
 {name:'青柳濛雨', male:['10453280','10450280'], female:['10453281','10450281']},
 {name:'古老狂想', male:['10453290','10450290'], female:['10453291','10450291']},
 {name:'权力之辉', male:['10453620','10450620'], female:['10453621','10450621']},
 {name:'异界魅影', male:['10453660','10450660'], female:['10453661','10450661']},
 {name:'危夜款待', male:['10453750','10450750'], female:['10453751','10450751']},
 {name:'巳方丙火', male:['10453852','10451017'], female:['10453853','10451018']},
 {name:'浮沫海歌', male:['10453920','10450920'], female:['10453921','104509211']},
 {name:'蔚蓝随想', male:['10453980','10450980'], female:['10453981','10450988']},
 {name:'和光同尘', male:['10453984','10321010'], female:['10453987','10321011']},
 {name:'沉寂湖影', male:['10453990','10450990'], female:['10453991','10450991']},
 {name:'弓吟协奏曲', male:['10454033','10451033'], female:['10454034','10451034']},
 {name:'命运窥视者', male:['10454065','10451067'], female:['10454066','10451068']},
 {name:'星火燎原', male:['10454110','10451086'], female:['10454115','10451089']},
 {name:'夏洛特私语', male:['10454177','10451702'], female:['10454178','10451703']},
 {name:'墨骨金节', male:['10454204','10451097'], female:['10454205','10451098']},
 {name:'浮白之诗', male:['10456013','10451711'], female:['10456014','10451712']},
 {name:'怦然恋曲', male:['10454131','10451105'], female:['10454132','10451106']},
 {name:'暗黑玫瑰', male:['10455686','10450682'], female:['10455687','10450683']},
 {name:'雪绒绵绵', male:['10454119','10451093'], female:['10454120','10451094']},
 {name:'凰吟凤鸣', male:['10454024','10451015'], female:['10454025','10451016']},
 {name:'璀夜鸢尾梦', male:['10454010','10451010'], female:['10454011','10451011']},
 {name:'银白序章', male:['10453300','10450300'], female:['10453301','10450301']},
 {name:'不渝之爱', male:['10453250','10450250'], female:['10453251','10450251']},
 {name:'落羽之舞', male:['10453145','10450145'], female:['10453146','10450146']},
 {name:'幽银夜宴', male:['10454071','10451076'], female:['10454072','10451077']},
 {name:'翎羽赞歌', male:['10454087','10451084'], female:['10454088','10451085']},
 {name:'星辰之渊', male:['10454056','10451063'], female:['10454057','10451064']},
 {name:'高堡孤影', male:['10453260','10450260'], female:['10453261','10450261']},
 {name:'曜石密令', male:['10453270','10450270'], female:['10453271','10450271']},
 {name:'夜幕年代', male:['10453615','10450615'], female:['10453616','10450616']},
 {name:'锦绣繁花', male:['10454179','10450686'], female:['10454180','10450687']},
 {name:'雪羽华章', male:['10455956','10451037'], female:['10455957','10451038']},
 {name:'冰海浮光', male:['10454121','10451095'], female:['10454122','10451096']},
 {name:'宴夜同谋', male:['10453960','10450960'], female:['10453961','104509611']},
 {name:'银星之上', male:['10453195','10450195'], female:['10453196','10450196']},
 {name:'黑暗之息', male:['10453191','10450191'], female:['10453192','10450192']},
 {name:'摇曳兰芒', male:['10453076','10450076'], female:['10453075','10450075']},
 {name:'仲夏瑰夜行', male:['10454031','10451031'], female:['10454032','10451032']},
 {name:'清泉流光', male:['10454143','10451117'], female:['10454144','10451118']},
 {name:'千夜的冥想', male:['10454220','10451109'], female:['10454221','10451110']},
 {name:'天象罗盘', male:['10454067','10451072'], female:['10454068','10451073']},
 {name:'湖畔聆音', male:['10453950','10450950'], female:['10453951','104509511']},
 {name:'海底咏者', male:['10453220','10450220'], female:['10453221','10450221']},
 {name:'宴会风雅', male:['10453610','10450610'], female:['10453611','10450611']},
 {name:'时之沙', male:['10454141','10451115'], female:['10454142','10451116']},
];

// Keep generated rounds so seeking back to a beat restores its original look.
function createGalaOrder(size,previousOpening=-1){
 const order=[];
 function appendRound(){
  const round=Array.from({length:size},(_,index)=>index);
  for(let i=round.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1));
   [round[i],round[j]]=[round[j],round[i]]
  }
  const previousFirst=order.length?order[order.length-size]:previousOpening;
  const last=order.at(-1);
  if(round[0]===previousFirst||round[0]===last){
   const choices=round.filter(value=>value!==previousFirst&&value!==last);
   const swap=round.indexOf(choices[Math.floor(Math.random()*choices.length)]);
   [round[0],round[swap]]=[round[swap],round[0]]
  }
  order.push(...round)
 }
 return slot=>{
  while(slot>=order.length)appendRound();
  return order[slot]
 }
}

// Prepare at most one pair at a time. Rapid seeks update the destination while
// both dancers keep their last complete look until the new pair is ready.
function createGalaWardrobe(actors,onError){
 let wanted=-1,following=-1,pending=null,closed=false;
 const available=index=>actors.every(actor=>actor.hasLook(index));
 async function fill(){
  try{
   while(!closed){
    for(const actor of actors)actor.retainLooks(wanted,following);
    let missing=wanted;
    if(available(wanted)){
     for(const actor of actors)actor.setLook(wanted);
     if(available(following))return;
     missing=following
    }
    await Promise.all(actors.map(actor=>actor.prepareLook(missing)))
   }
  }finally{pending=null}
 }
 return {
  show(current,next){
   if(closed||(current===wanted&&next===following))return pending;
   wanted=current;following=next;
   if(available(current))for(const actor of actors)actor.setLook(current);
   if(!pending){
    pending=Promise.resolve().then(fill);
    pending.catch(error=>{if(!closed){closed=true;onError(error)}})
   }
   return pending
  },
  close(){closed=true}
 }
}
