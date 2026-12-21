(function mountCinematicIntro() {
  const params = new URLSearchParams(window.location.search);
  if (params.has('preview') || params.has('quick') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const PHASE = {
    origin: 'origin',
    beam: 'beam',
    reveal: 'reveal',
    ready: 'ready',
    closing: 'closing',
  };
  const BEAM_START = 350;
  const REVEAL_START = 3300;
  const READY_AT = 5500;
  const ENTER_DELAY = 1250;
  const VERTEX_SHADER = `
    attribute vec3 a_position;
    attribute vec3 a_color;
    attribute float a_size;
    attribute float a_t;
    attribute float a_mode;
    attribute float a_phase;
    attribute float a_alpha;

    uniform mat4 u_projection;
    uniform mat4 u_view;
    uniform float u_rotation;
    uniform float u_progress;
    uniform float u_time;
    uniform float u_pixelRatio;
    uniform float u_sizeScale;
    uniform float u_alphaScale;

    varying vec3 v_color;
    varying float v_alpha;

    void main() {
      vec3 position = a_position;
      if (a_mode < 1.5) {
        float c = cos(u_rotation);
        float s = sin(u_rotation);
        position.xz = mat2(c, -s, s, c) * position.xz;
      }

      float appear = smoothstep(0.0, 0.055, u_progress - a_t);
      if (a_mode > 0.5 && a_mode < 1.5) {
        float distanceToHead = abs(a_t - u_progress);
        appear = 1.0 - smoothstep(0.018, 0.085, distanceToHead);
      } else if (a_mode > 1.5) {
        position.x = mod(position.x + u_time * 0.075 + a_phase, 13.0) - 6.5;
        position.y = mod(position.y + u_time * 0.14 + a_phase, 10.0) - 5.0;
        appear = 1.0;
      }

      vec4 viewPosition = u_view * vec4(position, 1.0);
      gl_Position = u_projection * viewPosition;
      float perspective = clamp(8.0 / max(0.5, -viewPosition.z), 0.35, 2.0);
      gl_PointSize = max(1.0, a_size * u_sizeScale * u_pixelRatio * perspective);
      v_color = a_color;
      v_alpha =
        a_alpha *
        appear *
        u_alphaScale *
        (0.74 + 0.26 * sin(u_time * 2.1 + a_phase));
    }
  `;
  const FRAGMENT_SHADER = `
    precision mediump float;

    varying vec3 v_color;
    varying float v_alpha;

    void main() {
      vec2 centered = gl_PointCoord - vec2(0.5);
      float distanceToCenter = length(centered) * 2.0;
      if (distanceToCenter > 1.0 || v_alpha <= 0.002) discard;

      float core = exp(-distanceToCenter * distanceToCenter * 7.5);
      float halo = pow(max(0.0, 1.0 - distanceToCenter), 2.2);
      float rays =
        max(0.0, 1.0 - min(abs(centered.x), abs(centered.y)) * 15.0) *
        max(0.0, 1.0 - distanceToCenter);
      vec3 color = v_color * (core * 1.65 + halo * 0.72 + rays * 0.24);
      gl_FragColor = vec4(color, (core + halo * 0.32 + rays * 0.12) * v_alpha);
    }
  `;

  let mounted = false;
  let teardown = null;

  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
  const smoothstep = (edge0, edge1, value) => {
    const t = clamp((value - edge0) / Math.max(0.0001, edge1 - edge0));
    return t * t * (3 - 2 * t);
  };

  function randomGenerator(seed) {
    let value = seed >>> 0;
    return () => {
      value += 0x6d2b79f5;
      let next = value;
      next = Math.imul(next ^ (next >>> 15), next | 1);
      next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
      return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createMatrix() {
    return new Float32Array(16);
  }

  function perspective(out, fov, aspect, near, far) {
    const f = 1 / Math.tan(fov / 2);
    out.fill(0);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) / (near - far);
    out[11] = -1;
    out[14] = (2 * far * near) / (near - far);
    return out;
  }

  function lookAt(out, eye, target, up) {
    let z0 = eye[0] - target[0];
    let z1 = eye[1] - target[1];
    let z2 = eye[2] - target[2];
    const zLength = Math.hypot(z0, z1, z2) || 1;
    z0 /= zLength;
    z1 /= zLength;
    z2 /= zLength;

    let x0 = up[1] * z2 - up[2] * z1;
    let x1 = up[2] * z0 - up[0] * z2;
    let x2 = up[0] * z1 - up[1] * z0;
    const xLength = Math.hypot(x0, x1, x2) || 1;
    x0 /= xLength;
    x1 /= xLength;
    x2 /= xLength;

    const y0 = z1 * x2 - z2 * x1;
    const y1 = z2 * x0 - z0 * x2;
    const y2 = z0 * x1 - z1 * x0;
    out[0] = x0;
    out[1] = y0;
    out[2] = z0;
    out[3] = 0;
    out[4] = x1;
    out[5] = y1;
    out[6] = z1;
    out[7] = 0;
    out[8] = x2;
    out[9] = y2;
    out[10] = z2;
    out[11] = 0;
    out[12] = -(x0 * eye[0] + x1 * eye[1] + x2 * eye[2]);
    out[13] = -(y0 * eye[0] + y1 * eye[1] + y2 * eye[2]);
    out[14] = -(z0 * eye[0] + z1 * eye[1] + z2 * eye[2]);
    out[15] = 1;
    return out;
  }

  function createMarkup() {
    const sourceWish = document.querySelector('.intro-copy p');
    const wish = sourceWish?.textContent?.trim() || '愿今夜的每一束光，都替我拥抱你。';
    const section = document.createElement('section');
    section.className = 'cinematic-intro';
    section.dataset.phase = PHASE.origin;
    section.setAttribute('aria-label', '光束圣诞树开场');
    section.innerHTML = [
      '<div class="cinematic-backdrop" aria-hidden="true"></div>',
      '<canvas class="cinematic-intro-canvas" data-renderer="webgl" aria-hidden="true"></canvas>',
      '<div class="cinematic-aurora" aria-hidden="true"></div>',
      '<div class="cinematic-grain" aria-hidden="true"></div>',
      '<div class="cinematic-vignette" aria-hidden="true"></div>',
      '<div class="cinematic-star" aria-hidden="true"><i></i><i></i></div>',
      '<div class="cinematic-comet" aria-hidden="true"><i></i></div>',
      '<div class="cinematic-preload" aria-hidden="true"><span>LIGHTING THE NIGHT</span><i></i></div>',
      '<header class="cinematic-intro-head">',
      '<span class="cinematic-mark"><i></i>AURORA NOËL</span>',
      '<button class="cinematic-intro-skip" type="button">跳过 <span aria-hidden="true">↗</span></button>',
      '</header>',
      '<div class="cinematic-copy">',
      '<span class="cinematic-kicker">A TREE MADE OF STARLIGHT</span>',
      '<h1>Merry <em>Christmas</em></h1>',
      `<p>${wish}</p>`,
      '</div>',
      '<div class="cinematic-progress" aria-live="polite">',
      '<span class="cinematic-progress-dot"></span>',
      '<span class="cinematic-progress-text">一束光正在醒来</span>',
      '</div>',
      '<div class="cinematic-enter">',
      '<button class="cinematic-intro-enter" type="button">',
      '<span class="cinematic-enter-star" aria-hidden="true">✦</span>',
      '<span class="cinematic-enter-copy"><b>点亮圣诞树</b><small>点击任意位置进入</small></span>',
      '<span class="cinematic-enter-arrow" aria-hidden="true">→</span>',
      '</button>',
      '</div>',
      '<div class="cinematic-entry-flare" aria-hidden="true"></div>',
    ].join('');
    return section;
  }

  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) || 'Shader compilation failed');
    }
    return shader;
  }

  function createProgram(gl) {
    const program = gl.createProgram();
    gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER));
    gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'Shader linking failed');
    }
    return program;
  }

  function mount() {
    if (mounted || !document.querySelector('.app .intro')) return;
    mounted = true;
    document.documentElement.dataset.cinematicIntro = 'active';

    const section = createMarkup();
    const canvas = section.querySelector('canvas');
    const backdrop = section.querySelector('.cinematic-backdrop');
    const skipButton = section.querySelector('.cinematic-intro-skip');
    const enterButton = section.querySelector('.cinematic-intro-enter');
    const progressText = section.querySelector('.cinematic-progress-text');
    const comet = section.querySelector('.cinematic-comet');
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      canvas.dataset.renderer = 'webgl-unavailable';
      document.body.appendChild(section);
      return;
    }
    document.body.appendChild(section);

    const program = createProgram(gl);
    const positionBuffer = gl.createBuffer();
    const colorBuffer = gl.createBuffer();
    const sizeBuffer = gl.createBuffer();
    const tBuffer = gl.createBuffer();
    const modeBuffer = gl.createBuffer();
    const phaseBuffer = gl.createBuffer();
    const alphaBuffer = gl.createBuffer();
    const projection = createMatrix();
    const view = createMatrix();
    const uniforms = {
      projection: gl.getUniformLocation(program, 'u_projection'),
      view: gl.getUniformLocation(program, 'u_view'),
      rotation: gl.getUniformLocation(program, 'u_rotation'),
      progress: gl.getUniformLocation(program, 'u_progress'),
      time: gl.getUniformLocation(program, 'u_time'),
      pixelRatio: gl.getUniformLocation(program, 'u_pixelRatio'),
      sizeScale: gl.getUniformLocation(program, 'u_sizeScale'),
      alphaScale: gl.getUniformLocation(program, 'u_alphaScale'),
    };
    const attributes = {
      position: gl.getAttribLocation(program, 'a_position'),
      color: gl.getAttribLocation(program, 'a_color'),
      size: gl.getAttribLocation(program, 'a_size'),
      t: gl.getAttribLocation(program, 'a_t'),
      mode: gl.getAttribLocation(program, 'a_mode'),
      phase: gl.getAttribLocation(program, 'a_phase'),
      alpha: gl.getAttribLocation(program, 'a_alpha'),
    };
    let particleCount = 0;
    let frame = 0;
    let width = 1;
    let height = 1;
    let dpr = 1;
    let startedAt = performance.now();
    let sceneTime = 0;
    let phase = PHASE.origin;
    let ready = false;
    let closing = false;
    let started = false;
    let removeTimer = 0;
    let sourceTimer = 0;
    let startTimer = 0;
    let lastDraw = 0;
    const treeBaseY = -2.75;
    const treeHeight = 6.0;
    const treeBaseRadius = 1.9;

    function addVertex(buffers, position, color, size, t, mode, phaseValue, alpha) {
      buffers.position.push(position[0], position[1], position[2]);
      buffers.color.push(color[0], color[1], color[2]);
      buffers.size.push(size);
      buffers.t.push(t);
      buffers.mode.push(mode);
      buffers.phase.push(phaseValue);
      buffers.alpha.push(alpha);
    }

    function buildGeometry() {
      const random = randomGenerator(20261208);
      const buffers = {
        position: [],
        color: [],
        size: [],
        t: [],
        mode: [],
        phase: [],
        alpha: [],
      };
      const narrow = width < 760;
      const baseY = treeBaseY;
      const baseRadius = treeBaseRadius;
      const turns = Math.PI * 13.5;
      const treeBudget = narrow ? 4100 : 6200;

      for (let index = 0; index < treeBudget; index += 1) {
        const t = random();
        const canopy = index % 3 === 0;
        const radius =
          baseRadius *
          Math.pow(1 - t, 0.8) *
          (canopy ? 0.16 + Math.sqrt(random()) * 0.84 : 0.91 + random() * 0.08);
        const angle = canopy ? random() * Math.PI * 2 : t * turns + (random() - 0.5) * 0.08;
        const y = baseY + t * treeHeight + (canopy ? (random() - 0.5) * 0.12 : 0);
        const warm = random();
        const color = canopy
          ? warm > 0.72
            ? [0.56, 1.0, 0.73]
            : [0.1, 0.62, 0.4]
          : warm > 0.45
            ? [1.0, 0.72, 0.32]
            : [0.32, 1.0, 0.78];
        addVertex(
          buffers,
          [Math.cos(angle) * radius, y, Math.sin(angle) * radius],
          color,
          canopy ? 0.55 + random() * 1.5 : 1.0 + Math.pow(random(), 2) * 2.8,
          t,
          0,
          random() * Math.PI * 2,
          canopy ? 0.25 + random() * 0.52 : 0.55 + random() * 0.4,
        );
      }

      const ornamentCount = narrow ? 72 : 116;
      for (let index = 0; index < ornamentCount; index += 1) {
        const t = 0.08 + random() * 0.84;
        const radius = baseRadius * Math.pow(1 - t, 0.8) * (0.56 + random() * 0.32);
        const angle = random() * Math.PI * 2;
        addVertex(
          buffers,
          [Math.cos(angle) * radius, baseY + t * treeHeight, Math.sin(angle) * radius],
          random() > 0.36 ? [1.0, 0.55, 0.2] : [1.0, 0.18, 0.2],
          5.5 + random() * 5.2,
          t,
          0,
          random() * Math.PI * 2,
          0.82,
        );
      }

      const beamCount = 420;
      for (let index = 0; index < beamCount; index += 1) {
        const t = index / (beamCount - 1);
        const radius = baseRadius * Math.pow(1 - t, 0.8);
        const angle = t * turns;
        addVertex(
          buffers,
          [Math.cos(angle) * radius, baseY + t * treeHeight, Math.sin(angle) * radius],
          [1.0, 0.94, 0.72],
          5.2 + (index % 9) * 0.6,
          t,
          1,
          index * 0.21,
          0.95,
        );
      }

      const snowCount = narrow ? 240 : 520;
      for (let index = 0; index < snowCount; index += 1) {
        addVertex(
          buffers,
          [(random() - 0.5) * 13, (random() - 0.5) * 10, -4 + random() * 7],
          [0.74, 1.0, 0.94],
          0.6 + random() * 2.0,
          1,
          2,
          random() * Math.PI * 2,
          0.15 + random() * 0.55,
        );
      }

      particleCount = buffers.size.length;
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(buffers.position), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(buffers.color), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, sizeBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(buffers.size), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, tBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(buffers.t), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, modeBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(buffers.mode), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, phaseBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(buffers.phase), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, alphaBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(buffers.alpha), gl.STATIC_DRAW);
    }

    function bindAttribute(buffer, location, size) {
      if (location < 0) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
    }

    function resize() {
      const rect = section.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, width < 760 ? 1.5 : 1.35);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      perspective(projection, (39 * Math.PI) / 180, width / height, 0.1, 40);
      projection[8] = width < 760 ? 0 : -0.12;
      const cameraZ = width < 760 ? 11.2 : 9.4;
      lookAt(view, [0, 0.2, cameraZ], [0, 0.15, 0], [0, 1, 0]);
      buildGeometry();
    }

    function setPhase(nextPhase, message) {
      if (phase === nextPhase || closing) return;
      phase = nextPhase;
      section.dataset.phase = nextPhase;
      if (message) progressText.textContent = message;
    }

    function projectPoint(position, rotation) {
      const cosine = Math.cos(rotation);
      const sine = Math.sin(rotation);
      const x = position[0] * cosine + position[2] * sine;
      const y = position[1];
      const z = position[2] * cosine - position[0] * sine;
      const viewX = view[0] * x + view[4] * y + view[8] * z + view[12];
      const viewY = view[1] * x + view[5] * y + view[9] * z + view[13];
      const viewZ = view[2] * x + view[6] * y + view[10] * z + view[14];
      const clipX = projection[0] * viewX + projection[4] * viewY + projection[8] * viewZ;
      const clipY = projection[1] * viewX + projection[5] * viewY + projection[9] * viewZ;
      const clipW = projection[3] * viewX + projection[7] * viewY + projection[11] * viewZ;
      const ndcX = clipX / Math.max(0.0001, clipW);
      const ndcY = clipY / Math.max(0.0001, clipW);
      return {
        x: (ndcX * 0.5 + 0.5) * width,
        y: (0.5 - ndcY * 0.5) * height,
      };
    }

    function draw(time) {
      if (!started) return;
      if (closing && section.classList.contains('is-closing')) {
        cancelAnimationFrame(frame);
        return;
      }
      if (ready && !closing && time - lastDraw < 32) {
        frame = requestAnimationFrame(draw);
        return;
      }
      lastDraw = time;
      sceneTime = time - startedAt;
      const progress = smoothstep(BEAM_START, READY_AT, sceneTime);
      const ambientReveal = smoothstep(REVEAL_START, READY_AT, sceneTime);
      backdrop.style.opacity = String(0.94 + ambientReveal * 0.06);
      section.style.setProperty('--tree-reveal', String(progress));
      section.style.setProperty('--star-scale', String(0.3 + progress * 0.72));
      if (progress > 0.002 && progress < 0.998) {
        const angle = progress * Math.PI * 13.5;
        const radius = treeBaseRadius * Math.pow(1 - progress, 0.8);
        const point = projectPoint(
          [Math.cos(angle) * radius, treeBaseY + progress * treeHeight, Math.sin(angle) * radius],
          time * 0.00018,
        );
        comet.style.opacity = '1';
        comet.style.transform = `translate3d(${point.x}px, ${point.y}px, 0) translate(-50%, -50%) scale(${0.82 + Math.sin(time * 0.008) * 0.12})`;
      } else {
        comet.style.opacity = '0';
      }

      if (sceneTime < BEAM_START) {
        setPhase(PHASE.origin, '一束光正在醒来');
      } else if (progress < 0.985) {
        setPhase(PHASE.beam, '星光沿冬夜盘旋而上');
      } else if (!ready) {
        ready = true;
        setPhase(PHASE.ready, '光树已经长成 · 等你点亮');
        section.dataset.ready = 'true';
      } else {
        setPhase(PHASE.reveal, '光树已经长成 · 等你点亮');
      }

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.uniformMatrix4fv(uniforms.projection, false, projection);
      gl.uniformMatrix4fv(uniforms.view, false, view);
      gl.uniform1f(uniforms.rotation, time * 0.00018);
      gl.uniform1f(uniforms.progress, progress);
      gl.uniform1f(uniforms.time, time * 0.001);
      gl.uniform1f(uniforms.pixelRatio, dpr * (height / 900));

      bindAttribute(positionBuffer, attributes.position, 3);
      bindAttribute(colorBuffer, attributes.color, 3);
      bindAttribute(sizeBuffer, attributes.size, 1);
      bindAttribute(tBuffer, attributes.t, 1);
      bindAttribute(modeBuffer, attributes.mode, 1);
      bindAttribute(phaseBuffer, attributes.phase, 1);
      bindAttribute(alphaBuffer, attributes.alpha, 1);

      gl.uniform1f(uniforms.sizeScale, 3.2);
      gl.uniform1f(uniforms.alphaScale, 0.13);
      gl.drawArrays(gl.POINTS, 0, particleCount);
      gl.uniform1f(uniforms.sizeScale, 1);
      gl.uniform1f(uniforms.alphaScale, 1);
      gl.drawArrays(gl.POINTS, 0, particleCount);
      frame = requestAnimationFrame(draw);
    }

    function finish() {
      if (closing) return;
      closing = true;
      section.classList.add('is-closing');
      document.documentElement.dataset.cinematicEntering = 'true';
      document.querySelector('.intro-skip')?.click();
      removeTimer = window.setTimeout(() => {
        cancelAnimationFrame(frame);
        section.remove();
        delete document.documentElement.dataset.cinematicIntro;
        delete document.documentElement.dataset.cinematicEntering;
      }, 40);
    }

    function enterExperience() {
      if (!ready || closing) return;
      closing = true;
      section.classList.add('is-entering');
      section.dataset.phase = 'transitioning';
      document.documentElement.dataset.cinematicEntering = 'true';
      progressText.textContent = '进入我们的圣诞夜';
      sourceTimer = window.setTimeout(() => document.querySelector('.intro-skip')?.click(), 80);
      removeTimer = window.setTimeout(() => {
        cancelAnimationFrame(frame);
        section.remove();
        delete document.documentElement.dataset.cinematicIntro;
        delete document.documentElement.dataset.cinematicEntering;
      }, ENTER_DELAY);
    }

    function onPointerMove(event) {
      const x = event.clientX / Math.max(1, width) - 0.5;
      const y = event.clientY / Math.max(1, height) - 0.5;
      canvas.style.transform = `scale(1.01) translate(${x * -5}px, ${y * -4}px)`;
    }

    function onKeyDown(event) {
      if (event.key === 'Escape') finish();
    }

    function startAnimation() {
      if (started || closing) return;
      started = true;
      window.clearTimeout(startTimer);
      section.classList.add('is-started');
      startedAt = performance.now();
      frame = requestAnimationFrame(draw);
    }

    skipButton.addEventListener('click', (event) => {
      event.stopPropagation();
      finish();
    });
    enterButton.addEventListener('click', (event) => {
      event.stopPropagation();
      enterExperience();
    });
    section.addEventListener('click', (event) => {
      if (!event.target.closest('.cinematic-intro-skip')) enterExperience();
    });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('resize', resize);
    document.addEventListener('keydown', onKeyDown);
    resize();
    if (document.documentElement.dataset.worldReady === 'true') {
      startAnimation();
    } else {
      window.addEventListener('nana:world-ready', startAnimation, { once: true });
      startTimer = window.setTimeout(startAnimation, 4500);
    }

    teardown = () => {
      window.clearTimeout(removeTimer);
      window.clearTimeout(sourceTimer);
      window.clearTimeout(startTimer);
      cancelAnimationFrame(frame);
      window.removeEventListener('nana:world-ready', startAnimation);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', resize);
      document.removeEventListener('keydown', onKeyDown);
      section.remove();
      delete document.documentElement.dataset.cinematicIntro;
      delete document.documentElement.dataset.cinematicEntering;
    };
  }

  function boot() {
    if (mounted) return;
    if (document.querySelector('.app .intro')) {
      mount();
      return;
    }
    const observer = new MutationObserver(() => {
      if (!document.querySelector('.app .intro')) return;
      observer.disconnect();
      mount();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  window.addEventListener('pagehide', () => teardown?.(), { once: true });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
