const panel=id('panel');
let archiveLoad;
async function openPanel(type){if(type==='wardrobe'&&window.openMirror){window.closeMotionPanel?.();openMirror();return}if(type==='motions'){toggleMotions();return}window.closeMotionPanel?.();const profile=type==='profile';id('profile').hidden=!profile;id('bag').hidden=profile;
 if(!profile&&!window.editableFiles){
   archiveLoad??=new Promise((ok,no)=>{const s=document.createElement('script');s.src='workshop-data.js';s.onload=ok;s.onerror=no;document.head.append(s)});
   try{await archiveLoad}catch{archiveLoad=null;id('status').textContent='素材目录读取失败';return}
 }
 if(!profile){id('bagTitle').textContent=type==='motions'?'动作档案':'巫师背包';id('kind').value=type==='motions'?'motion':'mesh';filter()}
 if(!panel.open)panel.showModal();
}
document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>openPanel(b.dataset.panel));
id('closePanel').onclick=()=>panel.close();panel.onclick=e=>{if(e.target===panel)panel.close()};
id('map').onclick=()=>location.href='collection.html';for(const [button,sex] of [['boy','male'],['girl','female']])id(button).onclick=()=>{panel.close();starter(sex)};
document.addEventListener('keydown',e=>{if(!panel.open&&!id('studentBook')?.open&&e.key.toLowerCase()==='f')openPanel('wardrobe')});
if(new URLSearchParams(location.search).has('asset'))openPanel('archive');
