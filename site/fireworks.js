import {fireworkCatalog} from './firework-catalog.js';
import {createFireworkShow} from './firework-show.js';

const houses = {gelanfenduo:'格兰芬多',heqipaqi:'赫奇帕奇',lawenkelao:'拉文克劳',silaitelin:'斯莱特林'};
const provinceNames = 'BJ 北京 TJ 天津 HE 河北 SX 山西 NM 内蒙古 LN 辽宁 JL 吉林 HL 黑龙江 SH 上海 JS 江苏 ZJ 浙江 AH 安徽 FJ 福建 JX 江西 SD 山东 HA 河南 HB 湖北 HN 湖南 GD 广东 GX 广西 HI 海南 CQ 重庆 SC 四川 GZ 贵州 YN 云南 XZ 西藏 SN 陕西 GS 甘肃 QH 青海 NX 宁夏 XJ 新疆';
const provinces = Object.fromEntries(provinceNames.match(/\S+ \S+/g).map(pair => pair.split(' ')));
const provinceNumbers = ['11','12','13','14','15','21','22','23','31','32','33','34','35','36','37','41','42','43','44','45','46','50','51','52','53','54','61','62','63','64','65'];
Object.values(provinces).forEach((name, i) => { provinces[provinceNumbers[i]] = name; });
const regionNames = new Intl.DisplayNames(['zh-CN'], {type:'region'});
const element = name => document.getElementById(name);
const count = element('wishCount');
const status = element('wishStatus');
const picker = element('fireworkPicker');
const details = element('wishStats');
const launch = createFireworkShow(element('fireworkSky'));
const randomPattern = {id:'random', name:'随机烟花', icon:'fireworks/gaobushi.webp'};
let greatest = -1;
let groups = [];
let regionHouse = '*';
let previousPattern;
let selectedHouse = readStored('house', '');
let selectedPattern = fireworkCatalog.find(pattern => pattern.id === readStored('firework', 'random')) || randomPattern;
let refreshPending = false;
let liveCursor = null;
const ownEvents = new Map();
const remoteQueue = [];
let remoteTimer;
function playRemote() {
  remoteTimer = null;
  if (document.hidden) { remoteQueue.length = 0; return; }
  const event = remoteQueue.shift();
  if (!event) return;
  const pattern = fireworkCatalog.find(item => item.id === event.pattern) || fireworkCatalog[Math.floor(Math.random() * fireworkCatalog.length)];
  launch(pattern).catch(() => {});
  if (remoteQueue.length) remoteTimer = setTimeout(playRemote, 1000);
}
function receiveFireworks(data) {
  if (!Number.isSafeInteger(data.cursor) || data.cursor < 0) return;
  if (liveCursor !== null && !document.hidden) {
    for (const event of data.events || []) {
      if (event.seq > liveCursor && event.seq <= data.cursor && !ownEvents.has(event.eventId)) remoteQueue.push(event);
    }
    if (remoteQueue.length > 8) remoteQueue.splice(0, remoteQueue.length - 8);
    if (!remoteTimer && remoteQueue.length) playRemote();
  }
  liveCursor = Math.max(liveCursor ?? 0, data.cursor);
  for (const [key, time] of ownEvents) if (Date.now() - time > 120000) ownEvents.delete(key);
}

function readStored(key, fallback) {
  try { return JSON.parse(localStorage.getItem('hpm.' + key)) ?? fallback; }
  catch { return fallback; }
}
function saveStored(key, value) {
  try { localStorage.setItem('hpm.' + key, JSON.stringify(value)); }
  catch { /* This session remains usable when browser storage is unavailable. */ }
}

function displayCount(total, scope) {
  const digits = String(total).padStart(8, '0');
  const old = count.textContent;
  count.style.setProperty('--digits', digits.length);
  count.replaceChildren();
  count.setAttribute('aria-label', total.toLocaleString('zh-CN') + ' 束烟花');
  for (let i = 0; i < digits.length; i++) {
    const tile = document.createElement('span');
    tile.className = 'count-digit' + (old[i] !== digits[i] ? ' changed' : '');
    tile.textContent = digits[i];
    tile.setAttribute('aria-hidden', 'true');
    count.append(tile);
  }
  element('countLabel').textContent = scope === 'local' ? '本机试放烟花' : '巫师们已共同点燃';
}

function displayHouses() {
  for (const button of element('houseChoices').children) {
    const key = button.dataset.house;
    const total = groups.filter(row => row.house === key).reduce((sum, row) => sum + row.total, 0);
    button.setAttribute('aria-pressed', String(key === selectedHouse));
    button.setAttribute('aria-label', houses[key] + '，累计 ' + total + ' 束，点击选择学院');
    button.querySelector('.house-count').textContent = greatest < 0 ? '—' : total.toLocaleString('zh-CN');
  }
  element('wishHouse').textContent = houses[selectedHouse] ? '本次烟花献给' + houses[selectedHouse] : '选择学院，为它点亮夜空';
}
for (const [key, name] of Object.entries(houses)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'house-choice';
  button.dataset.house = key;
  const crest = new Image();
  crest.src = 'crests/' + key + '.webp';
  crest.alt = '';
  const label = document.createElement('span');
  label.textContent = name;
  const total = document.createElement('span');
  total.className = 'house-count';
  button.append(crest, label, total);
  button.onclick = () => {
    selectedHouse = key;
    saveStored('house', key);
    displayHouses();
  };
  element('houseChoices').append(button);
}
displayHouses();

function countryName(code) {
  return /^[A-Z]{2}$/.test(code) ? regionNames.of(code) : '地区未记录';
}
function countryFlag(code) {
  return /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map(letter => 127397 + letter.charCodeAt(0))) : '◌';
}
function displayRegions() {
  const countries = new Map();
  for (const row of groups) countries.set(row.country, (countries.get(row.country) || 0) + row.total);
  const sorted = Array.from(countries).sort((a, b) => b[1] - a[1]);
  element('countryCounts').replaceChildren();
  for (const [code, total] of sorted.slice(0, 8)) {
    const item = document.createElement('span');
    item.className = 'country-count';
    item.title = countryName(code) + ' · 累计 ' + total.toLocaleString('zh-CN') + ' 束';
    const flag = document.createElement('span');
    flag.className = 'country-flag';
    flag.textContent = countryFlag(code);
    flag.setAttribute('role', 'img');
    flag.setAttribute('aria-label', countryName(code));
    const number = document.createElement('b');
    number.textContent = total.toLocaleString('zh-CN');
    item.append(flag, number);
    element('countryCounts').append(item);
  }
  const regions = new Map();
  for (const row of groups) {
    if (regionHouse !== '*' && row.house !== regionHouse) continue;
    let label = countryName(row.country);
    if (row.country === 'CN') label += ' · ' + (provinces[row.province] || '省份未知');
    regions.set(label, (regions.get(label) || 0) + row.total);
  }
  const breakdown = element('wishBreakdown');
  breakdown.replaceChildren();
  for (const [label, total] of Array.from(regions).sort((a, b) => b[1] - a[1])) {
    const row = document.createElement('div');
    row.className = 'region-row';
    const name = document.createElement('span');
    name.textContent = label;
    const number = document.createElement('span');
    number.textContent = total.toLocaleString('zh-CN') + ' 束';
    row.append(name, number);
    breakdown.append(row);
  }
  if (!regions.size) breakdown.textContent = greatest < 0 ? '正在读取…' : '还没有烟花记录';
}
for (const [key, name] of Object.entries({'*':'全部学院', ...houses})) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = name;
  button.setAttribute('aria-pressed', String(key === regionHouse));
  button.onclick = () => {
    regionHouse = key;
    for (const sibling of button.parentElement.children) sibling.setAttribute('aria-pressed', String(sibling === button));
    displayRegions();
  };
  element('regionFilters').append(button);
}

function displayPattern() {
  element('chosenName').textContent = selectedPattern.name;
  element('chosenArt').src = selectedPattern.icon;
}
function displayPatterns(category) {
  const list = element('fireworkList');
  list.replaceChildren();
  const patterns = category === '全部' ? [randomPattern, ...fireworkCatalog] : fireworkCatalog.filter(pattern => pattern.group === category);
  for (const pattern of patterns) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'firework-option';
    button.setAttribute('aria-pressed', String(pattern.id === selectedPattern.id));
    const art = new Image();
    art.src = pattern.icon;
    art.alt = '';
    art.loading = 'lazy';
    const name = document.createElement('span');
    name.textContent = pattern.name;
    button.append(art, name);
    button.onclick = () => {
      selectedPattern = pattern;
      saveStored('firework', pattern.id);
      displayPattern();
      picker.close();
    };
    list.append(button);
  }
}
for (const category of ['全部', '学院', '星光', '魔法世界']) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = category;
  button.setAttribute('aria-pressed', String(category === '全部'));
  button.onclick = () => {
    for (const sibling of button.parentElement.children) sibling.setAttribute('aria-pressed', String(sibling === button));
    displayPatterns(category);
  };
  element('fireworkTabs').append(button);
}
displayPattern();
element('chooseFirework').onclick = () => {
  const selectedTab = element('fireworkTabs').querySelector('[aria-pressed=true]');
  displayPatterns(selectedTab.textContent);
  picker.showModal();
};
element('closeFireworks').onclick = () => picker.close();

async function sync(event) {
  const options = event ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(event)} : {};
  const query = !event && liveCursor !== null ? '?since=' + liveCursor : '';
  const response = await fetch('/api/fireworks' + query, {...options, cache:'no-store', signal:AbortSignal.timeout(9000)});
  if (!response.ok) throw Error('Counter unavailable');
  const data = await response.json();
  if (!Number.isSafeInteger(data.total) || data.total < 0 || !Array.isArray(data.groups)) throw Error('Invalid counter');
  if (!event) receiveFireworks(data);
  // A slower response must never overwrite a more recent click's snapshot.
  if (data.total < greatest) return;
  if (status.textContent === '暂时无法读取全站计数') status.textContent = '';
  greatest = data.total;
  groups = data.groups;
  displayCount(data.total, data.scope);
  displayHouses();
  displayRegions();
}
element('ignite').onclick = async () => {
  let pattern = selectedPattern;
  if (pattern.id === 'random') {
    const options = fireworkCatalog.filter(item => item !== previousPattern);
    pattern = options[Math.floor(Math.random() * options.length)];
  }
  previousPattern = pattern;
  status.textContent = '';
  launch(pattern).catch(() => { status.textContent = '烟花图案暂未载入，请稍后重试。'; });
  const event = {eventId:crypto.randomUUID(), house:selectedHouse, shareRegion:true, pattern:pattern.id};
  ownEvents.set(event.eventId, Date.now());
  try { await sync(event); }
  catch {
    try { await sync(event); }
    catch { status.textContent = '本次烟花计数暂未确认，请稍后再查看总数。'; }
  }
};
async function refresh() {
  if (document.hidden || refreshPending) return;
  selectedHouse = readStored('house', selectedHouse);
  displayHouses();
  refreshPending = true;
  try { await sync(); }
  catch { if (greatest < 0) status.textContent = '暂时无法读取全站计数'; }
  finally { refreshPending = false; }
}
refresh();
window.addEventListener('focus', refresh);
window.addEventListener('storage', refresh);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { clearTimeout(remoteTimer); remoteTimer = null; remoteQueue.length = 0; }
  else refresh();
});
setInterval(refresh, 10000);
details.addEventListener('toggle', () => { if (details.open) refresh(); });
