/* ==========================================================================
   BA Command Center — Hero Animation, Theme, Workspace & History Controller
   ========================================================================== */

(function () {
  'use strict';

  const API_BASE = window.location.origin.startsWith('http')
    ? `${window.location.origin}/api`
    : 'http://localhost:8000/api';

  const HERO_CONFIG = {
    entranceMs: 2000,
    sparkStartMs: 2400,
    parallaxMaxX: 14,
    parallaxMaxY: 10,
    scrollClosePx: 46,
    sparkWords: ['reqs', 'API', 'user', 'login', 'SSO', 'scope', 'role', 'export']
  };

  const DOC_TYPE_KEYS = Object.keys(AGENT_CONFIGS).filter(k => k !== 'auto');

  const $ = id => document.getElementById(id);

  const state = {
    token: localStorage.getItem('ba_token') || null,
    username: localStorage.getItem('ba_username') || '',
    theme: null,
    selectedType: 'auto',
    detectedType: null,
    attachedFile: null,
    lastResult: null,
    lastAgent: null,
    isOnline: false,
    apiKeyConfigured: false,
    localHistory: JSON.parse(localStorage.getItem('ba_local_history') || '[]'),
    serverHistory: [],
    authMode: 'login',
    detectTimer: null,
    draftingTimer: null,
    isGenerating: false
  };

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // =========================================================================
  // 1. THEME (Light default, Spotlight dark mode, prefers-color-scheme)
  // =========================================================================
  function initTheme() {
    const saved = localStorage.getItem('ba_theme');
    if (saved === 'spotlight' || saved === 'light') {
      applyTheme(saved, false);
    } else {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      applyTheme(prefersDark ? 'spotlight' : 'light', false);
    }

    $('btn-spotlight')?.addEventListener('click', () => {
      const next = state.theme === 'spotlight' ? 'light' : 'spotlight';
      applyTheme(next, true);
    });
  }

  function applyTheme(theme, persist) {
    state.theme = theme;
    if (theme === 'spotlight') {
      document.documentElement.setAttribute('data-theme', 'spotlight');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    if (persist) {
      localStorage.setItem('ba_theme', theme);
    }
    const btn = $('btn-spotlight');
    if (btn) {
      btn.setAttribute('aria-pressed', theme === 'spotlight' ? 'true' : 'false');
    }
  }

  // =========================================================================
  // 2. HERO ("Human meets Machine": parallax, scroll, replay, spark canvas)
  // =========================================================================
  const heroController = (() => {
    const hero = $('hero');
    const canvas = $('spark-canvas');
    const ctx = canvas ? canvas.getContext('2d') : null;
    const parallaxHuman = $('hand-parallax-human');
    const parallaxRobot = $('hand-parallax-robot');
    const scrollHuman = $('hand-scroll-human');
    const scrollRobot = $('hand-scroll-robot');
    const haloWrap = $('hero-halo-wrap');
    const tipHuman = $('tip-human');
    const tipRobot = $('tip-robot');

    let rafId = null;
    let isHeroVisible = true;
    let introStartedAt = performance.now();
    let lastSpawnAt = 0;
    let targetPx = 0;
    let targetPy = 0;
    let currentPx = 0;
    let currentPy = 0;
    let particles = [];
    let canvasWidth = 0;
    let canvasHeight = 0;

    function installImageFallbacks() {
      const setupFallback = (imgId, side) => {
        const img = $(imgId);
        if (!img) return;
        img.addEventListener('error', () => {
          // TODO: replace SVG fallback with transparent PNGs in frontend/assets/
          const svgNS = 'http://www.w3.org/2000/svg';
          const svg = document.createElementNS(svgNS, 'svg');
          svg.setAttribute('viewBox', '0 0 420 160');
          svg.setAttribute('class', 'hand-img');
          svg.setAttribute('aria-hidden', 'true');
          const path = document.createElementNS(svgNS, 'path');
          if (side === 'human') {
            path.setAttribute('d', 'M0,96 C90,82 180,58 258,54 L396,62 C412,64 414,80 396,84 L298,86 C322,102 332,126 312,138 C294,148 268,128 244,116 C224,132 194,136 160,124 L0,136 Z');
            path.setAttribute('fill', '#e0b394');
          } else {
            path.setAttribute('d', 'M420,96 C330,82 240,58 162,54 L24,62 C8,64 6,80 24,84 L122,86 C98,102 88,126 108,138 C126,148 152,128 176,116 C196,132 226,136 260,124 L420,136 Z');
            path.setAttribute('fill', '#b7c0ca');
          }
          svg.appendChild(path);
          img.replaceWith(svg);
        }, { once: true });
      };
      setupFallback('img-hand-human', 'human');
      setupFallback('img-hand-robot', 'robot');
    }

    function resizeCanvas() {
      if (!hero || !canvas || !ctx) return;
      const rect = hero.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvasWidth = rect.width;
      canvasHeight = rect.height;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function getTipCoords() {
      if (!hero || !tipHuman || !tipRobot) return null;
      const heroRect = hero.getBoundingClientRect();
      const hRect = tipHuman.getBoundingClientRect();
      const rRect = tipRobot.getBoundingClientRect();
      return {
        x1: hRect.left - heroRect.left + hRect.width / 2,
        y1: hRect.top - heroRect.top + hRect.height / 2,
        x2: rRect.left - heroRect.left + rRect.width / 2,
        y2: rRect.top - heroRect.top + rRect.height / 2
      };
    }

    function spawnParticle(now) {
      const word = HERO_CONFIG.sparkWords[Math.floor(Math.random() * HERO_CONFIG.sparkWords.length)];
      particles.push({
        word,
        bornAt: now,
        duration: 1800 + Math.random() * 650,
        arcLift: -28 - Math.random() * 34,
        jitterY: (Math.random() - 0.5) * 14,
        size: 11 + Math.random() * 2
      });
    }

    function getAccentRgb() {
      return state.theme === 'spotlight' ? '154, 140, 255' : '111, 92, 240';
    }

    function getInkRgb() {
      return state.theme === 'spotlight' ? '242, 244, 248' : '18, 21, 27';
    }

    function updateScrollEffects() {
      if (!hero || reducedMotion.matches) return;
      const rect = hero.getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, -rect.top / Math.max(1, rect.height * 0.75)));
      const shift = (progress * HERO_CONFIG.scrollClosePx).toFixed(2);
      if (scrollHuman) scrollHuman.style.setProperty('--scroll-x', `${shift}px`);
      if (scrollRobot) scrollRobot.style.setProperty('--scroll-x', `${-shift}px`);
      if (haloWrap) haloWrap.style.setProperty('--halo-scroll-scale', (1 + progress * 0.22).toFixed(3));
    }

    function tick(now) {
      if (!isHeroVisible || document.hidden || reducedMotion.matches) {
        rafId = null;
        return;
      }

      // Smooth mouse parallax interpolation
      currentPx += (targetPx - currentPx) * 0.1;
      currentPy += (targetPy - currentPy) * 0.1;
      if (parallaxHuman) {
        parallaxHuman.style.setProperty('--px', `${currentPx.toFixed(2)}px`);
        parallaxHuman.style.setProperty('--py', `${currentPy.toFixed(2)}px`);
      }
      if (parallaxRobot) {
        parallaxRobot.style.setProperty('--px', `${(-currentPx * 0.85).toFixed(2)}px`);
        parallaxRobot.style.setProperty('--py', `${(currentPy * 0.85).toFixed(2)}px`);
      }

      // Spark canvas rendering after 2.4s delay
      if (ctx && canvas) {
        ctx.clearRect(0, 0, canvasWidth, canvasHeight);
        const elapsed = now - introStartedAt;
        if (elapsed >= HERO_CONFIG.sparkStartMs) {
          const tips = getTipCoords();
          if (tips) {
            const accent = getAccentRgb();
            const ink = getInkRgb();

            // Soft pulsing radial glow between the fingertips
            const midX = (tips.x1 + tips.x2) / 2;
            const midY = (tips.y1 + tips.y2) / 2;
            const pulse = 0.55 + 0.45 * Math.sin(now * 0.0036);
            const glowRadius = 38 + pulse * 18;
            const grad = ctx.createRadialGradient(midX, midY, 2, midX, midY, glowRadius);
            grad.addColorStop(0, `rgba(${accent}, ${(0.34 * pulse).toFixed(3)})`);
            grad.addColorStop(0.5, `rgba(${accent}, ${(0.12 * pulse).toFixed(3)})`);
            grad.addColorStop(1, `rgba(${accent}, 0)`);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(midX, midY, glowRadius, 0, Math.PI * 2);
            ctx.fill();

            if (now - lastSpawnAt >= 360) {
              spawnParticle(now);
              lastSpawnAt = now;
            }

            const cx = midX;
            const cy = midY;
            particles = particles.filter(p => now - p.bornAt < p.duration);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            for (const p of particles) {
              const t = Math.min(1, (now - p.bornAt) / p.duration);
              const inv = 1 - t;
              const ctrlY = cy + p.arcLift + p.jitterY;
              const x = inv * inv * tips.x1 + 2 * inv * t * cx + t * t * tips.x2;
              const y = inv * inv * tips.y1 + 2 * inv * t * ctrlY + t * t * tips.y2;

              const fadeIn = Math.min(1, t / 0.14);
              const fadeOut = t > 0.84 ? Math.max(0, (1 - t) / 0.16) : 1;
              const alpha = fadeIn * fadeOut;

              if (t < 0.5) {
                const wordAlpha = alpha * (1 - Math.max(0, (t - 0.34) / 0.16));
                ctx.font = `500 ${p.size.toFixed(1)}px Inter, sans-serif`;
                ctx.fillStyle = `rgba(${ink}, ${(wordAlpha * 0.78).toFixed(3)})`;
                ctx.fillText(p.word, x, y);
              } else {
                const dotScale = Math.min(1, (t - 0.5) / 0.12);
                const radius = 2.6 + dotScale * 1.4;
                ctx.shadowColor = `rgba(${accent}, 0.85)`;
                ctx.shadowBlur = 10;
                ctx.fillStyle = `rgba(${accent}, ${(alpha * 0.95).toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(x, y, radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.shadowBlur = 0;
              }
            }
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    }

    function startLoop() {
      if (reducedMotion.matches || rafId !== null || !isHeroVisible || document.hidden) return;
      rafId = requestAnimationFrame(tick);
    }

    function replayIntro() {
      if (!hero) return;
      particles = [];
      lastSpawnAt = 0;
      introStartedAt = performance.now();
      if (ctx) ctx.clearRect(0, 0, canvasWidth, canvasHeight);
      if (reducedMotion.matches) return;
      hero.classList.remove('is-animated');
      void hero.offsetWidth;
      hero.classList.add('is-animated');
      startLoop();
    }

    function init() {
      installImageFallbacks();
      resizeCanvas();

      window.addEventListener('resize', resizeCanvas, { passive: true });
      window.addEventListener('scroll', updateScrollEffects, { passive: true });

      if (hero) {
        hero.addEventListener('pointermove', e => {
          if (reducedMotion.matches) return;
          const rect = hero.getBoundingClientRect();
          const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
          const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
          targetPx = nx * HERO_CONFIG.parallaxMaxX;
          targetPy = ny * HERO_CONFIG.parallaxMaxY;
        }, { passive: true });

        hero.addEventListener('pointerleave', () => {
          targetPx = 0;
          targetPy = 0;
        });

        const io = new IntersectionObserver(entries => {
          isHeroVisible = entries[0]?.isIntersecting ?? true;
          if (isHeroVisible) startLoop();
        }, { threshold: 0.02 });
        io.observe(hero);
      }

      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && isHeroVisible) startLoop();
      });

      $('btn-replay-intro')?.addEventListener('click', replayIntro);
      $('btn-start-analysing')?.addEventListener('click', () => {
        const target = state.token ? $('workspace') : $('auth-section');
        target?.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth' });
        if (state.token) {
          setTimeout(() => $('main-input')?.focus({ preventScroll: true }), 350);
        } else {
          setTimeout(() => $('auth-username')?.focus({ preventScroll: true }), 350);
        }
      });

      updateScrollEffects();
      startLoop();
    }

    return { init, replayIntro };
  })();

  // =========================================================================
  // 3. AUTHENTICATION & SESSION HANDLING
  // =========================================================================
  function getHeaders(isJson = true) {
    const h = {};
    if (isJson) h['Content-Type'] = 'application/json';
    if (state.token) h['Authorization'] = `Bearer ${state.token}`;
    return h;
  }

  function updateAuthUI() {
    const loggedIn = Boolean(state.token);
    $('auth-section')?.classList.toggle('hidden', loggedIn);
    $('workspace')?.classList.toggle('hidden', !loggedIn);
    $('nav-history')?.classList.toggle('hidden', !loggedIn);

    const navAuthBtn = $('nav-auth-btn');
    if (navAuthBtn) {
      navAuthBtn.textContent = loggedIn ? `Sign out (${state.username || 'user'})` : 'Sign in';
    }
  }

  function handleUnauthorized(friendlyMsg) {
    state.token = null;
    state.username = '';
    localStorage.removeItem('ba_token');
    localStorage.removeItem('ba_username');
    updateAuthUI();
    if (friendlyMsg) {
      const errBox = $('auth-error');
      if (errBox) {
        errBox.textContent = friendlyMsg;
        errBox.classList.remove('hidden');
      }
      toast(friendlyMsg, 'error');
      $('auth-section')?.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    }
  }

  async function verifySession() {
    if (!state.token) {
      updateAuthUI();
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/me`, { headers: getHeaders(false) });
      if (res.status === 401) {
        handleUnauthorized('Your session expired. Please sign in again.');
        return;
      }
      if (res.ok) {
        const data = await res.json();
        state.username = data.username || state.username;
        localStorage.setItem('ba_username', state.username);
        updateAuthUI();
        refreshHistory();
      }
    } catch {
      updateAuthUI();
    }
  }

  function initAuth() {
    const tabLogin = $('tab-login');
    const tabRegister = $('tab-register');
    const submitBtn = $('btn-auth-submit');
    const errBox = $('auth-error');

    const setMode = mode => {
      state.authMode = mode;
      tabLogin?.classList.toggle('active', mode === 'login');
      tabRegister?.classList.toggle('active', mode === 'register');
      tabLogin?.setAttribute('aria-selected', mode === 'login' ? 'true' : 'false');
      tabRegister?.setAttribute('aria-selected', mode === 'register' ? 'true' : 'false');
      if (submitBtn) submitBtn.textContent = mode === 'login' ? 'Sign in' : 'Create account';
      errBox?.classList.add('hidden');
    };

    tabLogin?.addEventListener('click', () => setMode('login'));
    tabRegister?.addEventListener('click', () => setMode('register'));

    $('btn-demo-user')?.addEventListener('click', () => {
      setMode('login');
      $('auth-username').value = 'analyst';
      $('auth-password').value = 'demo123';
      toast('Standard demo credentials filled in', 'success');
    });

    $('nav-auth-btn')?.addEventListener('click', () => {
      if (state.token) {
        handleUnauthorized();
        toast('Signed out', 'success');
      } else {
        $('auth-section')?.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth' });
        $('auth-username')?.focus({ preventScroll: true });
      }
    });

    $('nav-workspace')?.addEventListener('click', () => {
      const target = state.token ? $('workspace') : $('auth-section');
      target?.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    });

    $('auth-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      errBox?.classList.add('hidden');
      const username = ($('auth-username')?.value || '').trim();
      const password = ($('auth-password')?.value || '').trim();

      if (!username || !password) {
        if (errBox) {
          errBox.textContent = 'Please enter both your username and password.';
          errBox.classList.remove('hidden');
        }
        return;
      }

      if (submitBtn) submitBtn.disabled = true;

      try {
        if (state.authMode === 'register') {
          const regRes = await fetch(`${API_BASE}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
          });
          const regData = await regRes.json().catch(() => ({}));
          if (!regRes.ok) {
            throw new Error(regData.detail || 'Could not create that account.');
          }
        }

        const form = new URLSearchParams();
        form.append('username', username);
        form.append('password', password);
        const loginRes = await fetch(`${API_BASE}/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form
        });
        const loginData = await loginRes.json().catch(() => ({}));
        if (!loginRes.ok) {
          throw new Error(loginData.detail || 'Incorrect username or password.');
        }

        state.token = loginData.access_token;
        state.username = username;
        localStorage.setItem('ba_token', state.token);
        localStorage.setItem('ba_username', username);
        updateAuthUI();
        refreshHistory();
        toast('Signed in', 'success');
        $('workspace')?.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth' });
      } catch (err) {
        if (errBox) {
          errBox.textContent = err.message || 'Sign-in failed. Please try again.';
          errBox.classList.remove('hidden');
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }

  // =========================================================================
  // 4. HEALTH & DEMO MODE BANNER
  // =========================================================================
  async function checkHealth() {
    const banner = $('demo-banner');
    const tag = $('backend-status-tag');
    try {
      const res = await fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout(4000) });
      state.isOnline = res.ok;
      if (res.ok) {
        const data = await res.json();
        state.apiKeyConfigured = Boolean(data.api_key_configured);
        if (banner) banner.classList.toggle('hidden', state.apiKeyConfigured);
        if (tag) tag.textContent = state.apiKeyConfigured ? 'Live AI ready' : 'Demo mode';
      } else {
        state.apiKeyConfigured = false;
        banner?.classList.remove('hidden');
      }
    } catch {
      state.isOnline = false;
      state.apiKeyConfigured = false;
      banner?.classList.remove('hidden');
      if (tag) tag.textContent = 'Server unreachable';
    }
  }

  // =========================================================================
  // 5. WORKSPACE: UPLOAD, WORD COUNT, AUTO-DETECT, 4-STEP PROGRESS, RESULT
  // =========================================================================
  function populateTypeDropdown() {
    const select = $('doc-type-select');
    if (!select) return;
    const opts = [`<option value="auto">Auto-Detect Mode</option>`];
    DOC_TYPE_KEYS.forEach(key => {
      opts.push(`<option value="${key}">${esc(AGENT_CONFIGS[key].name)}</option>`);
    });
    select.innerHTML = opts.join('');
    select.value = 'auto';
  }

  function updateConditionalFields() {
    const effectiveType = state.selectedType === 'auto' ? state.detectedType : state.selectedType;
    $('gap-secondary-wrap')?.classList.toggle('hidden', effectiveType !== 'gap-analysis');
    $('meeting-fields-wrap')?.classList.toggle('hidden', effectiveType !== 'meeting-prep');
  }

  function updateWordCount() {
    const text = ($('main-input')?.value || '').trim();
    const words = text ? text.split(/\s+/).length : 0;
    const el = $('word-count');
    if (el) el.textContent = `${words} ${words === 1 ? 'word' : 'words'}`;
  }

  function setDetectPill(mode, label) {
    const pill = $('detect-status-pill');
    const textEl = $('detect-status-text');
    if (!pill || !textEl) return;
    pill.classList.toggle('is-detecting', mode === 'detecting');
    textEl.textContent = label;
  }

  async function runAutoDetectPreview() {
    const text = ($('main-input')?.value || '').trim();
    if (!state.token || state.selectedType !== 'auto' || text.length < 15 || state.isGenerating) {
      return;
    }

    setDetectPill('detecting', 'Detecting document type…');
    try {
      const res = await fetch(`${API_BASE}/detect-intent`, {
        method: 'POST',
        headers: getHeaders(true),
        body: JSON.stringify({ text })
      });
      if (res.status === 401) return handleUnauthorized('Your session expired. Please sign in again.');
      if (!res.ok) throw new Error('Detection failed');
      const data = await res.json();
      const detected = AGENT_CONFIGS[data.agent] && data.agent !== 'auto' ? data.agent : 'requirements';
      state.detectedType = detected;
      setDetectPill('done', `Detected: ${AGENT_CONFIGS[detected].name}`);
      updateConditionalFields();
    } catch {
      setDetectPill('idle', 'Auto-Detect ready');
    }
  }

  function scheduleDetectPreview() {
    clearTimeout(state.detectTimer);
    if (state.selectedType !== 'auto') return;
    const text = ($('main-input')?.value || '').trim();
    if (text.length < 15) {
      state.detectedType = null;
      setDetectPill('idle', 'Auto-Detect ready');
      updateConditionalFields();
      return;
    }
    state.detectTimer = setTimeout(runAutoDetectPreview, 650);
  }

  async function uploadSelectedFile(file) {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.txt') && !lower.endsWith('.md') && !lower.endsWith('.docx')) {
      toast('Please upload a .txt, .md, or .docx file.', 'error');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    try {
      toast(`Reading ${file.name}…`);
      const res = await fetch(`${API_BASE}/upload`, {
        method: 'POST',
        headers: getHeaders(false),
        body: formData
      });
      if (res.status === 401) return handleUnauthorized('Your session expired. Please sign in again.');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || 'Could not read that file.');
      }

      $('main-input').value = data.text || '';
      state.attachedFile = data.filename || file.name;
      $('file-chip-name').textContent = state.attachedFile;
      $('file-chip')?.classList.remove('hidden');
      updateWordCount();
      toast(`Loaded ${state.attachedFile}`, 'success');
      runAutoDetectPreview();
    } catch (err) {
      toast(err.message || 'File upload failed.', 'error');
    }
  }

  // 4-step progress bar helpers
  function resetProgress() {
    ['step-reading', 'step-detecting', 'step-drafting', 'step-formatting'].forEach(id => {
      const el = $(id);
      if (!el) return;
      el.classList.remove('is-active', 'is-done');
      el.style.removeProperty('--step-pct');
    });
  }

  function setProgressStep(stepId, status, pct = 60) {
    const el = $(stepId);
    if (!el) return;
    el.classList.remove('is-active', 'is-done');
    if (status === 'active') {
      el.classList.add('is-active');
      el.style.setProperty('--step-pct', `${pct}%`);
    } else if (status === 'done') {
      el.classList.add('is-done');
      el.style.removeProperty('--step-pct');
    }
  }

  function startDraftingFill() {
    clearInterval(state.draftingTimer);
    let pct = 18;
    setProgressStep('step-drafting', 'active', pct);
    state.draftingTimer = setInterval(() => {
      pct = Math.min(88, pct + 4);
      setProgressStep('step-drafting', 'active', pct);
    }, 380);
  }

  function stopDraftingFill() {
    clearInterval(state.draftingTimer);
    state.draftingTimer = null;
  }

  function showResultState(view) {
    const card = $('result-card');
    $('result-empty')?.classList.toggle('hidden', view !== 'empty');
    $('result-skeleton')?.classList.toggle('hidden', view !== 'loading');
    $('result-error')?.classList.toggle('hidden', view !== 'error');
    $('result-success')?.classList.toggle('hidden', view !== 'success');
    if (card) card.setAttribute('aria-busy', view === 'loading' ? 'true' : 'false');
  }

  function friendlyErrorMessage(rawMessage, statusCode) {
    if (statusCode === 429) {
      return 'Daily request limit reached. Please wait and try again later.';
    }
    if (statusCode === 413) {
      return 'That input is too long. Please shorten it and try again.';
    }
    if (statusCode >= 500) {
      return 'The AI service ran into a temporary issue while drafting your document. Please retry.';
    }
    if (!rawMessage || rawMessage.startsWith('{') || rawMessage.includes('Traceback')) {
      return 'Something went wrong while generating your document. Please retry.';
    }
    return rawMessage;
  }

  async function generateDocument() {
    if (state.isGenerating) return;
    const text = ($('main-input')?.value || '').trim();
    if (!text) {
      toast('Paste client notes or click Try an example first.', 'error');
      $('main-input')?.focus();
      return;
    }
    if (text.length < 10) {
      toast('Please add a bit more detail (at least 10 characters).', 'error');
      return;
    }

    state.isGenerating = true;
    $('btn-generate').disabled = true;
    clearTimeout(state.detectTimer);
    resetProgress();
    showResultState('loading');

    try {
      // Step 1: Reading
      setProgressStep('step-reading', 'active', 70);
      await new Promise(r => setTimeout(r, 120));
      setProgressStep('step-reading', 'done');

      // Step 2: Detecting type (via real /api/detect-intent when set to auto)
      let targetAgent = state.selectedType;
      if (targetAgent === 'auto') {
        if (state.detectedType) {
          targetAgent = state.detectedType;
          setProgressStep('step-detecting', 'done');
        } else {
          setProgressStep('step-detecting', 'active', 55);
          setDetectPill('detecting', 'Detecting document type…');
          const detectRes = await fetch(`${API_BASE}/detect-intent`, {
            method: 'POST',
            headers: getHeaders(true),
            body: JSON.stringify({ text })
          });
          if (detectRes.status === 401) {
            throw { authExpired: true };
          }
          const detectJson = await detectRes.json().catch(() => ({}));
          if (!detectRes.ok) {
            throw { status: detectRes.status, message: detectJson.detail || 'Intent detection failed.' };
          }
          targetAgent = AGENT_CONFIGS[detectJson.agent] && detectJson.agent !== 'auto'
            ? detectJson.agent
            : 'requirements';
          state.detectedType = targetAgent;
          setDetectPill('done', `Detected: ${AGENT_CONFIGS[targetAgent].name}`);
          updateConditionalFields();
          setProgressStep('step-detecting', 'done');
        }
      } else {
        setProgressStep('step-detecting', 'done');
      }

      // Build payload for the chosen agent endpoint
      let payload = { text };
      if (targetAgent === 'meeting-prep') {
        payload = {
          text,
          topic: ($('meeting-topic')?.value || '').trim(),
          attendees: ($('meeting-attendees')?.value || '').trim()
        };
      } else if (targetAgent === 'gap-analysis') {
        const toBe = ($('secondary-input')?.value || '').trim();
        if (!toBe) {
          throw {
            status: 400,
            message: 'Gap analysis needs both current (As-Is) notes and target (To-Be) requirements.'
          };
        }
        payload = { as_is: text, to_be: toBe };
      }

      // Step 3: Drafting with Claude (smooth progress while awaiting real response)
      startDraftingFill();
      const endpointPath = AGENT_CONFIGS[targetAgent].endpoint.replace(/^\/api/, '');
      const res = await fetch(`${API_BASE}${endpointPath}`, {
        method: 'POST',
        headers: getHeaders(true),
        body: JSON.stringify(payload)
      });

      if (res.status === 401) {
        throw { authExpired: true };
      }

      const result = await res.json().catch(() => null);
      if (!res.ok || !result) {
        throw {
          status: res.status,
          message: result && result.detail ? result.detail : 'Failed to draft document.'
        };
      }

      stopDraftingFill();
      setProgressStep('step-drafting', 'done');

      // Step 4: Formatting
      setProgressStep('step-formatting', 'active', 80);
      renderResult(targetAgent, result);
      saveLocalHistoryEntry(targetAgent, result);
      refreshHistory();
      setProgressStep('step-formatting', 'done');
      toast(`${AGENT_CONFIGS[targetAgent].name} ready`, 'success');
    } catch (err) {
      stopDraftingFill();
      if (err && err.authExpired) {
        resetProgress();
        showResultState('empty');
        handleUnauthorized('Your session expired. Please sign in again.');
      } else {
        const msg = friendlyErrorMessage(err && err.message, err && err.status);
        $('result-error-msg').textContent = msg;
        showResultState('error');
        toast(msg, 'error');
      }
    } finally {
      state.isGenerating = false;
      $('btn-generate').disabled = false;
    }
  }

  function renderResult(agentKey, r) {
    state.lastAgent = agentKey;
    state.lastResult = r;

    const tag = $('result-type-tag');
    if (tag) {
      tag.textContent = (AGENT_CONFIGS[agentKey] && AGENT_CONFIGS[agentKey].name) || agentKey;
      tag.classList.remove('hidden');
    }

    const body = $('result-body');
    if (!body) return;

    const type = r.type || agentKey;
    let html = '';
    switch (type) {
      case 'requirements': html = renderRequirements(r); break;
      case 'jira': html = renderJira(r); break;
      case 'gap-analysis': html = renderGapAnalysis(r); break;
      case 'test-cases': html = renderTestCases(r); break;
      case 'meeting-prep': html = renderMeetingPrep(r); break;
      case 'meeting-minutes':
      case 'minutes': html = renderMinutes(r); break;
      case 'action-items': html = renderActionItems(r); break;
      case 'process-model': html = renderProcessModel(r); break;
      case 'business-case': html = renderBusinessCase(r); break;
      case 'risk-log': html = renderRiskLog(r); break;
      case 'glossary': html = renderGlossary(r); break;
      default:
        html = `<pre class="code-block">${esc(resultToMarkdown(agentKey, r))}</pre>`;
    }

    body.innerHTML = html;
    showResultState('success');
  }

  function renderRequirements(r) {
    let h = '<h3>User stories</h3>';
    (r.userStories || []).forEach(s => {
      h += `
        <div class="result-card-item">
          <div>
            <strong>${esc(s.id || 'Story')}</strong>
            ${s.priority ? `<span class="tag">${esc(s.priority)}</span>` : ''}
            ${s.storyPoints ? `<span class="tag tag--neutral">${esc(String(s.storyPoints))} pts</span>` : ''}
          </div>
          <p>As a <strong>${esc(s.role || 'user')}</strong>, I want <strong>${esc(s.want || '')}</strong>, so that ${esc(s.benefit || '')}.</p>
        </div>`;
    });

    h += '<h3>Acceptance criteria</h3>';
    (r.acceptanceCriteria || []).forEach(ac => {
      h += `
        <div class="gwt-block">
          <strong>${esc(ac.storyId || 'Story')}</strong><br>
          <strong>Given</strong> ${esc(ac.given || '')}<br>
          <strong>When</strong> ${esc(ac.when || '')}<br>
          <strong>Then</strong> ${esc(ac.then || '')}
        </div>`;
    });

    if ((r.nonFunctionalRequirements || []).length) {
      h += '<h3>Non-functional requirements</h3><div class="table-scroll"><table class="result-table"><thead><tr><th>Category</th><th>Requirement</th></tr></thead><tbody>';
      r.nonFunctionalRequirements.forEach(n => {
        h += `<tr><td><span class="tag">${esc(n.category)}</span></td><td>${esc(n.requirement)}</td></tr>`;
      });
      h += '</tbody></table></div>';
    }

    if ((r.ambiguities || []).length) {
      h += '<h3>Ambiguities</h3><ul>' + r.ambiguities.map(a => `<li>${esc(a)}</li>`).join('') + '</ul>';
    }
    if ((r.assumptions || []).length) {
      h += '<h3>Assumptions</h3><ul>' + r.assumptions.map(a => `<li>${esc(a)}</li>`).join('') + '</ul>';
    }
    if ((r.edgeCases || []).length) {
      h += '<h3>Edge cases</h3><ul>' + r.edgeCases.map(e => `<li>${esc(e)}</li>`).join('') + '</ul>';
    }
    return h;
  }

  function renderJira(r) {
    let h = `<h3>${esc(r.title || 'JIRA ticket')}</h3>`;
    if (r.description) h += `<p>${esc(r.description)}</p>`;
    if (r.userStory) h += `<div class="result-card-item"><strong>User story:</strong> ${esc(r.userStory)}</div>`;
    if (r.storyPoints) {
      h += `<p><span class="tag">${esc(String(r.storyPoints.points ?? 3))} points</span> ${esc(r.storyPoints.reasoning || '')}</p>`;
    }
    if ((r.labels || []).length) {
      h += '<p>' + r.labels.map(l => `<span class="tag tag--neutral">${esc(l)}</span>`).join('') + '</p>';
    }
    h += '<h3>Acceptance criteria</h3>';
    (r.acceptanceCriteria || []).forEach(ac => {
      h += `<div class="gwt-block"><strong>AC-${esc(String(ac.id ?? ''))}</strong><br><strong>Given</strong> ${esc(ac.given || '')}<br><strong>When</strong> ${esc(ac.when || '')}<br><strong>Then</strong> ${esc(ac.then || '')}</div>`;
    });
    if ((r.dependencies || []).length) {
      h += '<h3>Dependencies</h3><ul>' + r.dependencies.map(d => `<li>${esc(d)}</li>`).join('') + '</ul>';
    }
    if ((r.definitionOfDone || []).length) {
      h += '<h3>Definition of done</h3><ul>' + r.definitionOfDone.map(d => `<li>${esc(d)}</li>`).join('') + '</ul>';
    }
    return h;
  }

  function renderGapAnalysis(r) {
    let h = `<h3>Identified gaps</h3><p><span class="tag tag--neutral">As-Is: ${esc(String(r.asIsCount ?? 0))}</span> <span class="tag tag--success">To-Be: ${esc(String(r.toBeCount ?? 0))}</span></p>`;
    h += '<div class="table-scroll"><table class="result-table"><thead><tr><th>Type</th><th>Item</th><th>Severity</th><th>Description</th></tr></thead><tbody>';
    (r.gaps || []).forEach(g => {
      const cls = g.severity === 'High' ? 'tag--error' : g.severity === 'Low' ? 'tag--success' : '';
      h += `<tr><td>${esc(g.type)}</td><td>${esc(g.item)}</td><td><span class="tag ${cls}">${esc(g.severity)}</span></td><td>${esc(g.desc)}</td></tr>`;
    });
    h += '</tbody></table></div>';

    if ((r.conflicts || []).length) {
      h += '<h3>Conflicts</h3><div class="table-scroll"><table class="result-table"><thead><tr><th>As-Is</th><th>To-Be</th><th>Analysis</th></tr></thead><tbody>';
      r.conflicts.forEach(c => {
        h += `<tr><td>${esc(c.asIs)}</td><td>${esc(c.toBe)}</td><td>${esc(c.desc)}</td></tr>`;
      });
      h += '</tbody></table></div>';
    }

    if ((r.recommendations || []).length) {
      h += '<h3>Recommendations</h3><ul>';
      r.recommendations.forEach(rec => {
        h += `<li><strong>${esc(rec.priority || '')}:</strong> ${esc(rec.action || '')} (${esc(rec.effort || '')} effort)</li>`;
      });
      h += '</ul>';
    }
    return h;
  }

  function renderTestCases(r) {
    let h = `<h3>${esc(r.featureTitle || 'QA test suite')}</h3>`;
    if (r.summary) h += `<p>${esc(r.summary)}</p>`;
    (r.testCases || []).forEach(tc => {
      h += `
        <div class="result-card-item">
          <div><strong>${esc(tc.id || '')}: ${esc(tc.title || '')}</strong> <span class="tag">${esc(tc.type || '')}</span> <span class="tag tag--neutral">${esc(tc.requirementId || '')}</span></div>
          <p><strong>Preconditions:</strong> ${esc(tc.preconditions || '')}</p>
          <ul>${(tc.steps || []).map(st => `<li>${esc(st)}</li>`).join('')}</ul>
          <p><strong>Expected result:</strong> ${esc(tc.expectedResult || '')}</p>
        </div>`;
    });
    return h;
  }

  function renderMeetingPrep(r) {
    let h = `<h3>${esc(r.meetingTopic || 'Meeting prep')}</h3>`;
    h += `<p><strong>Duration:</strong> ${esc(r.duration || '45 min')}</p>`;
    if ((r.attendeeList || []).length) {
      h += '<p>' + r.attendeeList.map(a => `<span class="tag tag--neutral">${esc(a)}</span>`).join('') + '</p>';
    }
    h += '<h3>Agenda</h3><div class="table-scroll"><table class="result-table"><thead><tr><th>Time</th><th>Item</th><th>Notes</th></tr></thead><tbody>';
    (r.agenda || []).forEach(a => {
      h += `<tr><td>${esc(a.time)}</td><td><strong>${esc(a.item)}</strong></td><td>${esc(a.desc)}</td></tr>`;
    });
    h += '</tbody></table></div><h3>Questions</h3>';
    Object.entries(r.questions || {}).forEach(([cat, qs]) => {
      if ((qs || []).length) {
        h += `<h4>${esc(cat)}</h4><ul>${qs.map(q => `<li>${esc(q)}</li>`).join('')}</ul>`;
      }
    });
    if ((r.checklist || []).length) {
      h += '<h3>Checklist</h3><ul>' + r.checklist.map(c => `<li>${esc(c)}</li>`).join('') + '</ul>';
    }
    return h;
  }

  function renderMinutes(r) {
    let h = `<h3>${esc(r.title || 'Meeting minutes')}</h3>`;
    if (r.executiveSummary) h += `<div class="result-card-item">${esc(r.executiveSummary)}</div>`;
    if ((r.discussionPoints || []).length) {
      h += '<h3>Discussion points</h3><div class="table-scroll"><table class="result-table"><thead><tr><th>Topic</th><th>Summary</th><th>Consensus</th></tr></thead><tbody>';
      r.discussionPoints.forEach(dp => {
        h += `<tr><td><strong>${esc(dp.topic)}</strong></td><td>${esc(dp.summary)}</td><td><span class="tag tag--success">${esc(dp.consensus)}</span></td></tr>`;
      });
      h += '</tbody></table></div>';
    }
    if ((r.decisions || []).length) {
      h += '<h3>Decision log</h3><ul>';
      r.decisions.forEach(d => h += `<li><strong>${esc(d.id || '')}</strong>: ${esc(d.decision || '')} (${esc(d.owner || '')})</li>`);
      h += '</ul>';
    }
    if ((r.actionItems || []).length) {
      h += '<h3>Action items</h3><div class="table-scroll"><table class="result-table"><thead><tr><th>ID</th><th>Task</th><th>Owner</th><th>Due</th></tr></thead><tbody>';
      r.actionItems.forEach(a => {
        h += `<tr><td>${esc(a.id)}</td><td>${esc(a.task)}</td><td>${esc(a.owner)}</td><td>${esc(a.dueDate)}</td></tr>`;
      });
      h += '</tbody></table></div>';
    }
    return h;
  }

  function renderActionItems(r) {
    let h = `<h3>Summary</h3><div class="result-card-item">${esc(r.summary || '')}</div>`;
    if ((r.decisions || []).length) {
      h += '<h3>Decisions</h3><ul>' + r.decisions.map(d => `<li>${esc(d)}</li>`).join('') + '</ul>';
    }
    h += '<h3>Action items</h3><div class="table-scroll"><table class="result-table"><thead><tr><th>#</th><th>Task</th><th>Owner</th><th>Deadline</th></tr></thead><tbody>';
    (r.actionItems || []).forEach((a, i) => {
      h += `<tr><td>${i + 1}</td><td>${esc(a.task)}</td><td><span class="tag">${esc(a.owner)}</span></td><td>${esc(a.deadline)}</td></tr>`;
    });
    h += '</tbody></table></div>';
    if ((r.openQuestions || []).length) {
      h += '<h3>Open questions</h3><ul>' + r.openQuestions.map(q => `<li>${esc(q)}</li>`).join('') + '</ul>';
    }
    return h;
  }

  function renderProcessModel(r) {
    let h = `<h3>${esc(r.processName || 'Process model')}</h3>`;
    if (r.overview) h += `<p>${esc(r.overview)}</p>`;
    (r.swimlanes || []).forEach(s => {
      h += `<div class="result-card-item"><strong>${esc(s.role)}</strong><ul>${(s.steps || []).map(st => `<li>${esc(st)}</li>`).join('')}</ul></div>`;
    });
    if ((r.bottlenecks || []).length) {
      h += '<h3>Bottlenecks</h3><ul>' + r.bottlenecks.map(b => `<li><strong>${esc(b.stage)}:</strong> ${esc(b.cause)} — ${esc(b.recommendation)}</li>`).join('') + '</ul>';
    }
    if (r.mermaidDiagram) {
      h += `<h3>Mermaid flowchart</h3><pre class="code-block">${esc(r.mermaidDiagram)}</pre>`;
    }
    return h;
  }

  function renderBusinessCase(r) {
    let h = `<h3>${esc(r.projectTitle || 'Business case')}</h3>`;
    if (r.problemStatement) h += `<div class="result-card-item"><strong>Problem:</strong> ${esc(r.problemStatement)}</div>`;
    if (r.proposedSolution) h += `<div class="result-card-item"><strong>Proposed solution:</strong> ${esc(r.proposedSolution)}</div>`;
    if (r.financialSummary) {
      const f = r.financialSummary;
      h += '<h3>Financial summary</h3><div class="table-scroll"><table class="result-table"><tbody>';
      h += `<tr><th>Estimated cost</th><td>${esc(f.estimatedCost)}</td></tr>`;
      h += `<tr><th>Annual savings</th><td>${esc(f.annualSavings)}</td></tr>`;
      h += `<tr><th>Payback period</th><td>${esc(f.paybackPeriod)}</td></tr>`;
      h += `<tr><th>Estimated ROI</th><td>${esc(f.estimatedRoi)}</td></tr>`;
      h += '</tbody></table></div>';
    }
    if (r.recommendation) h += `<div class="result-card-item"><strong>Recommendation:</strong> ${esc(r.recommendation)}</div>`;
    return h;
  }

  function renderRiskLog(r) {
    let h = `<h3>${esc(r.projectContext || 'RAID log')}</h3>`;
    h += '<div class="table-scroll"><table class="result-table"><thead><tr><th>ID</th><th>Category</th><th>Risk</th><th>Score</th><th>Mitigation</th></tr></thead><tbody>';
    (r.risks || []).forEach(rk => {
      h += `<tr><td>${esc(rk.id)}</td><td>${esc(rk.category)}</td><td>${esc(rk.description)}</td><td><span class="tag">${esc(String(rk.score ?? 5))}/9</span></td><td>${esc(rk.mitigationStrategy)}</td></tr>`;
    });
    h += '</tbody></table></div>';
    if ((r.assumptions || []).length) {
      h += '<h3>Assumptions</h3><ul>' + r.assumptions.map(a => `<li><strong>${esc(a.id)}:</strong> ${esc(a.statement)} (${esc(a.status)})</li>`).join('') + '</ul>';
    }
    return h;
  }

  function renderGlossary(r) {
    let h = `<h3>${esc(r.domainName || 'Domain glossary')}</h3>`;
    h += '<div class="table-scroll"><table class="result-table"><thead><tr><th>Term</th><th>Category</th><th>Definition</th></tr></thead><tbody>';
    (r.glossary || []).forEach(g => {
      h += `<tr><td><strong>${esc(g.term)}</strong></td><td><span class="tag">${esc(g.category)}</span></td><td>${esc(g.definition)}</td></tr>`;
    });
    h += '</tbody></table></div>';
    if ((r.dataEntities || []).length) {
      h += '<h3>Data entities</h3>';
      r.dataEntities.forEach(de => {
        h += `<div class="result-card-item"><strong>${esc(de.entityName)}</strong><p>${esc(de.description)}</p></div>`;
      });
    }
    return h;
  }

  // =========================================================================
  // 6. RESULT COPY / DOWNLOAD & HISTORY DRAWER (/api/saved-files)
  // =========================================================================
  async function copyFormatted(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      toast(`Copied ${label}`, 'success');
    } catch {
      toast('Clipboard access is blocked in this browser.', 'error');
    }
  }

  function saveLocalHistoryEntry(agentKey, result) {
    const entry = {
      id: (result._saveInfo && result._saveInfo.id) || `local-${Date.now()}`,
      agent_key: agentKey,
      name: (result._saveInfo && result._saveInfo.filename) || `${agentKey}_${new Date().toISOString().slice(0, 10)}`,
      modified: new Date().toISOString(),
      json_result: result
    };
    state.localHistory = [entry, ...state.localHistory.filter(x => x.id !== entry.id)].slice(0, 40);
    localStorage.setItem('ba_local_history', JSON.stringify(state.localHistory));
  }

  async function refreshHistory() {
    if (!state.token) return;
    try {
      const res = await fetch(`${API_BASE}/saved-files`, { headers: getHeaders(false) });
      if (res.status === 401) return;
      if (!res.ok) return;
      const grouped = await res.json();
      const flat = [];
      Object.entries(grouped || {}).forEach(([agentKey, items]) => {
        (items || []).forEach(item => {
          flat.push({
            id: item.id,
            agent_key: agentKey,
            name: item.name,
            modified: item.modified,
            fromServer: true
          });
        });
      });
      flat.sort((a, b) => new Date(b.modified) - new Date(a.modified));
      state.serverHistory = flat;
      renderHistoryList($('history-search')?.value || '');
    } catch {
      renderHistoryList($('history-search')?.value || '');
    }
  }

  function getMergedHistory() {
    const seenIds = new Set();
    const merged = [];
    for (const item of state.serverHistory) {
      seenIds.add(String(item.id));
      merged.push(item);
    }
    for (const item of state.localHistory) {
      if (!seenIds.has(String(item.id))) {
        merged.push(item);
      }
    }
    merged.sort((a, b) => new Date(b.modified) - new Date(a.modified));
    const countEl = $('nav-history-count');
    if (countEl) countEl.textContent = String(merged.length);
    return merged;
  }

  function renderHistoryList(query = '') {
    const list = $('history-list');
    if (!list) return;
    const all = getMergedHistory();
    const q = query.trim().toLowerCase();
    const filtered = q
      ? all.filter(item => {
          const typeName = ((AGENT_CONFIGS[item.agent_key] && AGENT_CONFIGS[item.agent_key].name) || item.agent_key).toLowerCase();
          return item.name.toLowerCase().includes(q) || typeName.includes(q);
        })
      : all;

    if (filtered.length === 0) {
      list.innerHTML = `<div class="history-empty">${all.length === 0 ? 'No saved documents yet. Generate your first document to see it here.' : 'No saved documents match your search.'}</div>`;
      return;
    }

    list.innerHTML = filtered.map(item => {
      const typeLabel = (AGENT_CONFIGS[item.agent_key] && AGENT_CONFIGS[item.agent_key].shortName) || item.agent_key;
      const dateLabel = item.modified ? new Date(item.modified).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
      return `
        <button type="button" class="history-item" data-id="${esc(String(item.id))}" data-agent="${esc(item.agent_key)}">
          <div class="history-item-top">
            <span class="tag">${esc(typeLabel)}</span>
            <span class="history-item-time">${esc(dateLabel)}</span>
          </div>
          <span class="history-item-name">${esc(item.name)}</span>
        </button>`;
    }).join('');

    list.querySelectorAll('.history-item').forEach(btn => {
      btn.addEventListener('click', () => openHistoryItem(btn.dataset.id, btn.dataset.agent));
    });
  }

  async function openHistoryItem(id, agentKey) {
    const localMatch = state.localHistory.find(x => String(x.id) === String(id));
    if (localMatch && localMatch.json_result) {
      resetProgress();
      ['step-reading', 'step-detecting', 'step-drafting', 'step-formatting'].forEach(s => setProgressStep(s, 'done'));
      renderResult(agentKey, localMatch.json_result);
      closeHistoryDrawer();
      $('workspace')?.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth' });
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/saved-files/${encodeURIComponent(id)}`, {
        headers: getHeaders(false)
      });
      if (res.status === 401) return handleUnauthorized('Your session expired. Please sign in again.');
      if (!res.ok) throw new Error('Could not open that saved document.');
      const data = await res.json();
      const parsed = typeof data.json_result === 'string' ? JSON.parse(data.json_result) : data.json_result;
      resetProgress();
      ['step-reading', 'step-detecting', 'step-drafting', 'step-formatting'].forEach(s => setProgressStep(s, 'done'));
      renderResult(data.agent_key || agentKey, parsed);
      closeHistoryDrawer();
      $('workspace')?.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    } catch (err) {
      toast(err.message || 'Could not reopen saved document.', 'error');
    }
  }

  function openHistoryDrawer() {
    $('history-drawer')?.classList.remove('hidden');
    refreshHistory();
    $('history-search')?.focus();
  }

  function closeHistoryDrawer() {
    $('history-drawer')?.classList.add('hidden');
  }

  async function openRtmModal() {
    $('rtm-modal')?.classList.remove('hidden');
    const tbody = $('rtm-tbody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="7">Loading traceability matrix…</td></tr>';
    try {
      const res = await fetch(`${API_BASE}/rtm`, { headers: getHeaders(false) });
      if (res.status === 401) {
        $('rtm-modal')?.classList.add('hidden');
        return handleUnauthorized('Your session expired. Please sign in again.');
      }
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7">No traceability entries yet. Run Requirements Clarifier to populate the matrix.</td></tr>';
        return;
      }
      tbody.innerHTML = rows.map(r => `
        <tr>
          <td><strong>${esc(r.reqId)}</strong></td>
          <td>${esc(r.userStory)}</td>
          <td><span class="tag">${esc(r.priority)}</span></td>
          <td>${esc(r.jiraTicket)}</td>
          <td>${(r.testCases || []).map(t => `<span class="tag tag--neutral">${esc(t)}</span>`).join('')}</td>
          <td>${[...(r.risks || []), ...(r.decisions || [])].map(x => `<span class="tag tag--neutral">${esc(x)}</span>`).join('')}</td>
          <td>${esc(r.status)}</td>
        </tr>`).join('');
    } catch {
      tbody.innerHTML = '<tr><td colspan="7">Could not load traceability matrix right now.</td></tr>';
    }
  }

  function initWorkspace() {
    populateTypeDropdown();

    const mainInput = $('main-input');
    const dropzone = $('notes-dropzone');
    const fileInput = $('file-upload');
    const typeSelect = $('doc-type-select');

    mainInput?.addEventListener('input', () => {
      updateWordCount();
      scheduleDetectPreview();
    });

    mainInput?.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        generateDocument();
      }
    });

    fileInput?.addEventListener('change', e => {
      const file = e.target.files && e.target.files[0];
      if (file) uploadSelectedFile(file);
      e.target.value = '';
    });

    if (dropzone) {
      ['dragenter', 'dragover'].forEach(evt => {
        dropzone.addEventListener(evt, e => {
          e.preventDefault();
          dropzone.classList.add('is-dragover');
        });
      });
      ['dragleave', 'drop'].forEach(evt => {
        dropzone.addEventListener(evt, e => {
          e.preventDefault();
          dropzone.classList.remove('is-dragover');
        });
      });
      dropzone.addEventListener('drop', e => {
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) uploadSelectedFile(file);
      });
    }

    $('btn-remove-file')?.addEventListener('click', () => {
      state.attachedFile = null;
      $('file-chip')?.classList.add('hidden');
      $('file-chip-name').textContent = '';
    });

    $('btn-try-example')?.addEventListener('click', () => {
      if (!mainInput) return;
      mainInput.value = SAMPLE_CLIENT_CALL;
      updateWordCount();
      state.selectedType = 'auto';
      if (typeSelect) typeSelect.value = 'auto';
      runAutoDetectPreview();
    });

    $('btn-clear-notes')?.addEventListener('click', () => {
      if (mainInput) mainInput.value = '';
      if ($('secondary-input')) $('secondary-input').value = '';
      if ($('meeting-topic')) $('meeting-topic').value = '';
      if ($('meeting-attendees')) $('meeting-attendees').value = '';
      state.attachedFile = null;
      state.detectedType = null;
      $('file-chip')?.classList.add('hidden');
      updateWordCount();
      setDetectPill('idle', 'Auto-Detect ready');
      updateConditionalFields();
    });

    typeSelect?.addEventListener('change', e => {
      state.selectedType = e.target.value;
      if (state.selectedType === 'auto') {
        setDetectPill('idle', state.detectedType ? `Detected: ${AGENT_CONFIGS[state.detectedType].name}` : 'Auto-Detect ready');
        scheduleDetectPreview();
      } else {
        setDetectPill('manual', `Selected: ${AGENT_CONFIGS[state.selectedType].name}`);
      }
      updateConditionalFields();
    });

    $('btn-generate')?.addEventListener('click', generateDocument);
    $('btn-retry')?.addEventListener('click', generateDocument);

    // Export actions
    $('btn-copy-jira')?.addEventListener('click', () => {
      if (state.lastResult) copyFormatted(resultToJira(state.lastAgent, state.lastResult), 'for JIRA');
    });
    $('btn-copy-confluence')?.addEventListener('click', () => {
      if (state.lastResult) copyFormatted(resultToConfluence(state.lastAgent, state.lastResult), 'for Confluence');
    });
    $('btn-copy-email')?.addEventListener('click', () => {
      if (state.lastResult) copyFormatted(resultToEmail(state.lastAgent, state.lastResult), 'as email');
    });
    $('btn-download-md')?.addEventListener('click', () => {
      if (!state.lastResult) return;
      const md = resultToMarkdown(state.lastAgent, state.lastResult);
      const blob = new Blob([md], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BA_${state.lastAgent}_${new Date().toISOString().slice(0, 10)}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast('Downloaded Markdown file', 'success');
    });

    // History & RTM modals
    $('nav-history')?.addEventListener('click', openHistoryDrawer);
    $('btn-open-history')?.addEventListener('click', openHistoryDrawer);
    $('btn-close-history')?.addEventListener('click', closeHistoryDrawer);
    $('history-drawer')?.addEventListener('click', e => {
      if (e.target === $('history-drawer')) closeHistoryDrawer();
    });
    $('history-search')?.addEventListener('input', e => renderHistoryList(e.target.value));

    $('btn-open-rtm')?.addEventListener('click', openRtmModal);
    $('btn-close-rtm')?.addEventListener('click', () => $('rtm-modal')?.classList.add('hidden'));
    $('rtm-modal')?.addEventListener('click', e => {
      if (e.target === $('rtm-modal')) $('rtm-modal')?.classList.add('hidden');
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        closeHistoryDrawer();
        $('rtm-modal')?.classList.add('hidden');
      }
    });
  }

  // =========================================================================
  // 7. UTILITIES
  // =========================================================================
  function toast(message, kind = 'info') {
    const container = $('toast-container');
    if (!container) return;
    const item = document.createElement('div');
    item.className = `toast ${kind === 'success' ? 'toast--success' : kind === 'error' ? 'toast--error' : ''}`;
    item.textContent = message;
    container.appendChild(item);
    setTimeout(() => {
      item.style.opacity = '0';
      item.style.transition = 'opacity 0.25s ease';
      setTimeout(() => item.remove(), 260);
    }, 3200);
  }

  function esc(str) {
    if (str === null || str === undefined) return '';
    const div = document.createElement('div');
    div.textContent = String(str);
    return div.innerHTML;
  }

  function initMobileMenu() {
    const toggle = $('nav-menu-toggle');
    const links = $('nav-links');
    if (!toggle || !links) return;

    const closeMenu = () => {
      links.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
    };

    toggle.addEventListener('click', e => {
      e.stopPropagation();
      const willOpen = !links.classList.contains('is-open');
      links.classList.toggle('is-open', willOpen);
      toggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });

    links.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', closeMenu);
    });

    document.addEventListener('click', e => {
      if (!links.contains(e.target) && e.target !== toggle) {
        closeMenu();
      }
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeMenu();
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth >= 640) closeMenu();
    }, { passive: true });
  }

  // =========================================================================
  // BOOT
  // =========================================================================
  initTheme();
  initMobileMenu();
  heroController.init();
  initAuth();
  initWorkspace();
  verifySession();
  checkHealth();
})();
