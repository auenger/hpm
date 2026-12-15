const list = document.querySelector('#works');
const template = document.querySelector('#work');
const status = document.querySelector('#status');

try {
  const response = await fetch(new URL('./works.json', import.meta.url));
  if (!response.ok) throw new Error('无法读取剧目单');
  const works = await response.json();
  for (const work of works) {
    const card = template.content.cloneNode(true);
    const image = card.querySelector('img');
    image.src = work.poster;
    image.loading = 'lazy';
    card.querySelector('h2').textContent = work.title;
    card.querySelector('.runtime').textContent = work.duration;
    card.querySelector('.synopsis').textContent = work.description;
    card.querySelector('.scene-link').href = work.scene;
    const scene = card.querySelector('.enter-scene');
    scene.href = work.scene;
    scene.setAttribute('aria-label', '进入场景 · ' + work.title);
    const film = card.querySelector('.play-film');
    if (work.film) {
      film.href = work.film;
      film.setAttribute('aria-label', '播放成片 · ' + work.title);
    } else {
      film.remove();
    }
    list.append(card);
  }
  status.hidden = works.length > 0;
  if (!works.length) status.textContent = '暂无剧目';
} catch {
  status.textContent = '剧目单未能载入，请刷新重试。';
}
