const byId=id=>document.getElementById(id),viewer=byId('viewer');
function el(tag,text){const node=document.createElement(tag);if(text)node.textContent=text;return node}
let mode=location.hash==='#films'?'films':'cards',type='全部',limit=36;
function render(){
 byId('search').placeholder=mode==='cards'?'搜索卡名、咒语或编号':'搜索影片';
 const q=byId('search').value.trim().toLowerCase(),cards=mode==='cards';byId('types').hidden=!cards;
 document.body.classList.toggle('film-view',!cards);
 document.querySelector('.cover h1').textContent=cards?'魔咒卡册':'影片放映室';
 document.querySelector('.cover p:last-child').textContent=cards?'翻开卡册，再看一眼我们用过的魔咒。':'重温那些留在魔法世界里的片段。';
 const list=cards?spellCards.filter(c=>(type==='全部'||c.type===type)&&[c.name,c.word,c.type,c.id].join(' ').toLowerCase().includes(q)):publicVideos.filter(v=>v.name.toLowerCase().includes(q));
 byId('count').textContent=list.length+(cards?' 张卡牌':' 部影片');byId('grid').replaceChildren(...list.slice(0,limit).map(cards?cardTile:videoTile));byId('more').hidden=list.length<=limit;
 for(const k of ['cards','films'])byId(k).setAttribute('aria-pressed',String(k===mode))
}
function videoTile(v){
 const b=el('button'),art=el('span');b.className='card film-card';art.className='art';if(v.poster){const img=el('img');img.src=v.poster;img.alt='';img.loading='lazy';art.append(img)}else art.append(el('b','▶'));
 b.append(art,el('b',v.name));b.onclick=()=>{const video=el('video');video.controls=true;video.setAttribute('controlslist','nodownload');video.playsInline=true;byId('title').textContent=v.name;if(v.url.startsWith('https://github.com/auenger/hpm/releases/'))byId('media').replaceChildren(el('p','这段影片尚未在本机准备好。'));else{video.src=v.url;byId('media').replaceChildren(video);}byId('path').textContent='';viewer.showModal()};return b
}
for(const label of ['全部','咒语卡','召唤卡','伙伴卡']){const b=el('button',label);b.setAttribute('aria-pressed',String(label===type));b.onclick=()=>{type=label;for(const n of byId('types').children)n.setAttribute('aria-pressed',String(n===b));limit=36;render()};byId('types').append(b)}
for(const k of ['cards','films'])byId(k).onclick=()=>{mode=k;history.replaceState(null,'',k==='films'?'#films':location.pathname);byId('search').value='';byId('search').placeholder=k==='cards'?'搜索卡名、咒语或编号':'搜索影片';limit=36;render()};
byId('close').onclick=()=>viewer.close();viewer.onclose=()=>byId('media').replaceChildren();byId('more').onclick=()=>{limit+=36;render()};byId('search').oninput=()=>{limit=36;render()};render()
