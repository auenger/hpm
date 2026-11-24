const byId=id=>document.getElementById(id),viewer=byId('viewer');
function el(tag,text){const node=document.createElement(tag);if(text)node.textContent=text;return node}
let type='全部',limit=36;
function render(){
 const q=byId('search').value.trim().toLowerCase();
 const list=spellCards.filter(c=>(type==='全部'||c.type===type)&&[c.name,c.word,c.type,c.id].join(' ').toLowerCase().includes(q));
 byId('count').textContent=list.length+' 张卡牌';
 byId('grid').replaceChildren(...list.slice(0,limit).map(cardTile));
 byId('more').hidden=list.length<=limit;
}
for(const label of ['全部','咒语卡','召唤卡','伙伴卡']){
 const b=el('button',label);b.setAttribute('aria-pressed',String(label===type));
 b.onclick=()=>{type=label;for(const n of byId('types').children)n.setAttribute('aria-pressed',String(n===b));limit=36;render()};byId('types').append(b)
}
byId('cards').onclick=()=>{byId('search').value='';limit=36;render()};
byId('close').onclick=()=>viewer.close();viewer.onclose=()=>byId('media').replaceChildren();
byId('more').onclick=()=>{limit+=36;render()};byId('search').oninput=()=>{limit=36;render()};render();
