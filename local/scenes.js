const id = key => document.getElementById(key);
const node = (tag, value) => {const el=document.createElement(tag);if(value)el.textContent=value;return el;};
const {counts,venues,rows,exhibitStats}=await fetch('local/scene-archive.json').then(response=>{if(!response.ok)throw Error('场景档案未准备');return response.json()});
const worlds=await fetch('local/exploration-worlds.json').then(response=>{if(!response.ok)throw Error('探索地图未准备');return response.json()});
const destinations=await fetch('local/native-locations.json').then(r=>r.json());
const nativePaths=new Map(destinations.map(p=>['scene/'+p.source+'.scn',p]));
const destinationURL=p=>'/local/castle.html?location='+encodeURIComponent(p.id);
id('nativeCards').replaceChildren(...destinations.map(p=>{
 const card=node('a');card.className='scene-venue card';card.href=destinationURL(p);
 const art=node('span');art.className='art';const image=new Image();image.src='/local/world-previews/'+p.id+'.webp';image.alt='';image.loading='lazy';art.append(image);
 card.append(art,node('b',p.title));return card;
}));
const stats=[['自由探索世界',worlds.length],['本地 SCN 文件',counts.local],['配置场景路径',counts.configured],['已归档配置场景',counts.configuredPresent],['批量素材展台',exhibitStats?.ready||0],['可跳舞的舞池',venues.length+2],['配置引用待补齐',counts.missing]];
id('sceneSummary').replaceChildren(...stats.map(([title,count])=>{const box=node('div');box.append(node('strong',count.toLocaleString('zh-CN')),node('span',title));return box;}));
id('sceneWorlds').replaceChildren(...worlds.map(world=>{
 const card=node('article');card.className='scene-venue card world-card';const art=node('span');art.className='art';const img=new Image();img.src=world.preview;img.alt=world.title+'实际场景预览';img.loading='lazy';art.append(img);
 const info=node('div');info.className='world-info';info.append(node('small',world.category),node('b',world.title),node('p',world.description),node('small',world.places.length+' 个探索地点 · 支持路线导航'));
 const actions=node('div');actions.className='venue-actions';const link=node('a','进入世界 →');link.href='scene-tour.html?world='+encodeURIComponent(world.id);actions.append(link);card.append(art,info,actions);return card
}));
const available=[{id:'wuhui_01',title:'经典舞厅'},{id:'wuhui_xingkong',title:'星空舞厅'},...venues];
function renderVenues(){const q=id('venueQuery').value.trim().toLowerCase();id('sceneVenues').replaceChildren(...available.filter(venue=>[venue.title,venue.category,venue.sourceFolder,venue.description].join(' ').toLowerCase().includes(q)).map(venue=>{const card=node('article');card.className='scene-venue card';const art=node('span');art.className='art';const img=new Image();img.alt='';img.loading='lazy';img.src=venue.preview||'local/venue-previews/'+venue.id+'.webp';img.onerror=()=>{img.onerror=null;img.src='ballroom/preview.webp'};art.append(img);const actions=node('div');actions.className='venue-actions';const dance=node('a','进入舞池');dance.href='ballroom.html?scene='+encodeURIComponent(venue.id);const tour=node('a','巫师漫游');tour.href='scene-tour.html?scene='+encodeURIComponent(venue.id);actions.append(dance,tour);card.append(art,node('b',venue.title),node('small',[venue.category,venue.description||'现有舞会场景 · 直接进入'].filter(Boolean).join(' · ')),actions);return card;}));}
id('venueQuery').oninput=renderVenues;renderVenues();
const filters=[['configured','配置场景'],['present','本地已归档'],['ready','已可进入'],['exhibit','素材漫游展台'],['candidate','大型场景候选'],['pending','已尝试但未就绪'],['missing','配置引用待补齐'],['auxiliary','附属场景'],['all','全部文件']];
const castleTimes = new Map([
 ['scene/huogewozi/huogewozi.scn', 'day'],
 ['scene/huogewozi_heiye/huogewozi_heiye.scn', 'night'],
]);
let filter='configured',limit=60;
const match=(row)=>filter==='configured'?row.ids.length:filter==='present'?row.present:filter==='ready'?nativePaths.has(row.path)||castleTimes.has(row.path)||row.dance||row.dorm||row.exhibit?.status==='ready':filter==='exhibit'?row.exhibit?.status==='ready':filter==='pending'?row.exhibit?.status==='unavailable':filter==='candidate'?row.present&&!row.dance&&!row.dorm&&row.modelNodes>=70&&row.placementSpan?.every(n=>n>110):filter==='missing'?!row.present:filter==='auxiliary'?!row.ids.length: true;
function render(){
 const q=id('sceneQuery').value.trim().toLowerCase();const list=rows.filter(row=>match(row)&&(!q||[nativePaths.get(row.path)?.title,row.title,row.path,...row.names,...row.ids].join(' ').toLowerCase().includes(q)));
 if(filter==='candidate')list.sort((a,b)=>b.modelNodes-a.modelNodes);
 id('sceneCount').textContent=`${list.length.toLocaleString('zh-CN')} 个匹配路径 · `+(filter==='candidate'?'按原始模型布置跨度和节点数筛选，尚未验证可漫游面积':'文件存在不代表模型已经转换');
 id('sceneRows').replaceChildren(...list.slice(0,limit).map(row=>{
  const entry=node('article');entry.className='scene-row';const copy=node('div');copy.append(node('h3',row.title),node('code',row.path));
  if(row.ids.length)copy.append(node('small','配置 ID：'+row.ids.slice(0,8).join(' · ')+(row.ids.length>8?' …':'')));
  if(row.modelNodes)copy.append(node('small',`模型节点 ${row.modelNodes}`+(row.placementSpan?` · 布置跨度 ${row.placementSpan.join(' × ')}`:'')));
  if(row.exhibit?.status==='ready')copy.append(node('small',`新布局展台：${row.exhibit.props} 件经过检查的独立原件`));
  else if(row.exhibit?.reason)copy.append(node('small',row.exhibit.reason));
  const status=node('span',nativePaths.has(row.path)||castleTimes.has(row.path)||row.dance||row.dorm?'已接入三维':row.exhibit?.status==='ready'?'素材展台已就绪':row.exhibit?'尝试后未就绪':row.present?'本地原件':row.manifestListed?'仅有清单记录':'仅配置引用');status.className='scene-status '+(!row.present||row.exhibit?.status==='unavailable'?'missing':'');
  const actions=node('div');actions.className='scene-actions';actions.append(status);
  if(nativePaths.has(row.path)){const p=nativePaths.get(row.path),link=node('a','进入'+p.title+' →');link.href=destinationURL(p);actions.append(link)}
  if(castleTimes.has(row.path)){
   const link=node('a','进入城堡全景 →');link.href='/local/castle.html?time='+castleTimes.get(row.path);actions.append(link);
  }
  if(row.dance){const link=node('a','进入舞池 →');link.href='ballroom.html?scene='+encodeURIComponent(row.dance);const tour=node('a','巫师漫游 →');tour.href='scene-tour.html?scene='+encodeURIComponent(row.dance);actions.append(link,tour)}else if(row.dorm){const link=node('a','进入寝室 →');link.href='dorm.html';actions.append(link)}
  if(row.exhibit?.status==='ready'){const link=node('a','素材漫游 →');link.href='scene-tour.html?exhibit='+encodeURIComponent(row.exhibit.id);actions.append(link)}
  if(row.pavilion){const link=node('a','主题舞池 →');link.href='ballroom.html?scene='+encodeURIComponent(row.pavilion);actions.append(link)}
  entry.append(copy,actions);return entry;
 }));
 id('sceneMore').hidden=limit>=list.length;
 for(const button of id('sceneFilters').children)button.setAttribute('aria-pressed',String(button.dataset.filter===filter));
}
for(const [key,label] of filters){const button=node('button',label);button.dataset.filter=key;button.onclick=()=>{filter=key;limit=60;render()};id('sceneFilters').append(button)}
id('sceneQuery').oninput=()=>{limit=60;render()};id('sceneMore').onclick=()=>{limit+=60;render()};render();
