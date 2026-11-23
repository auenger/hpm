const houseTrigger=id('houseTrigger'),houseOptions=id('houseOptions');
function closeHousePicker(focus=false){houseOptions.hidden=true;houseTrigger.setAttribute('aria-expanded','false');if(focus)houseTrigger.focus()}
function syncHousePicker(){
 const selected=id('house').value;
 id('houseLabel').textContent=houses[selected]+'寝室';id('houseCrest').src='theme/house-icons/'+selected+'.webp';
 for(const option of houseOptions.children){const active=option.dataset.house===selected;option.setAttribute('aria-selected',String(active));option.tabIndex=active?0:-1}
}
for(const [value,label] of Object.entries(houses)){
 const option=document.createElement('button');option.type='button';option.role='option';option.dataset.house=value;
 const img=new Image();img.src='theme/house-icons/'+value+'.webp';img.alt='';
 const text=document.createElement('span');text.textContent=label+'寝室';
 const mark=document.createElement('span');mark.className='houseCheck';mark.textContent='✓';mark.setAttribute('aria-hidden','true');
 option.append(img,text,mark);option.onclick=()=>{closeHousePicker(true);if(id('house').value!==value)selectRoom(value);syncHousePicker()};houseOptions.append(option)
}
function openHousePicker(){houseOptions.hidden=false;houseTrigger.setAttribute('aria-expanded','true');houseOptions.querySelector('[aria-selected="true"]')?.focus()}
houseTrigger.onclick=()=>houseOptions.hidden?openHousePicker():closeHousePicker();
id('housePicker').addEventListener('keydown',event=>{
 if(event.key==='Escape'){event.stopPropagation();closeHousePicker(true);return}
 if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
 event.preventDefault();event.stopPropagation();
 if(houseOptions.hidden){openHousePicker();return}
 const options=[...houseOptions.children],current=options.indexOf(document.activeElement);
 const next=event.key==='Home'?0:event.key==='End'?options.length-1:(current+(event.key==='ArrowDown'?1:-1)+options.length)%options.length;options[next].focus()
});
document.addEventListener('pointerdown',event=>{if(!id('housePicker').contains(event.target))closeHousePicker()});
id('housePicker').addEventListener('focusout',event=>{if(!id('housePicker').contains(event.relatedTarget))closeHousePicker()});
syncHousePicker();
