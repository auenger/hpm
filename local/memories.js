const id = key => document.getElementById(key);
const groups = ['表情与GIF','音乐','舞会回忆','伙伴与头像','剧情与任务','场景插画','影片','全部'];
const musicFilters = [['all','全部音乐'],['room','巫师空间原声'],['dance','舞会原声']];
const mediaFilters = ['全部','GIF','图片','音乐','视频'];
const legacy = {'表情':'表情与GIF','影片与 GIF':'表情与GIF','动画与GIF':'表情与GIF','精选':'全部','全部图像':'全部'};
const params = new URLSearchParams(location.search);
let group = legacy[params.get('group')] || params.get('group') || '表情与GIF';
if (!groups.includes(group)) group = '表情与GIF';
let kind = '全部', musicFilter = musicFilters.some(([key])=>key===params.get('music')) ? params.get('music') : 'all';
let limit = 48, catalog = [], matching = [], selected = -1;
id('memorySearch').value = params.get('q') || '';
const node = (tag, text) => { const el = document.createElement(tag); if (text) el.textContent = text; return el; };
const duration = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2,'0');
function render() {
  const query = id('memorySearch').value.trim().toLowerCase();
  const isMusic = group === '音乐';
  matching = catalog.filter(item => (isMusic
    ? item.kind === '音乐' && (musicFilter === 'all' || (musicFilter === 'room' ? item.group === '巫师空间原声' : item.group === '舞会回忆'))
    : (group === '全部' || item.group === group) && (kind === '全部' || item.kind === kind)) &&
    (!query || [item.title,item.source,item.group,...(item.tags || []),...(item.aliases || [])].join(' ').toLowerCase().includes(query)));
  const priority = group === '舞会回忆' ? {音乐:0,视频:1,GIF:2,图片:3} : {GIF:0,图片:1,音乐:2,视频:3};
  matching.sort((a,b)=>isMusic ? Number(b.group==='巫师空间原声')-Number(a.group==='巫师空间原声') : priority[a.kind]-priority[b.kind]);
  document.body.classList.toggle('music-view',isMusic);
  id('recordIntro').hidden=!isMusic;
  id('memoryGrid').classList.toggle('music-grid',isMusic);
  id('memoryCount').textContent = matching.length ? matching.length.toLocaleString('zh-CN') + (isMusic ? ' 首音乐 · 点击唱片聆听' : ' 件回忆 · 点击即可预览') : '没有找到匹配的素材，可以试试其他分类或关键词。';
  id('memoryGrid').replaceChildren(...matching.slice(0,isMusic ? matching.length : limit).map(tile));
  id('memoryMore').hidden = isMusic || matching.length <= limit;
  for (const el of id('memoryTabs').children) el.setAttribute('aria-pressed', String(el.textContent === group));
  renderFilters(isMusic);
  const url = new URL(location.href); url.searchParams.set('group',group);
  if (isMusic && musicFilter !== 'all') url.searchParams.set('music',musicFilter); else url.searchParams.delete('music');
  if (query) url.searchParams.set('q',query); else url.searchParams.delete('q');
  history.replaceState(null,'',url);
}
function renderFilters(isMusic) {
  const list = id('memoryTypes');
  list.setAttribute('aria-label',isMusic ? '音乐分类' : '媒体类型');
  const options = isMusic ? musicFilters : mediaFilters.map(title=>[title,title]);
  // Keep the controls mounted while typing or changing a filter, preserving keyboard focus.
  if (list.dataset.mode !== String(isMusic)) {
    list.dataset.mode = String(isMusic);
    list.replaceChildren(...options.map(([key,title])=>{
      const button=node('button',title);button.dataset.filter=key;
      button.onclick=()=>{if(isMusic)musicFilter=key;else kind=key;limit=48;render()};return button;
    }));
  }
  for (const el of list.children) el.setAttribute('aria-pressed',String(el.dataset.filter===(isMusic?musicFilter:kind)));
}
function recordArt(item) {
  const art=node('span');art.className='record-art';
  if (item.disk) {const disk=new Image();disk.src=item.disk;disk.alt='';disk.loading='lazy';disk.className='record-disc';art.append(disk);}
  if (item.poster) {const sleeve=new Image();sleeve.src=item.poster;sleeve.alt='';sleeve.loading='lazy';sleeve.className='record-sleeve';art.append(sleeve);}
  else art.append(node('span','♫'));
  return art;
}
function tile(item, index) {
  const button = node('button'); button.className = 'card memory-card'; button.setAttribute('aria-label',item.title + ' · ' + item.kind);
  if (item.kind==='视频') button.classList.add('film-card');
  const art = node('span'); art.className = 'art';
  if (item.kind === '音乐') {button.classList.add('record-card');art.append(recordArt(item));}
  else if (item.poster) { const image = new Image(); image.alt = ''; image.loading = 'lazy'; image.src = item.poster; art.append(image); }
  else { const symbol=node('span',item.kind === '音乐' ? '♫' : '▶'); symbol.className='media-symbol'; art.append(symbol); }
  const badge=node('span',item.kind);badge.className='kind';art.append(badge);
  const detail = item.kind==='音乐' ? [item.group==='巫师空间原声'?'巫师空间':'舞会原声',...(item.tags || []).filter(tag=>tag && tag!=='房间主题音乐')].join(' · ') : item.group;
  button.append(art,node('b',item.title),node('small',item.duration ? duration(item.duration) + ' · ' + detail : item.group));
  button.onclick = () => open(index); return button;
}
function open(index) {
  selected = index; const item = matching[index]; if (!item) return;
  const stage = id('memoryMedia'); stage.querySelector('audio,video')?.pause(); stage.replaceChildren(); id('memoryTitle').textContent = item.title;
  const playable = item.kind === '音乐' || item.kind === '视频';
  const media = node(item.kind === '音乐' ? 'audio' : item.kind === '视频' ? 'video' : 'img');
  if (playable) { media.controls=true;media.setAttribute('controlslist','nodownload');media.preload='metadata'; if (item.kind === '视频') { media.playsInline=true;if(item.poster)media.poster=item.poster; } }
  else media.alt=item.title;
  if (item.kind === '音乐') {const cover=recordArt(item);cover.classList.add('record-preview');stage.append(cover);}
  media.onerror = () => { if (selected === index) {const error=node('p','这段回忆暂时无法播放，请稍后再试。');error.className='media-error';stage.append(error);} };
  if (item.url.startsWith('https://github.com/auenger/hpm/releases/')) stage.append(node('p','这段影片尚未在本机准备好。'));
  else { media.src=item.url;stage.append(media); }
  id('memoryMeta').textContent=[item.kind,item.group,item.duration ? duration(item.duration) : '',...(item.tags || []),item.titleNote].filter(Boolean).join(' · ');
  id('memoryPrev').textContent=item.kind==='音乐'?'← 上一首':'← 上一件';
  id('memoryNext').textContent=item.kind==='音乐'?'下一首 →':'下一件 →';
  id('memoryPrev').disabled=index===0;id('memoryNext').disabled=index>=matching.length-1;
  if (!id('memoryViewer').open) id('memoryViewer').showModal();
}
for (const title of groups) { const button=node('button',title);button.onclick=()=>{group=title;kind='全部';limit=48;render()};id('memoryTabs').append(button); }
id('memorySearch').oninput=()=>{limit=48;render()};id('memoryMore').onclick=()=>{limit+=48;render()};
id('memoryClose').onclick=()=>id('memoryViewer').close();id('memoryViewer').onclose=()=>{id('memoryMedia').querySelector('audio,video')?.pause();id('memoryMedia').replaceChildren();selected=-1};
id('memoryViewer').onclick=event=>{if(event.target===id('memoryViewer'))id('memoryViewer').close()};
id('memoryPrev').onclick=()=>open(Math.max(0,selected-1));id('memoryNext').onclick=()=>open(Math.min(matching.length-1,selected+1));
document.addEventListener('keydown',event=>{if(!id('memoryViewer').open || event.target.closest?.('audio,video'))return;if(event.key==='ArrowLeft')id('memoryPrev').click();if(event.key==='ArrowRight')id('memoryNext').click()});
try { const response=await fetch('memory-catalog.json');if(!response.ok)throw Error();catalog=await response.json();render(); }
catch { id('memoryCount').textContent='素材目录暂时未能载入，请刷新重试。'; }
