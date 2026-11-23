const loadedPatterns = new Map();
const TAU = Math.PI * 2;
const clamp = value => Math.max(0, Math.min(1, value));

async function loadPattern(pattern) {
  if (!loadedPatterns.has(pattern.id)) {
    const promise = (async () => {
      const image = new Image();
      image.src = pattern.image;
      await image.decode();
      const sample = document.createElement('canvas');
      sample.width = sample.height = 128;
      const context = sample.getContext('2d', {willReadFrequently:true});
      context.drawImage(image, 0, 0, 128, 128);
      const {data} = context.getImageData(0, 0, 128, 128);
      const points = [];
      // Trace the actual game artwork, including its transparent outline.
      for (let y = 1; y < 128; y += 2) {
        for (let x = 1; x < 128; x += 2) {
          const offset = (y * 128 + x) * 4;
          const brightness = Math.max(data[offset], data[offset + 1], data[offset + 2]);
          if (data[offset + 3] > 80 && brightness > 55) {
            points.push({x:(x + Math.random() * 1.6) / 128 - .5, y:(y + Math.random() * 1.6) / 128 - .5, phase:Math.random() * TAU, size:.6 + Math.random()});
          }
        }
      }
      return {image, points};
    })();
    loadedPatterns.set(pattern.id, promise);
    promise.catch(() => loadedPatterns.delete(pattern.id));
  }
  return loadedPatterns.get(pattern.id);
}

export function createFireworkShow(container) {
  const canvas = document.createElement('canvas');
  container.append(canvas);
  const context = canvas.getContext('2d');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const bursts = [];
  let frame = 0;
  let width = 0;
  let height = 0;
  const observer = new ResizeObserver(() => {
    width = container.clientWidth;
    height = container.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context?.setTransform(ratio, 0, 0, ratio, 0, 0);
  });
  observer.observe(container);

  function paintBurst(burst, elapsed) {
    const cx = burst.x * width;
    const cy = burst.y * height;
    const size = Math.min(width * .53, 340);
    const {color} = burst.pattern;
    if (reducedMotion.matches) {
      context.globalAlpha = clamp((2600 - elapsed) / 700) * .8;
      context.drawImage(burst.art.image, cx - size / 2, cy - size / 2, size, size);
      return;
    }
    const rocketTime = 850;
    if (elapsed < rocketTime) {
      const t = elapsed / rocketTime;
      const y = height * .68 + (cy - height * .68) * (1 - (1 - t) ** 2);
      context.strokeStyle = color;
      context.lineWidth = 2;
      context.globalAlpha = .9;
      const trail = context.createLinearGradient(cx, y, cx, y + 65);
      trail.addColorStop(0, color);
      trail.addColorStop(1, 'transparent');
      context.strokeStyle = trail;
      context.beginPath(); context.moveTo(cx, y); context.lineTo(cx + 5, y + 65); context.stroke();
      context.fillStyle = '#fff8dd';
      context.beginPath(); context.arc(cx, y, 2.5, 0, TAU); context.fill();
      return;
    }
    const t = (elapsed - rocketTime) / 1000;
    const expansion = 1 - Math.exp(-t * 3.3);
    const fade = clamp((6.4 - t) / 2.2);
    context.strokeStyle = color;
    context.fillStyle = color;
    // A second ring and falling trails surround the motif throughout its hold.
    for (const ray of burst.rays) {
      const distance = size * ray.radius * (1 - Math.exp(-t * 1.5));
      const gravity = t * t * 3;
      const x = cx + Math.cos(ray.angle) * distance;
      const y = cy + Math.sin(ray.angle) * distance + gravity;
      context.globalAlpha = fade * (.5 + .3 * Math.sin(t * 7 + ray.angle));
      context.lineWidth = ray.width;
      context.beginPath();
      context.moveTo(x - Math.cos(ray.angle) * 9, y - Math.sin(ray.angle) * 9 - t * 3);
      context.lineTo(x, y); context.stroke();
      context.fillRect(x - 1, y - 1, 2, 2);
    }
    context.globalAlpha = fade * Math.min(t * 2, .65);
    context.shadowColor = color;
    context.shadowBlur = 10;
    context.drawImage(burst.art.image, cx - size * expansion / 2, cy - size * expansion / 2, size * expansion, size * expansion);
    context.shadowBlur = 0;
    // Native artwork guides the sparks as they form and gently dissolve.
    const dissolve = Math.max(0, t - 4.1);
    for (const point of burst.art.points) {
      const x = cx + point.x * size * expansion + Math.sin(point.phase) * dissolve * 7;
      const y = cy + point.y * size * expansion + dissolve * dissolve * 5;
      context.globalAlpha = fade * (.35 + .5 * (1 + Math.sin(point.phase + t * 5)) / 2);
      context.fillRect(x, y, point.size, point.size);
    }
    if (t < .7) {
      context.globalAlpha = (1 - t / .7) * .4;
      context.beginPath(); context.arc(cx, cy, 6 + t * size * .4, 0, TAU); context.stroke();
    }
  }

  function draw(now) {
    context.clearRect(0, 0, width, height);
    context.globalCompositeOperation = 'lighter';
    for (let i = bursts.length - 1; i >= 0; i--) {
      const elapsed = now - bursts[i].start;
      if (elapsed > (reducedMotion.matches ? 2600 : 7400)) bursts.splice(i, 1);
      else paintBurst(bursts[i], elapsed);
    }
    context.globalAlpha = 1;
    frame = bursts.length ? requestAnimationFrame(draw) : 0;
  }

  return async pattern => {
    if (!context) return;
    const art = await loadPattern(pattern);
    bursts.push({
      pattern, art, start:performance.now(),
      x:width < 700 ? .3 + Math.random() * .4 : .62 + Math.random() * .2,
      y:.16 + Math.random() * .17,
      rays:Array.from({length:52}, (_, i) => ({angle:i * TAU / 52, radius:.32 + Math.random() * .35, width:.6 + Math.random()}))
    });
    // Keep repeated clicks smooth. Every click still submits its own count.
    if (bursts.length > 6) bursts.shift();
    if (!frame) frame = requestAnimationFrame(draw);
  };
}
