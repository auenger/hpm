const byId = id => document.getElementById(id);
const grid = byId('grid'), viewer = byId('viewer'), query = byId('query');
const groups = ['精选','伙伴与头像','卡牌与回响','剧情与任务','表情','影片与 GIF','全部图像','原始文件',...Object.keys(playerCollections),'配置表','魔咒卡牌'];
const aliases = [
 ['kashandela|cassandra','卡珊德拉'],['dannier|daniel','丹尼尔'],['abigaier|abigail','阿比盖尔'],['luobin|robyn','萝宾'],['ive$|aiwei|ivy','艾薇'],['luodi|lottie','洛蒂'],['halibote|harry','哈利·波特'],['heming|hermione','赫敏'],['dengbuliduo|dumbledore','邓布利多'],['maige|mcgonagall','麦格教授'],['fuleixiongdi','弗雷兄弟'],['kaiwen|kevin','凯文'],['snape|sineipu','斯内普'],['hagrid|haige','海格'],['dobby|duobi','多比'],['cedric|saidelike','塞德里克'],['luna|luna_lovegood','卢娜'],['gelindewo|greenward','格林德沃'],['weisilai|weasley','韦斯莱'],['fischer|colby','弗雷兄弟'],['longbaduo|longbottom|neville','纳威'],['fudimo|voldemort','伏地魔']
].map(([r,v])=>[new RegExp(r),v]);
const selections = ['d2d4a29f','ec53adaa','034819b2','0604e15d','db8b5097','000c7d69'];
const category = path => {
 if (/^image\/(partner_icon|profile_portrait|chat_icon|head)\//.test(path)) return groups[1];
 if (/^image\/(card_pic|skill_card[^/]*|echo)\//.test(path)) return groups[2];
 if (/(diary|quest|task|zhuxian|zhixian|cutscene|main_line|mission)/.test(path)) return groups[3];
 if (/(emotion|biaoqing)/.test(path)) return groups[4];
 return '图像';
};
function describe(item) {
 const [path,preview] = item, stem = path.split('/').pop().replace(/\.[^.]+$/,'');
 const alias = aliases.find(([re])=>re.test(path.replace(/\.[^.]+$/,'')))?.[1] || '';
 const field = category(path);
 const prefix = path.includes('partner_icon/')?'伙伴头像':path.includes('/loading/')?'场景插画':field;
 const itemNames = (window.itemLabels[path]||[]).map(x=>x[0]);
 let label = alias ? alias+' · '+prefix : stem;
 const story = /story_(zhixian|zhuxian)_(\d+)/.exec(stem);
 if (story) label = (story[1]==='zhuxian'?'主线':'支线')+'故事 · '+story[2];
 if (path.startsWith('image/partner_icon/')&&!alias) label='伙伴头像 · '+stem.split('_').pop();
 if(itemNames.length)label=itemNames[0];
 if(preview.startsWith('animated/')){
  const names={ron_baolingshi:'罗恩 · 抱零食',ketangsikao:'凯文 · 课堂思考',hghlcx:'哈利 · 乘车',yuechishou01:'月痴兽',guzhang:'鼓掌',chuishao:'吹哨',daxiao:'大笑',buxing:'不行'};
  const seq=path.split('/').slice(-2)[0];label=(names[seq]||seq)+' · '+stem;
 }
 return {item,label,field,search:(itemNames.join(' ')+alias+path+' '+label).toLowerCase(),id:preview.split('/').pop().split('.')[0]};
}
const assets = [...new Map(window.collection.concat(window.updates||[]).map(a=>[a[0],a])).values(),...window.sprites,...window.animated].map(describe);
const films = window.animated.concat(window.films,window.extraFilms||[],window.effects).map(describe);
const featured = [...selections.map(id=>assets.find(a=>a.id===id)),...assets.filter(a=>a.item[0].startsWith('image/partner_icon/')).sort((a,b)=>a.label.localeCompare(b.label,'zh'))].filter(Boolean);
let section = groups[0], matching=[], offset=0, filesReady;
function el(tag,text){const n=document.createElement(tag);if(text)n.textContent=text;return n}
function link(text,path){const a=el('a',text);a.href=path;a.download=path.split('/').pop();return a}
function openAsset(a){
 const [path,url,original,w,h]=a.item;
 const video=url.endsWith('.mp4'), node=el(video?'video':'img');
 if(video){node.controls=true;node.autoplay=true}else node.alt=a.label;
 node.src=url;byId('media').replaceChildren(node);byId('title').textContent=a.label;
 byId('path').textContent=path+(w?' · '+w+' × '+h:'');
 byId('downloads').replaceChildren(link(video?'保存影片':'保存图像',url));
 if(original!==url) byId('downloads').append(link(original.endsWith('.mp4')?'保存来源影片':url.startsWith('animated/')?'骨骼与动作':'保存原素材',original));
 if(url.startsWith('animated/')){
  const atlas=original.replace(/\.json$/,'.atlas'),texture=original.replace(/\.json$/,'.astc');byId('downloads').append(link('图集坐标',atlas),link('原始贴图',texture));
 }
 const ids=window.itemLabels[path]||[];
 if(ids.length){const first=ids[0];byId('path').append(document.createTextNode(' · 配置 '+first[1]+' #'+first[2]));const a=el('a','查看配置表');a.href='config.html?table='+first[1]+'&id='+first[2];a.target='_blank';byId('downloads').append(a)}
 const related=window.itemLinks[path]||[];
 for(const [name,table,key] of related.slice(0,12)){const a=el('a',name+' · '+table+' #'+key);a.href='config.html?table='+table+'&id='+key;a.target='_blank';byId('downloads').append(a)}
 viewer.showModal();
}
viewer.querySelector('button').onclick=()=>viewer.close();
viewer.onclose=()=>byId('media').replaceChildren();
viewer.onclick=e=>{if(e.target===viewer)viewer.close()};
function appendPage(){
 if(section==='配置表'){
  for(const [name,path,n] of matching.slice(offset,offset+48)){
   const row=el('a',name);row.className='docrow';row.href='config.html?table='+name;row.target='_blank';row.append(el('small',configKind(name)+' · '+n+' 条 · JSON'));grid.append(row);
  }
  offset+=48;byId('more').hidden=offset>=matching.length;return;
 }
 const files=section===groups[7];
 for(const a of matching.slice(offset,offset+48)){
  if(section==='魔咒卡牌'){grid.append(cardTile(a));continue}
  if(files){const row=link(a,'originals/'+a);row.className='docrow';grid.append(row);continue}
  const card=el('button'), art=el('span'), image=el('img');
  card.className='card';art.className='art';image.alt='';image.loading='lazy';image.src=a.item[5]||a.item[1];
  const meta=a.item[0].split('/').slice(0,-1).join(' / ')||a.item[1].split('.').pop().toUpperCase();
  art.append(image);card.append(art,el('b',a.label),el('small',meta));card.onclick=()=>openAsset(a);grid.append(card);
 }
 offset+=48;byId('more').hidden=offset>=matching.length;
}
async function render(){
 const files=section===groups[7], q=query.value.toLowerCase().trim();byId('subfilter').hidden=!files;grid.className=files||section==='配置表'?'files':'grid';grid.replaceChildren();
 for(const b of byId('tabs').children)b.setAttribute('aria-pressed',String(b.textContent===section));
 if(files && !window.originalPaths){
  byId('count').textContent='正在读取原始文件索引…';byId('more').hidden=true;
  filesReady ||= new Promise((ok,fail)=>{const s=el('script');s.src='originals.js';s.onload=ok;s.onerror=fail;document.head.append(s)});
  try{await filesReady}catch{byId('count').textContent='无法读取 originals.js 索引。';return}
  if(section===groups[7])render();return;
 }
 let pool=files?window.originalPaths:section===groups[0]?(q?assets.concat(films.filter(a=>!a.item[1].startsWith('animated/'))):featured):section===groups[5]?films:section===groups[6]?assets:assets.filter(a=>a.field===section);
 if(section==='配置表')pool=window.tables;
 if(section==='魔咒卡牌')pool=window.spellCards;
 if(playerCollections[section])pool=assets.filter(a=>playerCollections[section].test(a.search));
 if(files){const filter=byId('subset').value;
  if(['partner','character','canon'].includes(filter))pool=pool.filter(p=>p.startsWith('model/'+filter+'/'));
  if(playerCollections[filter])pool=pool.filter(p=>playerCollections[filter].test(p));
  if(filter==='tasks')pool=pool.filter(p=>/(quest|task|mission|cutscene|diary|zhuxian|zhixian|juqing|story)/i.test(p));
  if(filter==='animation')pool=pool.filter(p=>/\.(animation|rawanimation|skeleton|ags|anim|mont)$/.test(p));
 }
 matching=q?pool.filter(a=>section==='魔咒卡牌'?[a.name,a.id,a.type,a.word].join(' ').toLowerCase().includes(q):section==='配置表'?(a[0]+configKind(a[0])).includes(q):files?(a+' '+(aliases.find(([re])=>re.test(a.replace(/\.[^.]+$/,'')))?.[1]||'')).toLowerCase().includes(q):a.search.includes(q)):pool;
 byId('count').textContent=matching.length?matching.length.toLocaleString()+(section==='魔咒卡牌'?' 张卡牌':' 件')+(files?' · 点击文件名可保存原素材':''):'没有找到匹配的素材';
 offset=0;appendPage();
}
for(const group of [groups[0],'魔咒卡牌',groups[1],...Object.keys(playerCollections),...groups.slice(2,8),'配置表']){const b=el('button',group);b.onclick=()=>{section=group;render()};byId('tabs').append(b)}
byId('subset').onchange=render;const requested=new URLSearchParams(location.search).get('group');if(groups.includes(requested))section=requested;query.oninput=render;byId('more').onclick=appendPage;render();
