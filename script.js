(() => {
  'use strict';

  const REPOS = {
    pc: {
      owner: 'mostyyy32',
      repo: 'NoteBuddy-PC',
      fallbackUrl: 'https://github.com/mostyyy32/NoteBuddy-PC/releases/download/v1.7.5/NoteBuddy-PC-v1.7.5-Windows.zip',
      matchAsset: name => /\.zip$/i.test(name) || /\.exe$/i.test(name)
    },
    android: {
      owner: 'mostyyy32',
      repo: 'NoteBuddy-Android',
      fallbackUrl: 'https://github.com/mostyyy32/NoteBuddy-Android/releases/download/v1.7.5/NoteBuddy-v1.7.5.apk',
      matchAsset: name => /\.apk$/i.test(name)
    }
  };

  const CACHE_KEY = 'nb_release_cache_v175_2';
  const CACHE_TTL = 60 * 1000;

  const formatBytes = bytes => {
    if (!bytes || bytes <= 0) return '';
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    return Math.round(bytes / 1024) + ' KB';
  };

  function applyReleaseUI(platform, info) {
    const cfg = REPOS[platform];
    const url = (info && info.url) || cfg.fallbackUrl;
    const version = (info && info.version) || 'v1.7.5';
    const sizeTxt = info && info.size ? ` · ${info.size}` : '';

    document.querySelectorAll(`[data-dl="${platform}"]`).forEach(el => {
      el.href = url;
    });
    document.querySelectorAll(`[data-ver="${platform}"]`).forEach(el => {
      el.textContent = version;
    });
    document.querySelectorAll(`[data-meta="${platform}"]`).forEach(el => {
      if (platform === 'pc') {
        el.textContent = info && info.version
          ? `Latest ${version}${sizeTxt} · Direct Windows ZIP`
          : 'Windows 10 / 11 · Portable 144Hz Studio';
      } else {
        el.textContent = info && info.version
          ? `Latest ${version}${sizeTxt} · Signed Android APK`
          : 'Android 7.0+ · Samsung S Pen & Huawei M-Pencil';
      }
    });
  }

  async function fetchPlatformRelease(platform) {
    const cfg = REPOS[platform];
    const apiUrl = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/releases/latest`;
    try {
      const res = await fetch(apiUrl, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' } });
      if (!res.ok) return null;
      const data = await res.json();
      const assets = Array.isArray(data.assets) ? data.assets : [];
      const asset = assets.find(a => cfg.matchAsset(a.name || '')) || assets[0];
      return {
        version: data.tag_name || data.name || 'Latest',
        url: (asset && asset.browser_download_url) || data.html_url || cfg.fallbackUrl,
        size: asset && asset.size ? formatBytes(asset.size) : ''
      };
    } catch (_) {
      return null;
    }
  }

  async function loadLatestReleases() {
    let cached = null;
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (Date.now() - parsed.ts < CACHE_TTL)) cached = parsed.data;
      }
    } catch (_) {}

    if (cached) {
      if (cached.pc) applyReleaseUI('pc', cached.pc);
      if (cached.android) applyReleaseUI('android', cached.android);
      return;
    }

    const [pc, android] = await Promise.all([
      fetchPlatformRelease('pc'),
      fetchPlatformRelease('android')
    ]);

    if (pc) applyReleaseUI('pc', pc);
    if (android) applyReleaseUI('android', android);

    if (pc || android) {
      try {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: { pc, android } }));
      } catch (_) {}
    }
  }

  // ===== Zero-Reflow 144Hz Smooth Scroll + Delta-Time GPU Parallax Engine =====
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nav = document.getElementById('siteNav');
  const scenes = Array.from(document.querySelectorAll('.scene'));
  const sceneMetrics = new Map();
  let vh = window.innerHeight || 900;
  let vw = window.innerWidth || 1440;
  let maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);

  function measureScenes() {
    vh = window.innerHeight || 900;
    vw = window.innerWidth || 1440;
    maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);
    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i];
      sceneMetrics.set(sc, { top: sc.offsetTop, height: sc.offsetHeight });
    }
  }

  const parallaxLayers = Array.from(document.querySelectorAll('[data-parallax]')).map(el => ({
    el,
    speed: parseFloat(el.dataset.parallax) || 0.1,
    section: el.closest('.scene'),
    lastX: null,
    lastY: null
  }));

  const navLinks = Array.from(document.querySelectorAll('.nav-links a[href^="#"]'));
  const navTargets = navLinks.map(a => {
    const id = a.getAttribute('href').slice(1);
    return { link: a, el: id ? document.getElementById(id) : null };
  }).filter(x => x.el);
  let lastActiveNav = '';
  function updateActiveNavLink(scrollYPos) {
    if (!navTargets.length) return;
    const probe = scrollYPos + vh * 0.36;
    let activeId = '';
    for (let i = 0; i < navTargets.length; i++) {
      const top = navTargets[i].el.getBoundingClientRect().top + (window.scrollY || 0);
      if (probe >= top) activeId = navTargets[i].el.id;
    }
    if (activeId !== lastActiveNav) {
      lastActiveNav = activeId;
      navTargets.forEach(({ link, el }) => link.classList.toggle('active', el.id === activeId));
    }
  }

  let targetScrollY = window.scrollY || 0;
  let curScrollY = targetScrollY;
  let drivingScroll = false;
  let curParY = targetScrollY;
  let mx = 0;
  let my = 0;
  let curMx = 0;
  let curMy = 0;
  let raf = 0;
  let lastNow = 0;
  let navScrolled = null;

  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  function tick(now) {
    raf = 0;
    const dt = lastNow ? Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000)) : 1 / 144;
    lastNow = now;

    if (drivingScroll) {
      const sDiff = targetScrollY - curScrollY;
      if (Math.abs(sDiff) < 0.45) {
        curScrollY = targetScrollY;
        drivingScroll = false;
        window.scrollTo(0, curScrollY);
      } else {
        const sAlpha = 1 - Math.exp(-15 * dt);
        curScrollY += sDiff * sAlpha;
        window.scrollTo(0, curScrollY);
      }
    } else {
      curScrollY = window.scrollY || 0;
      targetScrollY = curScrollY;
    }

    const pAlpha = 1 - Math.exp(-14 * dt);
    const mAlpha = 1 - Math.exp(-10 * dt);
    const pyDiff = curScrollY - curParY;
    const mxDiff = mx - curMx;
    const myDiff = my - curMy;
    curParY += pyDiff * pAlpha;
    curMx += mxDiff * mAlpha;
    curMy += myDiff * mAlpha;

    for (let i = 0; i < parallaxLayers.length; i++) {
      const item = parallaxLayers[i];
      const m = sceneMetrics.get(item.section);
      if (!m) continue;
      const relTop = m.top - curParY;
      if (relTop + m.height < -140 || relTop > vh + 140) continue;
      const shiftX = curMx * item.speed * 28;
      const shiftY = -relTop * item.speed;
      if (item.lastX === null || Math.abs(shiftX - item.lastX) > 0.02 || Math.abs(shiftY - item.lastY) > 0.02) {
        item.lastX = shiftX;
        item.lastY = shiftY;
        item.el.style.transform = `translate3d(${shiftX.toFixed(2)}px, ${shiftY.toFixed(2)}px, 0)`;
      }
    }

    const isScrolled = curParY > 36;
    if (nav && isScrolled !== navScrolled) {
      navScrolled = isScrolled;
      nav.classList.toggle('scrolled', isScrolled);
    }
    updateActiveNavLink(curParY);

    if (drivingScroll || Math.abs(pyDiff) > 0.25 || Math.abs(mxDiff) > 0.0015 || Math.abs(myDiff) > 0.0015) {
      schedule();
    } else {
      lastNow = 0;
    }
  }

  // Silky 144Hz smooth wheel & anchor glide (yields cleanly on touch/scrollbar/keyboard)
  const releaseSmoothScroll = () => {
    drivingScroll = false;
    curScrollY = window.scrollY || 0;
    targetScrollY = curScrollY;
  };

  window.addEventListener('wheel', e => {
    if (reducedMotion || e.ctrlKey || e.metaKey || e.deltaMode === 2) return;
    const rawDelta = e.deltaMode === 1 ? e.deltaY * 34 : e.deltaY;
    if (!rawDelta) return;
    e.preventDefault();
    if (!drivingScroll) {
      curScrollY = window.scrollY || 0;
      targetScrollY = curScrollY;
    }
    targetScrollY = clamp(targetScrollY + rawDelta, 0, maxScroll);
    drivingScroll = true;
    schedule();
  }, { passive: false });

  window.addEventListener('scroll', () => {
    if (!drivingScroll) {
      curScrollY = window.scrollY || 0;
      targetScrollY = curScrollY;
      schedule();
    }
  }, { passive: true });

  window.addEventListener('touchstart', releaseSmoothScroll, { passive: true });
  window.addEventListener('pointerdown', e => {
    if (e.clientX > (document.documentElement.clientWidth || vw)) releaseSmoothScroll();
  }, { passive: true });
  window.addEventListener('keydown', e => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) {
      releaseSmoothScroll();
    }
  }, { passive: true });

  document.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener('click', e => {
      const id = link.getAttribute('href').slice(1);
      const targetEl = id ? document.getElementById(id) : null;
      if (!targetEl) return;
      e.preventDefault();
      measureScenes();
      const docTop = targetEl.getBoundingClientRect().top + (window.scrollY || 0);
      const navH = (nav && nav.offsetHeight) ? nav.offsetHeight + 12 : 76;
      targetScrollY = clamp(id === 'hero' ? 0 : docTop - navH, 0, maxScroll);
      if (reducedMotion) {
        window.scrollTo(0, targetScrollY);
        releaseSmoothScroll();
      } else {
        curScrollY = window.scrollY || 0;
        drivingScroll = true;
        schedule();
      }
    });
  });

  window.addEventListener('mousemove', e => {
    mx = (e.clientX / vw - 0.5);
    my = (e.clientY / vh - 0.5);
    schedule();
  }, { passive: true });

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      measureScenes();
      schedule();
    });
    ro.observe(document.documentElement);
  }
  window.addEventListener('resize', () => { measureScenes(); schedule(); }, { passive: true });
  window.addEventListener('load', () => { measureScenes(); schedule(); }, { passive: true });

  // ===== Visible-Scene Auto-Pause & IntersectionObserver Staggered Reveals =====
  const sceneVisIO = new IntersectionObserver(entries => {
    entries.forEach(en => {
      en.target.classList.toggle('in-view', en.isIntersecting);
    });
  }, { rootMargin: '220px 0px' });
  scenes.forEach(sc => sceneVisIO.observe(sc));

  const revealIO = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) {
        en.target.classList.add('is-visible');
        revealIO.unobserve(en.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.reveal').forEach(el => revealIO.observe(el));

  // ===== Interactive Workspace Screenshot Switcher + Pre-Decode =====
  const pills = Array.from(document.querySelectorAll('.tab-pill'));
  const mockImg = document.getElementById('mockupImg');
  const mockTitle = document.getElementById('mockupTitle');
  const mockDesc = document.getElementById('mockupDesc');

  const idleDecode = () => {
    pills.forEach(p => {
      if (!p.dataset.shot) return;
      const im = new Image();
      im.src = p.dataset.shot;
      if (im.decode) im.decode().catch(() => {});
    });
  };
  if (window.requestIdleCallback) window.requestIdleCallback(idleDecode);
  else setTimeout(idleDecode, 400);

  pills.forEach(btn => {
    btn.addEventListener('click', () => {
      pills.forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      if (mockImg && btn.dataset.shot) {
        mockImg.style.opacity = '0.35';
        const nextSrc = btn.dataset.shot;
        setTimeout(() => {
          mockImg.src = nextSrc;
          mockImg.style.opacity = '1';
        }, 100);
      }
      if (mockTitle) mockTitle.textContent = btn.dataset.title || '';
      if (mockDesc) mockDesc.textContent = btn.dataset.desc || '';
    });
  });

  measureScenes();
  schedule();
  loadLatestReleases();
})();
