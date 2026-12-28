/** Snow falls from December to the end of February. */
export const isWinter = (date = new Date()) => [11, 0, 1].includes(date.getMonth());

const motion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
if (motion && isWinter()) {
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d");
  canvas.className = "snow";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);

  let width, height, flakes = [], frame = 0, last = 0;

  // Depth sets the size, speed and brightness, so small flakes look further away.
  const flake = () => {
    const depth = Math.random();
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 0.8 + depth * 2.2,
      speed: 22 + depth * 48,
      alpha: 0.25 + depth * 0.5,
      sway: 6 + Math.random() * 14,
      phase: Math.random() * Math.PI * 2,
    };
  };

  const resize = () => {
    const scale = Math.min(devicePixelRatio || 1, 2),
      oldWidth = width,
      oldHeight = height;
    width = innerWidth;
    height = innerHeight;
    canvas.width = width * scale;
    canvas.height = height * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    for (const f of flakes) {
      f.x *= width / oldWidth;
      f.y *= height / oldHeight;
    }
    const count = Math.min(150, Math.round((width * height) / 11000));
    flakes.length = Math.min(flakes.length, count);
    while (flakes.length < count) flakes.push(flake());
  };

  const draw = (now) => {
    const seconds = Math.min((now - last) / 1000, 0.05);
    last = now;
    ctx.clearRect(0, 0, width, height);
    // White flakes would disappear on the light themes.
    ctx.fillStyle =
      document.documentElement.dataset.mode === "light" ? "#7f9fc4" : "#ffffff";
    for (const f of flakes) {
      f.y += f.speed * seconds;
      f.phase += seconds * 0.8;
      if (f.y > height + 4) {
        f.y = -4;
        f.x = Math.random() * width;
      }
      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.arc(f.x + Math.sin(f.phase) * f.sway, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    frame = requestAnimationFrame(draw);
  };

  const update = () => {
    cancelAnimationFrame(frame);
    canvas.hidden = motion.matches;
    if (motion.matches || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  };

  resize();
  update();
  addEventListener("resize", resize);
  document.addEventListener("visibilitychange", update);
  motion.addEventListener("change", update);
}
