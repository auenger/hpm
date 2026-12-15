const status=document.getElementById('localStatus');
try {
  const response=await fetch('/api/local-status');
  if(!response.ok)throw Error();
  const data=await response.json();
  status.textContent=data.ready
    ? `本地资源已就绪 · ${data.cards} 张卡牌 · ${data.songs} 支舞曲 · ${data.music} 首收藏音乐 · ${data.venues} 处舞池`
    : '部分试玩资源尚未在本机准备好：'+data.missing.join('、');
} catch { status.textContent='请使用 npm run dev:local 启动本地完整版。'; }
