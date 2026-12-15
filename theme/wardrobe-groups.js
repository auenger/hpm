let wardrobeGroup='',faceFamilyFilter='';
function wardrobeGrouping(items){
 const holder=id('wardGroups'),family=id('faceFamilies');holder.replaceChildren();
 if(category===3&&window.OutfitFX){holder.hidden=false;family.hidden=true;const options=['全部','特效服装'];if(!options.includes(wardrobeGroup))wardrobeGroup='全部';for(const name of options){const button=document.createElement('button');button.textContent=name;button.setAttribute('aria-pressed',String(name===wardrobeGroup));button.onclick=()=>{wardrobeGroup=name;listItems()};holder.append(button)}return wardrobeGroup==='特效服装'?items.filter(item=>OutfitFX.info(item.id)):items}
 const field=category===1?'hairClass':category===2?'faceClass':null;
 holder.hidden=!field;family.hidden=category!==2;
 if(!field)return items;
 const names=['全部',...new Set(items.map(i=>i[field]).filter(Boolean))];
 if(!names.includes(wardrobeGroup))wardrobeGroup='全部';
 for(const name of names){const button=document.createElement('button');button.textContent=name;button.setAttribute('aria-pressed',String(name===wardrobeGroup));button.onclick=()=>{wardrobeGroup=name;faceFamilyFilter='';listItems()};holder.append(button)}
 if(wardrobeGroup!=='全部')items=items.filter(i=>i[field]===wardrobeGroup);
 if(category===2){
  const families=new Map();for(const item of items)if(item.faceFamily&&!families.has(item.faceFamily))families.set(item.faceFamily,item.n.replace(/[·・].*$/,''));
  if(!families.has(faceFamilyFilter))faceFamilyFilter='';
  family.replaceChildren(new Option('全部面容系列',''),...[...families].map(([value,name])=>new Option(name,value)));
  family.value=faceFamilyFilter;family.onchange=()=>{faceFamilyFilter=family.value;listItems()};
  if(faceFamilyFilter)items=items.filter(i=>i.faceFamily===faceFamilyFilter)
 }
 // The original color_hair table links recolors to a hairstyle, rather than separate styles.
 if(category===1&&wardrobeGroup!=='染色款'&&!id('wardSearch').value.trim())items=items.filter(i=>!i.hairParent||!items.some(parent=>parent.id===i.hairParent));
 return items
}
function showHairVariants(item){
 const panel=id('hairVariants');panel.replaceChildren();panel.hidden=true;
 if(item.s!==1)return;
 const keys=window.faceRuntime?.hairGroups[item.hairParent||item.id]||[];
 const variants=keys.map(k=>itemMap.get(k)).filter(Boolean);if(variants.length<2)return;
 panel.hidden=false;const label=document.createElement('span');label.textContent='同款配色';panel.append(label);
 for(const variant of variants){const button=document.createElement('button');button.title=variant.n;button.setAttribute('aria-label',variant.n);button.setAttribute('aria-pressed',String(variant.id===item.id));const img=new Image();img.src=variant.i;img.alt='';button.append(img);button.onclick=()=>selectItem(variant);panel.append(button)}
}
