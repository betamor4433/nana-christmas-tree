(function enhanceNanaExperience() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function mountExperience() {
    const app = document.querySelector('.app');
    if (!app || document.getElementById('romantic-atmosphere')) return false;

    const atmosphere = document.createElement('div');
    atmosphere.id = 'romantic-atmosphere';
    atmosphere.setAttribute('aria-hidden', 'true');
    const canvas = document.createElement('canvas');
    atmosphere.appendChild(canvas);
    app.prepend(atmosphere);

    const toast = document.createElement('div');
    toast.className = 'photo-focus-toast';
    toast.setAttribute('role', 'status');
    toast.textContent = '照片已锁定 · 捏合即可查看';
    app.appendChild(toast);

    const reticle = document.createElement('div');
    reticle.className = 'focus-reticle';
    reticle.setAttribute('aria-hidden', 'true');
    app.appendChild(reticle);

    const musicPrompt = document.createElement('button');
    musicPrompt.type = 'button';
    musicPrompt.className = 'music-prompt';
    musicPrompt.setAttribute('aria-label', '播放圣诞音乐');
    musicPrompt.innerHTML =
      '<span aria-hidden="true">♪</span>' +
      '<span><b>播放圣诞音乐</b><small>轻点一下即可开启</small></span>';
    musicPrompt.hidden = true;
    app.appendChild(musicPrompt);

    const guide = document.createElement('div');
    guide.className = 'gesture-guide';
    guide.setAttribute('aria-label', '手势操作提示');
    guide.innerHTML =
      '<span><b>1</b>食指移动</span>' +
      '<span><b>2</b>停在照片上</span>' +
      '<span><b>3</b>捏合锁定</span>' +
      '<span><b>♥</b>举高比心</span>';
    guide.style.display = document.querySelector('.hand-preview') ? 'flex' : 'none';
    app.appendChild(guide);

    const loveReveal = document.createElement('div');
    loveReveal.className = 'love-reveal';
    loveReveal.setAttribute('aria-live', 'polite');
    loveReveal.innerHTML = [
      '<div class="love-card">',
      '<span class="love-kicker">A HEART SIGNAL FOR YOU</span>',
      '<h2>I <em>LOVE</em> YOU</h2>',
      '<p>想和你一起，把每个冬天都过成浪漫。</p>',
      '</div>',
      '<div class="love-orbit" aria-hidden="true">',
      ...Array.from({ length: 12 }, (_, index) => `<i style="--i:${index}">♥</i>`),
      '</div>',
    ].join('');
    app.appendChild(loveReveal);

    const ctx = canvas.getContext('2d');
    const particles = [];
    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    let active = true;

    const random = (min, max) => min + Math.random() * (max - min);
    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const makeParticle = (initial = false) => ({
      x: random(-0.12, 1.12) * width,
      y: initial ? random(0.16, 1.05) * height : height + random(10, 100),
      size: random(1.2, 5.5),
      drift: random(-10, 10),
      speed: random(8, 27),
      phase: random(0, Math.PI * 2),
      twinkle: random(0.7, 2.6),
      kind: Math.random() < 0.24 ? 'heart' : Math.random() < 0.32 ? 'flare' : 'star',
    });

    function drawStar(x, y, size, alpha, flare) {
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = flare ? '#ffd88e' : '#efffff';
      ctx.shadowColor = flare ? '#ffc663' : '#9ff7df';
      ctx.shadowBlur = Math.max(5, size * 3.2);
      ctx.beginPath();
      for (let point = 0; point < 8; point += 1) {
        const angle = (Math.PI * point) / 4 - Math.PI / 2;
        const radius = point % 2 === 0 ? size * 2.3 : size * 0.62;
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius;
        if (point === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawHeart(x, y, size, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size / 8, size / 8);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ff9aae';
      ctx.shadowColor = '#ff6685';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.bezierCurveTo(-12, -3, -10, -12, -3, -12);
      ctx.bezierCurveTo(0, -12, 0, -9, 0, -7);
      ctx.bezierCurveTo(0, -9, 0, -12, 3, -12);
      ctx.bezierCurveTo(10, -12, 12, -3, 0, 7);
      ctx.fill();
      ctx.restore();
    }

    function drawAura(time) {
      const centerX = width * (width > 760 ? 0.57 : 0.5);
      const centerY = height * (width > 760 ? 0.52 : 0.46);
      const radius = Math.min(width * (width > 760 ? 0.28 : 0.42), height * 0.34);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.translate(centerX, centerY);
      ctx.rotate(Math.sin(time * 0.00018) * 0.08);
      for (let ring = 0; ring < 3; ring += 1) {
        const pulse = 1 + Math.sin(time * 0.0011 + ring * 1.8) * 0.035;
        ctx.beginPath();
        ctx.ellipse(0, 0, radius * (0.82 + ring * 0.11) * pulse, radius * 0.48 * pulse, 0, 0, Math.PI * 2);
        ctx.strokeStyle = ring === 1 ? 'rgba(255, 204, 141, .12)' : 'rgba(109, 245, 207, .1)';
        ctx.lineWidth = ring === 1 ? 1.5 : 1;
        ctx.shadowColor = ring === 1 ? '#ffc47a' : '#74f4d1';
        ctx.shadowBlur = 16;
        ctx.stroke();
      }
      for (let spark = 0; spark < 7; spark += 1) {
        const angle = time * 0.00012 + (spark * Math.PI * 2) / 7;
        const x = Math.cos(angle) * radius * 0.96;
        const y = Math.sin(angle) * radius * 0.46;
        drawStar(x, y, 1.8 + (spark % 3), 0.32, true);
      }
      ctx.restore();
    }

    function frame(time) {
      if (!active) return;
      ctx.clearRect(0, 0, width, height);
      drawAura(time);
      for (let index = 0; index < particles.length; index += 1) {
        const particle = particles[index];
        particle.y -= particle.speed / 60;
        particle.x += (particle.drift + Math.sin(time * 0.00045 + particle.phase) * 7) / 60;
        const alpha =
          (0.18 + Math.sin(time * 0.0015 + particle.phase) * 0.1) *
          Math.min(1, particle.y / (height * 0.18));
        if (particle.kind === 'heart') {
          drawHeart(particle.x, particle.y, particle.size * 2.2, alpha * 0.86);
        } else {
          drawStar(particle.x, particle.y, particle.size, alpha, particle.kind === 'flare');
        }
        if (particle.y < -20 || particle.x < -30 || particle.x > width + 30) {
          particles[index] = makeParticle(false);
        }
      }
      raf = requestAnimationFrame(frame);
    }

    resize();
    const count = reduceMotion ? 20 : window.innerWidth < 760 ? 42 : 72;
    for (let index = 0; index < count; index += 1) particles.push(makeParticle(true));
    window.addEventListener('resize', resize);
    window.addEventListener('nana:photo-focus', (event) => {
      const focused = Boolean(event.detail && event.detail.active);
      document.documentElement.dataset.photoFocus = String(focused);
      toast.classList.toggle('is-visible', focused);
    });

    let loveTimer = 0;
    let heartHoldStarted = 0;
    let lastHeartReveal = -Infinity;
    let heartShapeActive = false;
    function revealLove() {
      const now = performance.now();
      if (now - lastHeartReveal < 5500) return;
      lastHeartReveal = now;
      loveReveal.classList.add('is-visible');
      clearTimeout(loveTimer);
      loveTimer = setTimeout(() => loveReveal.classList.remove('is-visible'), 5200);
    }
    window.addEventListener('nana:heart-reveal', revealLove);
    window.addEventListener('nana:heart-shape', (event) => {
      heartShapeActive = Boolean(event.detail && event.detail.active);
    });
    const heartWatcher = setInterval(() => {
      const cursor = document.querySelector('.hand-cursor');
      const pinching = cursor && cursor.dataset.pinch === 'true';
      const top = cursor ? Number.parseFloat(cursor.style.top) : 100;
      if (heartShapeActive || (pinching && top <= 40)) {
        if (!heartHoldStarted) heartHoldStarted = performance.now();
        if (performance.now() - heartHoldStarted >= 420) revealLove();
      } else {
        heartHoldStarted = 0;
      }
    }, 100);

    const observer = new MutationObserver(() => {
      const guideVisible = Boolean(document.querySelector('.hand-preview'));
      guide.style.display = guideVisible ? 'flex' : 'none';
      syncMusicPrompt();
    });
    observer.observe(app, { childList: true, subtree: true });

    function syncMusicPrompt() {
      const audio = app.querySelector('audio');
      const introVisible = Boolean(document.querySelector('.cinematic-intro, .intro'));
      const ready = Boolean(app.querySelector('.hero-wish'));
      const playing = Boolean(audio && !audio.paused && !audio.ended);
      musicPrompt.hidden = !audio || introVisible || !ready || playing;
    }

    musicPrompt.addEventListener('click', (event) => {
      event.preventDefault();
      const audio = app.querySelector('audio');
      if (audio && audio.paused) audio.play().catch(() => {});
      musicPrompt.hidden = true;
    });

    const musicPromptTimer = setInterval(syncMusicPrompt, 400);
    syncMusicPrompt();

    document.addEventListener('visibilitychange', () => {
      active = !document.hidden;
      if (active) raf = requestAnimationFrame(frame);
      else cancelAnimationFrame(raf);
    });
    window.addEventListener(
      'pagehide',
      () => {
        clearInterval(heartWatcher);
        clearInterval(musicPromptTimer);
      },
      { once: true },
    );

    if (!reduceMotion) raf = requestAnimationFrame(frame);
    else {
      for (const particle of particles) {
        if (particle.kind === 'heart') drawHeart(particle.x, particle.y, particle.size, 0.18);
        else drawStar(particle.x, particle.y, particle.size, 0.18, false);
      }
    }
    return true;
  }

  function bootExperience() {
    if (mountExperience()) return;
    const observer = new MutationObserver(() => {
      if (mountExperience()) observer.disconnect();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootExperience, { once: true });
  } else {
    bootExperience();
  }
})();
