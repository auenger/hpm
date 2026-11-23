const sky = document.querySelector('#fireworkSky');
const count = document.querySelector('#wishCount');
const status = document.querySelector('#wishStatus');
const textures = ['gold','peach','pink'].map(color => 'scenes/firework-' + color + '.webp');
let greatest = -1;

function burst() {
  const x = (35 + Math.random() * 48) + '%';
  const y = (18 + Math.random() * 28) + '%';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pieces = reduced ? 1 : 36;
  const texture = textures[Math.floor(Math.random() * textures.length)];
  for (let i = 0; i < pieces; i++) {
    const star = new Image();
    star.className = 'spark';
    star.src = texture;
    star.style.left = x;
    star.style.top = y;
    star.style.setProperty('--size', reduced ? '36px' : (9 + Math.random() * 12) + 'px');
    sky.append(star);
    const angle = 2 * Math.PI * i / pieces;
    const radius = Math.min(sky.clientWidth * .19, 160) * (.4 + Math.random() * .6);
    const dx = reduced ? 0 : Math.cos(angle) * radius;
    const dy = reduced ? 0 : Math.sin(angle) * radius;
    const animation = star.animate([
      {transform:'translate(-50%, -50%)', opacity:1},
      {transform:'translate('+dx+'px,'+dy+'px)', opacity:.9, offset:.65},
      {transform:'translate('+dx*1.1+'px,'+(dy*1.1+(reduced?0:12))+'px)', opacity:0}
    ], {duration:reduced ? 400 : 900 + Math.random()*500,easing:'ease-out'});
    animation.onfinish = () => star.remove();
  }
}

async function sync(event) {
  const options = event ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(event)} : {};
  const response = await fetch('/api/fireworks', {...options,cache:'no-store'});
  if (!response.ok) throw Error('offline');
  const {total,scope} = await response.json();
  if (!Number.isSafeInteger(total) || total < 0) throw Error('invalid total');
  greatest = Math.max(greatest,total);
  count.textContent = (scope === 'local' ? '本机试放 ' : '巫师们已点燃 ') + greatest.toLocaleString('zh-CN') + ' 束烟花';
}
document.querySelector('#ignite').onclick = async () => {
  burst();
  const event = {eventId:crypto.randomUUID(),house:currentHouse(),shareRegion:share.checked};
  status.textContent = '';
  try { await sync(event); if (details.open) loadGroups(); }
  catch {
    try { await sync(event); if (details.open) loadGroups(); }
    catch { status.textContent = '烟花已绽放，本次计数暂未确认。'; }
  }
};
const refresh = () => { if (!document.hidden) sync().catch(()=>{}); };
refresh();
window.addEventListener('focus',refresh);
setInterval(refresh,30000);
const houses = {gelanfenduo:'格兰芬多',heqipaqi:'赫奇帕奇',lawenkelao:'拉文克劳',silaitelin:'斯莱特林'};
const provinces = Object.fromEntries('BJ 北京 TJ 天津 HE 河北 SX 山西 NM 内蒙古 LN 辽宁 JL 吉林 HL 黑龙江 SH 上海 JS 江苏 ZJ 浙江 AH 安徽 FJ 福建 JX 江西 SD 山东 HA 河南 HB 湖北 HN 湖南 GD 广东 GX 广西 HI 海南 CQ 重庆 SC 四川 GZ 贵州 YN 云南 XZ 西藏 SN 陕西 GS 甘肃 QH 青海 NX 宁夏 XJ 新疆'.match(/\S+ \S+/g).map(pair=>pair.split(' ')));
const share = document.querySelector('#shareRegion');
const details = document.querySelector('#wishStats');
const filter = document.querySelector('#wishFilter');
const breakdown = document.querySelector('#wishBreakdown');
const names = new Intl.DisplayNames(['zh-CN'],{type:'region'});
function currentHouse() {
  try { return JSON.parse(localStorage.getItem('hpm.house')) || ''; } catch { return ''; }
}
function showHouse() { document.querySelector('#wishHouse').textContent = houses[currentHouse()] || '尚未分院'; }
showHouse();
window.addEventListener('focus',showHouse);
for (const [key,name] of Object.entries(houses)) filter.add(new Option(name,key));
filter.add(new Option('尚未分院',''));
let version = 0;
async function loadGroups() {
  const ticket = ++version;
  try {
    const response = await fetch('/api/fireworks?groups=1',{cache:'no-store'});
    if (!response.ok) throw Error();
    const {groups} = await response.json();
    const totals = new Map();
    for (const row of groups) {
      if (filter.value !== '*' && row.house !== filter.value) continue;
      const labels = [houses[row.house] || '尚未分院', row.country ? names.of(row.country) : '地区未记录'];
      if (row.country === 'CN') labels.push(provinces[row.province] || '省份未知');
      const label = labels.join(' · ');
      totals.set(label,(totals.get(label)||0)+row.total);
    }
    if (ticket === version) breakdown.textContent = Array.from(totals).sort((a,b)=>b[1]-a[1]).map(([label,total])=>label+'　'+total+' 束').join('\n') || '还没有烟花记录';
  } catch { if (ticket === version) breakdown.textContent='暂时无法读取统计'; }
}
details.ontoggle = () => { if (details.open) loadGroups(); };
filter.onchange = loadGroups;
