// The native Perfect event chooses between two recordings. Keep a separate
// source per judgement so chords and quick passages can overlap.
function createDanceHitSounds(toggle) {
  const samples = ['perfect-a','perfect-b','great','good'];
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) {
    toggle.checked = false;
    toggle.disabled = true;
    return () => {};
  }

  const context = new Context({latencyHint:'interactive'});
  const gain = context.createGain();
  gain.connect(context.destination);
  const buffers = new Map();
  let loading;
  toggle.checked = ballroomStored('ballroom.hitSounds',true);
  function prepare() {
    if (!toggle.checked) return;
    loading ??= Promise.all(samples.filter(name => !buffers.has(name)).map(async name => {
      const response = await fetch('hit-sounds/'+name+'.wav');
      if (!response.ok) throw Error('无法读取命中音效 '+name);
      buffers.set(name,await context.decodeAudioData(await response.arrayBuffer()));
    })).catch(error => {loading = null; console.warn(error)});
  }
  function unlock() {
    if (!toggle.checked) return;
    prepare();
    if (context.state !== 'running') context.resume().catch(console.warn);
  }
  function volume() {
    gain.gain.value = toggle.checked ? 0.65 : 0;
  }
  volume();
  prepare();
  document.addEventListener('click',unlock,true);
  document.addEventListener('keydown',unlock,true);
  toggle.addEventListener('change',() => {
    ballroomSave('ballroom.hitSounds',toggle.checked);
    volume();
    unlock();
  });

  return grade => {
    if (!toggle.checked || context.state !== 'running') return;
    const name = grade === 'Perfect' ? samples[Math.floor(Math.random()*2)] : grade.toLowerCase();
    const buffer = buffers.get(name);
    if (!buffer) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    source.onended = () => source.disconnect();
    source.start();
  };
}
