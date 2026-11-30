/* ═══════════════════════════════════════════════════════════
   app.js — Feurie GitHub Profile Landing Page
═══════════════════════════════════════════════════════════ */

'use strict';

/* ══════════════════ FALLBACK DATA ══════════════════ */
const DEFAULT_PROJECTS = [
  {
    title: "NextStep",
    description: "Smart career path platform — An adaptive job recommendation system powered by CV analysis and real-time job market trends.",
    status: "Live",
    statusIcon: "fa-solid fa-circle-check",
    statusColor: "#22c55e",
    tags: ["React", "AI/ML", "Vercel"]
  },
  {
    title: "TrainKu App",
    description: "Ticket booking app for Indonesian trains built with React Native. Supports multi-user roles with dedicated passenger & admin interfaces.",
    status: "Mobile",
    statusIcon: "fa-solid fa-mobile-screen",
    statusColor: "#f59e0b",
    tags: ["React Native", "Expo", "Mobile"]
  },
  {
    title: "FindYourAnime",
    description: "An anime discovery & search app built with React Native. Browse, search, and explore thousands of titles with a clean interface.",
    status: "Mobile",
    statusIcon: "fa-solid fa-mobile-screen",
    statusColor: "#f59e0b",
    tags: ["React Native", "API", "Expo"]
  },
  {
    title: "TikTakToe Game",
    description: "Classic Tic-Tac-Toe game built in Java with a clean GUI, designed to demonstrate core OOP and game logic concepts.",
    status: "GitHub",
    statusIcon: "fa-brands fa-github",
    statusColor: "#a78bfa",
    tags: ["Java", "OOP", "GitHub"]
  },
  {
    title: "Web Pemrograman — Vol. 1",
    description: "First web programming assignment: building a clean, semantic web page from scratch using HTML & CSS fundamentals.",
    status: "Live",
    statusIcon: "fa-solid fa-circle-check",
    statusColor: "#22c55e",
    tags: ["HTML", "CSS", "Responsive"]
  },
  {
    title: "Web Pemrograman — Vol. 2",
    description: "Responsive multi-section webpage built as a web programming practical assignment, featuring JavaScript interactivity.",
    status: "Live",
    statusIcon: "fa-solid fa-circle-check",
    statusColor: "#22c55e",
    tags: ["HTML", "CSS", "JavaScript"]
  },
  {
    title: "To-Do List App",
    description: "Feature-rich task management web app with add, complete, and delete functionality — built as a web programming practical.",
    status: "Live",
    statusIcon: "fa-solid fa-circle-check",
    statusColor: "#22c55e",
    tags: ["HTML", "CSS", "JavaScript"]
  }
];

let PROJECTS = DEFAULT_PROJECTS;
let TYPEWRITER_ROLES = [
  "Web Developer",
  "Game Dev Enthusiast",
  "React Native Dev",
  "UI/UX Explorer",
  "Content Creator",
];

/* ══════════════════ DATA LOADER ══════════════════ */
async function fetchJSON(url) {
  const res = await fetch(`${url}?v=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function loadSiteData() {
  const [profileRes, skillsRes, projectsRes] = await Promise.allSettled([
    fetchJSON('data/profile.json'),
    fetchJSON('data/skills.json'),
    fetchJSON('data/projects.json')
  ]);

  if (profileRes.status === 'fulfilled' && profileRes.value) {
    applyProfile(profileRes.value);
  }
  if (skillsRes.status === 'fulfilled' && skillsRes.value) {
    renderSkills(skillsRes.value);
  }
  if (projectsRes.status === 'fulfilled' && Array.isArray(projectsRes.value)) {
    PROJECTS = projectsRes.value;
  }
}

function applyProfile(profile) {
  if (Array.isArray(profile.typewriterRoles) && profile.typewriterRoles.length > 0) {
    TYPEWRITER_ROLES = profile.typewriterRoles;
  }

  const statusTextEl = document.querySelector('.avatar-status span:last-child');
  if (statusTextEl && profile.statusText) statusTextEl.textContent = profile.statusText;

  const locationEl = document.querySelector('.hero-badge span');
  if (locationEl && profile.location) locationEl.textContent = profile.location;

  const heroNameEl = document.querySelector('.hero-name');
  if (heroNameEl && (profile.nameFirst || profile.nameLast)) {
    heroNameEl.innerHTML = `
      <span class="name-line">${escapeHTML(profile.nameFirst || '')}</span>
      <span class="name-line accent-text">${escapeHTML(profile.nameLast || '')}</span>
    `;
  }

  const handleEl = document.querySelector('.hero-handle');
  if (handleEl && profile.handle) handleEl.textContent = profile.handle;

  const bioEl = document.querySelector('.hero-bio');
  if (bioEl && profile.heroBio) bioEl.innerHTML = profile.heroBio;

  if (Array.isArray(profile.stats)) {
    const statsWrap = document.querySelector('.hero-stats');
    if (statsWrap) {
      statsWrap.innerHTML = profile.stats.map((s, idx) => `
        ${idx > 0 ? '<div class="stat-divider"></div>' : ''}
        <div class="stat-item" id="${escapeHTML(s.id || 'stat-' + idx)}">
          <span class="stat-num" data-count="${Number(s.count) || 0}">0</span>
          <span class="stat-label">${escapeHTML(s.label || '')}</span>
        </div>
      `).join('');
    }
  }

  if (profile.about) {
    const infoRows = document.querySelectorAll('.photo-info-card .info-row span');
    if (infoRows.length >= 3) {
      if (profile.about.university) infoRows[0].textContent = profile.about.university;
      if (profile.about.period)     infoRows[1].textContent = profile.about.period;
      if (profile.about.roleLabel)  infoRows[2].textContent = profile.about.roleLabel;
    }

    const aboutContent = document.querySelector('.about-content');
    if (aboutContent && Array.isArray(profile.about.paragraphs)) {
      aboutContent.querySelectorAll('.about-p').forEach(p => p.remove());
      const chipsWrap = aboutContent.querySelector('.about-chips');
      profile.about.paragraphs.forEach(html => {
        const p = document.createElement('p');
        p.className = 'about-p';
        p.innerHTML = html;
        aboutContent.insertBefore(p, chipsWrap);
      });
    }

    const chipsWrap = document.querySelector('.about-chips');
    if (chipsWrap && Array.isArray(profile.about.chips)) {
      chipsWrap.innerHTML = profile.about.chips.map(c =>
        `<span class="chip"><i class="${escapeHTML(c.icon)}"></i> ${escapeHTML(c.label)}</span>`
      ).join('');
    }
  }

  if (profile.socials) {
    const s = profile.socials;
    const setHref = (id, href) => {
      const el = document.getElementById(id);
      if (el && href) el.href = href;
    };
    setHref('nav-github', s.github);
    setHref('btn-github-hero', s.github);
    setHref('social-github', s.github);
    setHref('footer-github', s.github);
    setHref('btn-linkedin', s.linkedin);
    setHref('social-linkedin', s.linkedin);
    setHref('footer-linkedin', s.linkedin);
    setHref('social-instagram', s.instagram);
    setHref('footer-instagram', s.instagram);

    if (s.email) {
      setHref('btn-email-about', `mailto:${s.email}`);
      setHref('social-email', `mailto:${s.email}`);
    }

    const updateSocialHandle = (id, handle) => {
      const el = document.querySelector(`#${id} .social-handle`);
      if (el && handle) el.textContent = handle;
    };
    updateSocialHandle('social-github', s.githubHandle);
    updateSocialHandle('social-linkedin', s.linkedinHandle);
    updateSocialHandle('social-instagram', s.instagramHandle);
    updateSocialHandle('social-email', s.email);
  }

  const footerCopy = document.querySelector('.footer-copy');
  if (footerCopy && (profile.footerYear || profile.nameFirst)) {
    const fullName = `${profile.nameFirst || 'Yohanes Adi'} ${profile.nameLast || 'Prasetya'}`.trim();
    const year = profile.footerYear || '2025';
    footerCopy.innerHTML = `&copy; ${escapeHTML(year)} ${escapeHTML(fullName)}. Crafted with <span class="heart">&#9825;</span> and lots of &#9749;`;
  }
}

function renderSkills(skills) {
  const grid = document.querySelector('.skills-grid');
  if (!grid) return;

  const groupsHTML = (skills.groups || []).map(group => `
    <div class="skill-group reveal">
      <div class="skill-group-header">
        <i class="${escapeHTML(group.icon || 'fa-solid fa-code')}"></i>
        <span>${escapeHTML(group.title || '')}</span>
      </div>
      <div class="skill-items">
        ${(group.items || []).map(item => `
          <div class="skill-item">
            <div class="skill-icon-wrap" style="--c:${escapeHTML(item.color || '#4f9cf9')}">
              <i class="${escapeHTML(item.icon || 'fa-solid fa-code')}"></i>
            </div>
            <div class="skill-info">
              <div class="skill-name-row">
                <span class="skill-name">${escapeHTML(item.name || '')}</span>
                <span class="skill-pct">${Number(item.pct) || 0}%</span>
              </div>
              <div class="skill-bar">
                <div class="skill-fill" style="--w:${Number(item.pct) || 0}%; --c:${escapeHTML(item.color || '#4f9cf9')}"></div>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');

  const ge = skills.gameEngines;
  const geHTML = ge ? `
    <div class="skill-group skill-group-wide reveal">
      <div class="skill-group-header">
        <i class="fa-solid fa-gamepad"></i>
        <span>${escapeHTML(ge.title || 'Game Engines')}</span>
        ${ge.note ? `<span class="note-text note-badge">${escapeHTML(ge.note)}</span>` : ''}
      </div>
      <div class="skill-items skill-items-row">
        ${(ge.items || []).map(item => `
          <div class="engine-card">
            <div class="engine-icon">${escapeHTML(item.icon || '🎮')}</div>
            <span>${escapeHTML(item.name || '')}</span>
            <div class="engine-badge">${escapeHTML(item.badge || '')}</div>
          </div>
        `).join('')}
      </div>
    </div>
  ` : '';

  grid.innerHTML = groupsHTML + geHTML;
}

function escapeHTML(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ══════════════════ LOADER ══════════════════ */
window.addEventListener('load', () => {
  const dataPromise = loadSiteData();
  setTimeout(async () => {
    await dataPromise.catch(() => {});
    document.getElementById('loader').classList.add('done');
    initAll();
  }, 1900);
});

/* ══════════════════ INIT ══════════════════ */
function initAll() {
  initParticles();
  initCursorGlow();
  initScrollProgress();
  initNavbar();
  initTypewriter();
  initCounters();
  initScrollHint();
  renderProjects();
  initReveal();
  initSkillBars();
  initScrollTop();
}

/* ══════════════════ PARTICLES ══════════════════ */
function initParticles() {
  const canvas = document.getElementById('particles-canvas');
  const ctx    = canvas.getContext('2d');
  let W, H, particles = [];

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  class Particle {
    constructor() { this.reset(); }
    reset() {
      this.x   = Math.random() * W;
      this.y   = Math.random() * H;
      this.r   = Math.random() * 1.5 + 0.3;
      this.vx  = (Math.random() - 0.5) * 0.2;
      this.vy  = -(Math.random() * 0.3 + 0.1);
      this.a   = Math.random() * 0.55 + 0.05;
      this.hue = Math.random() > 0.5 ? 250 : 190; // violet or cyan
    }
    update() {
      this.x += this.vx;
      this.y += this.vy;
      if (this.y < -5 || this.x < -5 || this.x > W + 5) this.reset();
    }
    draw() {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${this.hue}, 85%, 75%, ${this.a})`;
      ctx.fill();
    }
  }

  function spawn(count) {
    for (let i = 0; i < count; i++) particles.push(new Particle());
  }

  function animate() {
    ctx.clearRect(0, 0, W, H);
    particles.forEach(p => { p.update(); p.draw(); });
    requestAnimationFrame(animate);
  }

  resize();
  spawn(80);
  animate();
  window.addEventListener('resize', () => { resize(); });
}

/* ══════════════════ CURSOR GLOW ══════════════════ */
function initCursorGlow() {
  if (!window.matchMedia('(pointer: fine)').matches) return;
  const glow = document.getElementById('cursor-glow');
  let tx = 0, ty = 0;

  document.addEventListener('mousemove', e => {
    tx = e.clientX; ty = e.clientY;
    glow.style.left = tx + 'px';
    glow.style.top  = ty + 'px';
  });
}

/* ══════════════════ SCROLL PROGRESS ══════════════════ */
function initScrollProgress() {
  const bar = document.getElementById('scroll-progress');
  window.addEventListener('scroll', () => {
    const h   = document.documentElement;
    const pct = (h.scrollTop / (h.scrollHeight - h.clientHeight)) * 100;
    bar.style.width = pct + '%';
  }, { passive: true });
}

/* ══════════════════ NAVBAR ══════════════════ */
function initNavbar() {
  const navbar   = document.getElementById('navbar');
  const hamburger = document.getElementById('hamburger');
  const navLinks  = document.getElementById('nav-links');
  const sections  = document.querySelectorAll('main section[id]');
  const links     = document.querySelectorAll('.nav-link');

  window.addEventListener('scroll', () => {
    const sy = window.scrollY;
    navbar.classList.toggle('scrolled', sy > 60);
    document.getElementById('scroll-top').classList.toggle('visible', sy > 500);

    let current = '';
    sections.forEach(sec => {
      if (sy >= sec.offsetTop - 140) current = sec.id;
    });
    links.forEach(a => a.classList.toggle('active', a.dataset.section === current));
  }, { passive: true });

  hamburger.addEventListener('click', () => {
    const open = navLinks.classList.toggle('open');
    hamburger.classList.toggle('open', open);
  });

  // Smooth scroll for all anchor links
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', e => {
      const target = document.querySelector(a.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      const top = target.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo({ top, behavior: 'smooth' });
      navLinks.classList.remove('open');
      hamburger.classList.remove('open');
    });
  });
}

/* ══════════════════ TYPEWRITER ══════════════════ */
function initTypewriter() {
  const el   = document.getElementById('typewriter');
  let ri = 0, ci = 0, deleting = false;

  function tick() {
    const role = TYPEWRITER_ROLES[ri] || '';
    if (!deleting) {
      el.textContent = role.slice(0, ++ci);
      if (ci === role.length) { deleting = true; setTimeout(tick, 1600); return; }
    } else {
      el.textContent = role.slice(0, --ci);
      if (ci === 0) { deleting = false; ri = (ri + 1) % TYPEWRITER_ROLES.length; }
    }
    setTimeout(tick, deleting ? 45 : 90);
  }
  tick();
}

/* ══════════════════ COUNTERS ══════════════════ */
function initCounters() {
  const nums = document.querySelectorAll('.stat-num');
  const obs  = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const el    = e.target;
      const end   = parseInt(el.dataset.count);
      const dur   = 1000;
      const step  = 16;
      const inc   = end / (dur / step);
      let cur = 0;
      const timer = setInterval(() => {
        cur += inc;
        if (cur >= end) { cur = end; clearInterval(timer); }
        el.textContent = Math.floor(cur) + (end >= 10 ? '+' : '');
      }, step);
      obs.unobserve(el);
    });
  }, { threshold: 0.5 });
  nums.forEach(n => obs.observe(n));
}

/* ══════════════════ SCROLL HINT ══════════════════ */
function initScrollHint() {
  const hint = document.getElementById('scroll-hint');
  if (!hint) return;
  window.addEventListener('scroll', () => {
    hint.style.opacity = window.scrollY > 80 ? '0' : '1';
  }, { passive: true });
}

/* ══════════════════ PROJECTS ══════════════════ */
function renderProjects() {
  const grid = document.getElementById('projects-grid');
  grid.innerHTML = '';
  PROJECTS.forEach((proj, i) => {
    const card = document.createElement('div');
    card.className = 'project-card';
    card.style.transitionDelay = (i % 3) * 0.08 + 's';
    const numStr = i + 1 < 10 ? `0${i + 1}` : `${i + 1}`;
    card.innerHTML = `
      <div class="project-card-top">
        <div class="project-num">${numStr}</div>
        <div class="project-status-badge" style="--badge-color:${escapeHTML(proj.statusColor || '#22c55e')}">
          <i class="${escapeHTML(proj.statusIcon || 'fa-solid fa-circle-check')}"></i>
          <span>${escapeHTML(proj.status || '')}</span>
        </div>
      </div>
      <div class="project-title">${escapeHTML(proj.title || '')}</div>
      <div class="project-desc">${escapeHTML(proj.description || '')}</div>
      <div class="project-tags">
        ${(proj.tags || []).map(t => `<span class="project-tag">${escapeHTML(t)}</span>`).join('')}
      </div>
    `;
    grid.appendChild(card);
  });

  // Observe cards
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in-view'); obs.unobserve(e.target); }
    });
  }, { threshold: 0.1 });
  document.querySelectorAll('.project-card').forEach(c => obs.observe(c));
}

/* ══════════════════ REVEAL ══════════════════ */
function initReveal() {
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in-view'); obs.unobserve(e.target); }
    });
  }, { threshold: 0.08 });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
}

/* ══════════════════ SKILL BARS ══════════════════ */
function initSkillBars() {
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.querySelectorAll('.skill-fill').forEach(bar => bar.classList.add('animate'));
      obs.unobserve(e.target);
    });
  }, { threshold: 0.3 });
  document.querySelectorAll('.skill-group').forEach(g => obs.observe(g));
}

/* ══════════════════ SCROLL TOP ══════════════════ */
function initScrollTop() {
  document.getElementById('scroll-top').addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

/* ══════════════════ CONTACT FORM ══════════════════ */
function handleSubmit(e) {
  e.preventDefault();
  const btn  = document.getElementById('btn-send');
  const text = document.getElementById('btn-send-text');
  btn.disabled = true;
  text.textContent = 'Sending...';
  setTimeout(() => {
    text.textContent = '✓ Message Sent!';
    btn.style.background = 'linear-gradient(135deg, #22c55e, #16a34a)';
    setTimeout(() => {
      text.textContent = 'Send Message';
      btn.style.background = '';
      btn.disabled = false;
      document.getElementById('contact-form').reset();
    }, 3000);
  }, 1200);
}
