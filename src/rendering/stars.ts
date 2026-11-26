// Painted backdrop starfield — ported verbatim from Odyssey-Veil-Flight.html (paintStars).
// A quiet, oblique dust lane plus thousands of seeded stars, drawn once per resize.

export function paintStars(canvas: HTMLCanvasElement, width: number, height: number): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2, 3200 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#04070d';
  ctx.fillRect(0, 0, width, height);
  let seed = 74121;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  // A quiet, oblique dust lane echoes the light either side of the mouth.
  for (let i = 0; i < 180; i++) {
    const x = random() * width;
    const y = height * (0.78 - 0.53 * x / width + (random() + random() - 1) * 0.28);
    const radius = (0.02 + random() * 0.09) * Math.min(width, height);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, 'rgba(91,128,184,.048)');
    glow.addColorStop(1, 'rgba(51,78,133,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
  }
  for (let i = 0; i < Math.min(6500, width * height / 570); i++) {
    const x = random()*width, y = random()*height;
    const bright = random() ** 5;
    const rgb = random() < 0.17 ? '255,204,163' : '187,214,247';
    const radius = 0.25 + bright * 1.05;
    if (bright > 0.94) {
      const g = ctx.createRadialGradient(x,y,0,x,y,6);
      g.addColorStop(0,'rgba('+rgb+',.33)');
      g.addColorStop(1,'rgba('+rgb+',0)');
      ctx.fillStyle = g; ctx.fillRect(x-6,y-6,12,12);
    }
    ctx.fillStyle = 'rgba('+rgb+','+(0.22+bright*0.75)+')';
    ctx.beginPath(); ctx.arc(x,y,radius,0,Math.PI*2); ctx.fill();
  }
}
