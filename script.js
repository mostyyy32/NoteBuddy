(() => {
  'use strict';

  const REPOS = {
    pc: {
      owner: 'mostyyy32',
      repo: 'NoteBuddy-PC',
      fallbackUrl: 'https://github.com/mostyyy32/NoteBuddy-PC/releases/latest',
      matchAsset: name => /\.zip$/i.test(name) || /\.exe$/i.test(name)
    },
    android: {
      owner: 'mostyyy32',
      repo: 'NoteBuddy-Android',
      fallbackUrl: 'https://github.com/mostyyy32/NoteBuddy-Android/releases/latest',
      matchAsset: name => /\.apk$/i.test(name)
    }
  };

  const CACHE_KEY = 'nb_release_cache_v1';
  const CACHE_TTL = 5 * 60 * 1000;

  const formatBytes = bytes => {
    if (!bytes || bytes <= 0) return '';
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    return Math.round(bytes / 1024) + ' KB';
  };

  function applyReleaseUI(platform, info) {
    const cfg = REPOS[platform];
    const url = (info && info.url) || cfg.fallbackUrl;
    const version = (info && info.version) || 'Latest';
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
          : 'Android 7.0+ · Optimized for Huawei M-Pencil';
      }
    });
  }

  async function fetchPlatformRelease(platform) {
    const cfg = REPOS[platform];
    const apiUrl = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/releases/latest`;
    try {
      const res = await fetch(apiUrl, { headers: { Accept: 'application/vnd.github+json' } });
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

  // ===== Scroll-Driven 60fps Lerp Parallax + Subtle Mouse Tilt =====
  const nav = document.getElementById('siteNav');
  const parallaxLayers = Array.from(document.querySelectorAll('[data-parallax]')).map(el => ({
    el,
    speed: parseFloat(el.dataset.parallax) || 0.1,
    section: el.closest('.scene')
  }));

  let targetY = window.scrollY || 0;
  let curY = targetY;
  let mx = 0;
  let my = 0;
  let curMx = 0;
  let curMy = 0;
  let raf = 0;

  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  function tick() {
    raf = 0;
    const dy = targetY - curY;
    const dmx = mx - curMx;
    const dmy = my - curMy;
    curY += dy * 0.1;
    curMx += dmx * 0.08;
    curMy += dmy * 0.08;

    const vh = window.innerHeight || 900;
    for (let i = 0; i < parallaxLayers.length; i++) {
      const item = parallaxLayers[i];
      if (!item.section) continue;
      const rect = item.section.getBoundingClientRect();
      if (rect.bottom < -120 || rect.top > vh + 120) continue;
      const shiftY = -rect.top * item.speed;
      const shiftX = curMx * item.speed * 28;
      item.el.style.transform = `translate3d(${shiftX.toFixed(2)}px, ${shiftY.toFixed(2)}px, 0)`;
    }

    if (nav) nav.classList.toggle('scrolled', curY > 36);

    if (Math.abs(dy) > 0.35 || Math.abs(dmx) > 0.002 || Math.abs(dmy) > 0.002) {
      schedule();
    }
  }

  window.addEventListener('scroll', () => {
    targetY = window.scrollY || 0;
    schedule();
  }, { passive: true });

  window.addEventListener('mousemove', e => {
    const w = window.innerWidth || 1440;
    const h = window.innerHeight || 900;
    mx = (e.clientX / w - 0.5);
    my = (e.clientY / h - 0.5);
    schedule();
  }, { passive: true });

  // ===== IntersectionObserver Staggered Reveals =====
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) {
        en.target.classList.add('is-visible');
        io.unobserve(en.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

  document.querySelectorAll('.reveal').forEach(el => io.observe(el));

  // ===== Interactive Workspace Screenshot Switcher =====
  const pills = Array.from(document.querySelectorAll('.tab-pill'));
  const mockImg = document.getElementById('mockupImg');
  const mockTitle = document.getElementById('mockupTitle');
  const mockDesc = document.getElementById('mockupDesc');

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
        }, 120);
      }
      if (mockTitle) mockTitle.textContent = btn.dataset.title || '';
      if (mockDesc) mockDesc.textContent = btn.dataset.desc || '';
    });
  });

  schedule();
  loadLatestReleases();
})();
