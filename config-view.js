const param = new URLSearchParams(location.search), name = param.get('table'), targetId = param.get('id');
const node = (tag,text) => {const n=document.createElement(tag);n.textContent=text;return n};
const ref = (label,url) => {const a=node('a',label);a.href=url;return a};
const table=window.tables.find(([n])=>n===name),paths=new Set(window.originalPaths);
const rows=document.getElementById('rows'),q=document.getElementById('query'),more=document.getElementById('more');
let entries=[],found=[],start=0;
function strings(value,output){
 if(typeof value==='string'){if(/^(image|model|animation|ui|movie|fx|cutscene)\//.test(value))output.add(value);return}
 if(value && typeof value==='object')Object.values(value).forEach(v=>strings(v,output));
}
function contents(el,id,record){
 const refs=new Set();strings(record,refs);
 if(refs.size){const div=node('div','');div.append(node('strong','配置引用的素材'));
 for(const path of refs){const base=path.replace(/\.[^/.]+$/,'');
 const resolved=[path,base+'.astc',base+'.png'].find(p=>paths.has(p));
 const p=node('p','');if(resolved){p.append(ref(path,'originals/'+resolved));if(resolved.endsWith('.gim'))p.append(ref('在工坊查找模型','workshop.html?asset='+encodeURIComponent(resolved.replace(/\.gim$/,'.mesh'))))}else p.append(node('small',path+' · 本地索引未匹配'));div.append(p)}
 el.append(div)}
 if(name==='wand' && record.wood)el.append(ref('查看对应杖身配置 #'+record.wood,'config.html?table=wand_wood&id='+record.wood));
 el.append(node('pre',JSON.stringify(record,null,2)));
}
function append(){
 for(const [id,row] of found.slice(start,start+32)){
 const d=node('details','');d.append(node('summary','#'+id+(row.name?' · '+row.name:'')));
 d.ontoggle=()=>{if(d.open&&d.children.length===1)contents(d,id,row)};
 rows.append(d);if(id===targetId)d.open=true;
 }
 start+=32;more.hidden=start>=found.length;
}
function filter(){const term=q.value.toLowerCase().trim();found=term?entries.filter(([id,v])=>id===term||JSON.stringify(v).toLowerCase().includes(term)):entries;if(targetId && term===targetId){found=found.filter(([id])=>id===term)}start=0;rows.replaceChildren();document.getElementById('count').textContent=found.length.toLocaleString()+' 条配置';append()}
if(table){
 document.title=name+' · 霍格沃茨纪念册';document.getElementById('title').textContent=name;
 const links=document.getElementById('links');links.append(ref('下载 JSON',table[1]),ref('原始数据','originals/dbx_new/'+name+'.dbxz'),ref('原始索引','originals/dbx_new/'+name+'.dbxhz'));links.firstChild.download=name+'.json';
 const script=document.createElement('script');script.src='configs/view/'+name+'.js';script.onload=()=>{entries=Object.entries(window.configRows);q.value=targetId||'';filter()};document.head.append(script);
}else document.getElementById('count').textContent='未找到配置表。';
more.onclick=append;q.oninput=filter;
