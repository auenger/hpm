// Card rows reference only locally available media.
function cardTile(card) {
 const button=el('button'),art=el('span'),cover=card.media.find(m=>m[0]==='图片');
 button.className='card spell-card';art.className='art';
 if(cover){const img=el('img');img.loading='lazy';img.alt='';img.src=cover[2];art.append(img)}
 button.append(art,el('b',card.name),el('small',card.type+' · '+card.media.length+' 份素材'));
 button.onclick=()=>openSpellCard(card);
 return button
}
function openSpellCard(card) {
 byId('title').textContent=card.name;
 const stage=el('div'),picker=el('div');picker.className='spell-picker';stage.className='spell-stage';
 byId('media').replaceChildren(stage,picker);
 const buttons=[];
 function choose(index){
   const [kind,title,url]=card.media[index];
   stage.classList.toggle('portrait-media',kind==='图片'&&title==='卡面');
   stage.querySelector('video')?.pause();
   const node=el(kind==='视频'?'video':'img');
   if(kind==='视频'){node.controls=true;node.setAttribute('controlslist','nodownload');node.playsInline=true;node.preload='metadata'}else node.alt=card.name+' · '+title;
   if(url.startsWith('https://github.com/auenger/hpm/releases/'))stage.replaceChildren(el('p','这段影片尚未在本机准备好。'));
   else{node.src=url;stage.replaceChildren(node);}
   byId('path').textContent=[card.type,card.word,'#'+card.id,title].filter(Boolean).join(' · ');
   buttons.forEach(([i,b])=>b.setAttribute('aria-pressed',String(i===index)))
 }
 for(const kind of ['图片','GIF','视频']){
   const list=el('div');
   card.media.forEach(([type,title],i)=>{
     if(type!==kind)return;
     const b=el('button',title);b.onclick=()=>choose(i);list.append(b);buttons.push([i,b])
   });
   if(list.childElementCount){const row=el('section');row.append(el('h4',kind),list);picker.append(row)}
 }
 if(card.media.length)choose(0);
 else{stage.textContent='这张卡暂未匹配到本地素材';byId('path').textContent=card.type}
 viewer.showModal()
}
