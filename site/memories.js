const id = key => document.getElementById(key);
const groups = ['表情与GIF','舞会回忆','伙伴与头像','剧情与任务','场景插画','影片','全部'];
const legacy = {'表情':'表情与GIF','影片与 GIF':'表情与GIF','动画与GIF':'表情与GIF','精选':'全部','全部图像':'全部'};
const params = new URLSearchParams(location.search);
let group = legacy[params.get('group')] || params.get('group') || '表情与GIF';
if (!groups.includes(group)) group = '表情与GIF';
let kind = '全部', limit = 48, catalog = [], matching = [], selected = -1;
id('memorySearch').value = params.get('q') || '';
const node = (tag, text) => { const el = document.createElement(tag); if (text) el.textContent = text; return el; };
const duration = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2,'0');
function render() {
  const query = id('memorySearch').value.trim().toLowerCase();
  matching = catalog.filter(item => (group === '全部' || item.group === group) && (kind === '全部' || item.kind === kind) &&
    (!query || [item.title,item.source,...(item.tags || [])].join(' ').toLowerCase().includes(query)));
  const priority = group === '舞会回忆' ? {音乐:0,视频:1,GIF:2,图片:3} : {GIF:0,图片:1,音乐:2,视频:3};
  matching.sort((a,b)=>priority[a.kind]-priority[b.kind]);
  id('memoryCount').textContent = matching.length ? matching.length.toLocaleString('zh-CN') + ' 件回忆 · 点击即可预览' : '没有找到匹配的素材，可以试试其他分类或关键词。';
  id('memoryGrid').replaceChildren(...matching.slice(0,limit).map(tile));
  id('memoryMore').hidden = matching.length <= limit;
  for (const el of id('memoryTabs').children) el.setAttribute('aria-pressed', String(el.textContent === group));
  for (const el of id('memoryTypes').children) el.setAttribute('aria-pressed', String(el.textContent === kind));
  const url = new URL(location.href); url.searchParams.set('group',group);
  if (query) url.searchParams.set('q',query); else url.searchParams.delete('q');
  history.replaceState(null,'',url);
}
function tile(item, index) {
  const button = node('button'); button.className = 'card memory-card'; button.setAttribute('aria-label',item.title + ' · ' + item.kind);
  const art = node('span'); art.className = 'art';
  if (item.poster) { const image = new Image(); image.alt = ''; image.loading = 'lazy'; image.src = item.poster; art.append(image); }
  else { const symbol=node('span',item.kind === '音乐' ? '♫' : '▶'); symbol.className='media-symbol'; art.append(symbol); }
  const badge=node('span',item.kind);badge.className='kind';art.append(badge);
  button.append(art,node('b',item.title),node('small',item.duration ? duration(item.duration) + ' · ' + (item.tags?.join(' · ') || '舞会原声') : item.group));
  button.onclick = () => open(index); return button;
}
function open(index) {
  selected = index; const item = matching[index]; if (!item) return;
  const stage = id('memoryMedia'); stage.replaceChildren(); id('memoryTitle').textContent = item.title;
  const playable = item.kind === '音乐' || item.kind === '视频';
  const media = node(item.kind === '音乐' ? 'audio' : item.kind === '视频' ? 'video' : 'img');
  if (playable) { media.controls=true;media.setAttribute('controlslist','nodownload');media.preload='metadata'; if (item.kind === '视频') { media.playsInline=true;if(item.poster)media.poster=item.poster; } }
  else media.alt=item.title;
  if (item.kind === '音乐' && item.poster) { const image = new Image(); image.src=item.poster;image.alt='';image.className='audio-cover';stage.append(image); }
  media.onerror = () => { if (selected === index) {const error=node('p','这段回忆暂时无法播放，请稍后再试。');error.className='media-error';stage.append(error);} };
  if (item.url.startsWith('https://github.com/auenger/hpm/releases/')) stage.append(node('p','这段影片已暂停提供。'));
  else { media.src=item.url;stage.append(media); }
  id('memoryMeta').textContent=[item.kind,item.duration ? duration(item.duration) : '',...(item.tags || [])].filter(Boolean).join(' · ');
  id('memoryPrev').disabled=index===0;id('memoryNext').disabled=index>=matching.length-1;
  if (!id('memoryViewer').open) id('memoryViewer').showModal();
}
for (const title of groups) { const button=node('button',title);button.onclick=()=>{group=title;limit=48;render()};id('memoryTabs').append(button); }
for (const title of ['全部','GIF','图片','音乐','视频']) { const button=node('button',title);button.onclick=()=>{kind=title;limit=48;render()};id('memoryTypes').append(button); }
id('memorySearch').oninput=()=>{limit=48;render()};id('memoryMore').onclick=()=>{limit+=48;render()};
id('memoryClose').onclick=()=>id('memoryViewer').close();id('memoryViewer').onclose=()=>{id('memoryMedia').replaceChildren();selected=-1};
id('memoryViewer').onclick=event=>{if(event.target===id('memoryViewer'))id('memoryViewer').close()};
id('memoryPrev').onclick=()=>open(Math.max(0,selected-1));id('memoryNext').onclick=()=>open(Math.min(matching.length-1,selected+1));
document.addEventListener('keydown',event=>{if(!id('memoryViewer').open)return;if(event.key==='ArrowLeft')id('memoryPrev').click();if(event.key==='ArrowRight')id('memoryNext').click()});
try { const response=await fetch('memory-catalog.json');if(!response.ok)throw Error();catalog=await response.json();render(); }
catch { id('memoryCount').textContent='素材目录暂时未能载入，请刷新重试。'; }
