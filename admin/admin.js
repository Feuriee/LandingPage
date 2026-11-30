/* ═══════════════════════════════════════════════════════════
   admin.js — Feurie Admin Panel Logic & GitHub API
═══════════════════════════════════════════════════════════ */

'use strict';

/* ── Auth Config ─────────────────────────────────────────── */
// SHA-256 hash of admin password (default: "feurie2025")
// Ubah di tab "GitHub & Security" setelah login!
const ADMIN_PASSWORD_HASH = 'e0fe6ad86f5787122513f2ef42ce1c1ab5717f2cd0440bdb909bafe59770f718';
const SESSION_KEY         = 'feurie_admin_session';
const GH_CONFIG_KEY       = 'feurie_gh_config';
const GH_TOKEN_ENC_KEY    = 'feurie_gh_token_enc';
const SESSION_TTL_MS      = 12 * 60 * 60 * 1000; // 12 hours

/* ── State ───────────────────────────────────────────────── */
const state = {
  activeTab: 'profile',
  sessionPassword: null,
  ghConfig: { owner: 'Feuriee', repo: 'LandingPage', branch: 'main' },
  ghToken: '',
  data: {
    profile: null,
    skills: null,
    projects: [],
    projectsDemo: []
  },
  dirty: {
    profile: false,
    skills: false,
    projects: false,
    projectsDemo: false
  }
};

const FILE_MAP = {
  profile:      'data/profile.json',
  skills:       'data/skills.json',
  projects:     'data/projects.json',
  projectsDemo: 'data/projectsDemo.json'
};

const TAB_TITLES = {
  profile:      'Profile & About',
  skills:       'Skills & Engines',
  projects:     'Landing Projects',
  projectsDemo: 'Project Demo',
  settings:     'GitHub & Security'
};

/* ── Crypto Helpers ──────────────────────────────────────── */
async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function deriveAesKey(password, salt) {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptToken(token, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv   = crypto.getRandomValues(new Uint8Array(12));
  const key  = await deriveAesKey(password, salt);
  const enc  = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(token)
  );
  return JSON.stringify({
    salt: btoa(String.fromCharCode(...salt)),
    iv:   btoa(String.fromCharCode(...iv)),
    data: btoa(String.fromCharCode(...new Uint8Array(enc)))
  });
}

async function decryptToken(payloadJson, password) {
  const { salt, iv, data } = JSON.parse(payloadJson);
  const toBytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const key = await deriveAesKey(password, toBytes(salt));
  const dec = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toBytes(iv) },
    key,
    toBytes(data)
  );
  return new TextDecoder().decode(dec);
}

/* ── Toast & Utils ───────────────────────────────────────── */
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icon = type === 'success' ? 'fa-circle-check' : type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-info';
  toast.innerHTML = `<i class="fa-solid ${icon}"></i><span>${escapeHTML(message)}</span>`;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3800);
}

function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function markDirty(tab, isDirty = true) {
  if (!(tab in state.dirty)) return;
  state.dirty[tab] = isDirty;
  const dot = document.getElementById(`dot-${tab}`);
  if (dot) dot.classList.toggle('visible', isDirty);
}

function updateGithubPill() {
  const pill = document.getElementById('github-status-pill');
  if (!pill) return;
  if (state.ghToken) {
    pill.className = 'status-pill connected';
    pill.innerHTML = `<i class="fa-brands fa-github"></i> <span>${escapeHTML(state.ghConfig.owner)}/${escapeHTML(state.ghConfig.repo)}</span>`;
  } else {
    pill.className = 'status-pill disconnected';
    pill.innerHTML = `<i class="fa-brands fa-github"></i> <span>Token belum diatur</span>`;
  }
}

/* ── Auth Flow ───────────────────────────────────────────── */
async function initAuth() {
  const loginForm = document.getElementById('login-form');
  const toggleBtn = document.getElementById('toggle-login-pw');
  const pwInput   = document.getElementById('login-password');
  const errEl     = document.getElementById('login-error');

  toggleBtn.addEventListener('click', () => {
    const isPw = pwInput.type === 'password';
    pwInput.type = isPw ? 'text' : 'password';
    toggleBtn.innerHTML = `<i class="fa-solid ${isPw ? 'fa-eye-slash' : 'fa-eye'}"></i>`;
  });

  // Check existing session
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (saved && saved.hash === ADMIN_PASSWORD_HASH && Date.now() < saved.expiresAt) {
      state.sessionPassword = saved.secret || null;
      await enterDashboard();
      return;
    }
  } catch (_) {}

  loginForm.addEventListener('submit', async e => {
    e.preventDefault();
    errEl.style.display = 'none';
    const pw = pwInput.value;
    const hash = await sha256(pw);
    if (hash !== ADMIN_PASSWORD_HASH) {
      errEl.textContent = 'Password salah. Silakan coba lagi.';
      errEl.style.display = 'block';
      return;
    }

    state.sessionPassword = pw;
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      hash,
      secret: pw,
      expiresAt: Date.now() + SESSION_TTL_MS
    }));
    await enterDashboard();
  });
}

async function enterDashboard() {
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('dashboard').style.display = 'grid';

  try {
    const cfg = JSON.parse(localStorage.getItem(GH_CONFIG_KEY) || 'null');
    if (cfg && cfg.owner && cfg.repo) state.ghConfig = cfg;
  } catch (_) {}

  try {
    const enc = localStorage.getItem(GH_TOKEN_ENC_KEY);
    if (enc && state.sessionPassword) {
      state.ghToken = await decryptToken(enc, state.sessionPassword);
    }
  } catch (_) {
    state.ghToken = '';
  }

  updateGithubPill();
  await loadAllData();
  bindDashboardEvents();
  renderAllTabs();
}

function logout() {
  localStorage.removeItem(SESSION_KEY);
  state.sessionPassword = null;
  state.ghToken = '';
  location.reload();
}

/* ── Load JSON Data ──────────────────────────────────────── */
async function loadAllData() {
  const entries = Object.entries(FILE_MAP);
  await Promise.all(entries.map(async ([key, path]) => {
    try {
      const res = await fetch(`../${path}?v=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data[key] = await res.json();
    } catch (err) {
      showToast(`Gagal memuat ${path}: ${err.message}`, 'error');
    }
  }));
}

/* ── Navigation & Topbar Events ──────────────────────────── */
function bindDashboardEvents() {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('btn-logout').addEventListener('click', logout);

  const sidebar = document.getElementById('sidebar');
  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    sidebar.classList.toggle('open');
  });

  document.getElementById('btn-preview-json').addEventListener('click', openJsonPreview);
  document.getElementById('close-json-modal').addEventListener('click', () => {
    document.getElementById('json-modal').style.display = 'none';
  });
  document.getElementById('btn-copy-json').addEventListener('click', () => {
    const txt = document.getElementById('json-modal-content').textContent;
    navigator.clipboard.writeText(txt).then(() => showToast('JSON disalin ke clipboard!', 'success'));
  });
  document.getElementById('btn-download-json').addEventListener('click', downloadCurrentJson);
  document.getElementById('btn-save-current').addEventListener('click', saveCurrentTabToGitHub);
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${tab}`));
  document.getElementById('tab-title').textContent = TAB_TITLES[tab] || tab;
  document.getElementById('sidebar').classList.remove('open');

  const isDataTab = tab in FILE_MAP;
  document.getElementById('btn-preview-json').style.display = isDataTab ? 'inline-flex' : 'none';
  document.getElementById('btn-save-current').style.display = isDataTab ? 'inline-flex' : 'none';
}

function renderAllTabs() {
  renderProfileTab();
  renderSkillsTab();
  renderLandingProjectsTab();
  renderDemoProjectsTab();
  renderSettingsTab();
}

/* ── TAB 1: PROFILE ──────────────────────────────────────── */
function renderProfileTab() {
  const el = document.getElementById('tab-profile');
  const p  = state.data.profile;
  if (!p) { el.innerHTML = '<p class="help-text">Data profile belum tersedia.</p>'; return; }

  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-card-header"><h3><i class="fa-solid fa-id-card"></i> Hero &amp; Identitas</h3></div>
      <div class="form-row">
        <div class="form-group">
          <label>Nama Depan</label>
          <input type="text" id="p-nameFirst" value="${escapeHTML(p.nameFirst)}" />
        </div>
        <div class="form-group">
          <label>Nama Belakang (Accent)</label>
          <input type="text" id="p-nameLast" value="${escapeHTML(p.nameLast)}" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Handle</label>
          <input type="text" id="p-handle" value="${escapeHTML(p.handle)}" />
        </div>
        <div class="form-group">
          <label>Lokasi</label>
          <input type="text" id="p-location" value="${escapeHTML(p.location)}" />
        </div>
        <div class="form-group">
          <label>Status Badge</label>
          <input type="text" id="p-statusText" value="${escapeHTML(p.statusText)}" />
        </div>
      </div>
      <div class="form-group">
        <label>Typewriter Roles (pisahkan dengan koma)</label>
        <input type="text" id="p-roles" value="${escapeHTML((p.typewriterRoles || []).join(', '))}" />
      </div>
      <div class="form-group">
        <label>Hero Bio (mendukung tag HTML seperti &lt;strong&gt;)</label>
        <textarea id="p-heroBio">${escapeHTML(p.heroBio)}</textarea>
      </div>
      <div class="form-group">
        <label>Footer Year</label>
        <input type="text" id="p-footerYear" value="${escapeHTML(p.footerYear || '2025')}" style="max-width:140px;" />
      </div>
    </div>

    <div class="panel-card">
      <div class="panel-card-header"><h3><i class="fa-solid fa-chart-simple"></i> Hero Stats</h3></div>
      <div class="form-row">
        ${(p.stats || []).map((s, idx) => `
          <div class="item-box">
            <div class="form-group">
              <label>Label #${idx + 1}</label>
              <input type="text" class="p-stat-label" data-idx="${idx}" value="${escapeHTML(s.label)}" />
            </div>
            <div class="form-group" style="margin-bottom:0">
              <label>Angka</label>
              <input type="number" class="p-stat-count" data-idx="${idx}" value="${Number(s.count) || 0}" />
            </div>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="panel-card">
      <div class="panel-card-header"><h3><i class="fa-solid fa-user"></i> About Section</h3></div>
      <div class="form-row">
        <div class="form-group">
          <label>Universitas</label>
          <input type="text" id="p-univ" value="${escapeHTML(p.about?.university)}" />
        </div>
        <div class="form-group">
          <label>Periode</label>
          <input type="text" id="p-period" value="${escapeHTML(p.about?.period)}" />
        </div>
        <div class="form-group">
          <label>Role Label</label>
          <input type="text" id="p-roleLabel" value="${escapeHTML(p.about?.roleLabel)}" />
        </div>
      </div>
      <div class="form-group">
        <label>Paragraf About (1 paragraf per baris, mendukung HTML)</label>
        <textarea id="p-paragraphs" rows="6">${escapeHTML((p.about?.paragraphs || []).join('\n'))}</textarea>
      </div>
      <div class="form-group">
        <label>Interest Chips (format: <code>fa-solid fa-gamepad | RPG Gamer</code> per baris)</label>
        <textarea id="p-chips" rows="4">${escapeHTML((p.about?.chips || []).map(c => `${c.icon} | ${c.label}`).join('\n'))}</textarea>
      </div>
    </div>

    <div class="panel-card">
      <div class="panel-card-header"><h3><i class="fa-solid fa-share-nodes"></i> Social Links</h3></div>
      <div class="form-row">
        <div class="form-group">
          <label>GitHub URL</label>
          <input type="url" id="p-gh-url" value="${escapeHTML(p.socials?.github)}" />
        </div>
        <div class="form-group">
          <label>GitHub Handle</label>
          <input type="text" id="p-gh-handle" value="${escapeHTML(p.socials?.githubHandle)}" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>LinkedIn URL</label>
          <input type="url" id="p-li-url" value="${escapeHTML(p.socials?.linkedin)}" />
        </div>
        <div class="form-group">
          <label>LinkedIn Handle</label>
          <input type="text" id="p-li-handle" value="${escapeHTML(p.socials?.linkedinHandle)}" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Instagram URL</label>
          <input type="url" id="p-ig-url" value="${escapeHTML(p.socials?.instagram)}" />
        </div>
        <div class="form-group">
          <label>Instagram Handle</label>
          <input type="text" id="p-ig-handle" value="${escapeHTML(p.socials?.instagramHandle)}" />
        </div>
      </div>
      <div class="form-group">
        <label>Email</label>
        <input type="email" id="p-email" value="${escapeHTML(p.socials?.email)}" />
      </div>
    </div>
  `;

  el.querySelectorAll('input, textarea').forEach(inp => {
    inp.addEventListener('input', syncProfileFromDom);
  });
}

function syncProfileFromDom() {
  const p = state.data.profile;
  if (!p) return;
  p.nameFirst  = document.getElementById('p-nameFirst').value;
  p.nameLast   = document.getElementById('p-nameLast').value;
  p.handle     = document.getElementById('p-handle').value;
  p.location   = document.getElementById('p-location').value;
  p.statusText = document.getElementById('p-statusText').value;
  p.heroBio    = document.getElementById('p-heroBio').value;
  p.footerYear = document.getElementById('p-footerYear').value;
  p.typewriterRoles = document.getElementById('p-roles').value.split(',').map(s => s.trim()).filter(Boolean);

  document.querySelectorAll('.p-stat-label').forEach(inp => {
    const i = Number(inp.dataset.idx);
    if (p.stats[i]) p.stats[i].label = inp.value;
  });
  document.querySelectorAll('.p-stat-count').forEach(inp => {
    const i = Number(inp.dataset.idx);
    if (p.stats[i]) p.stats[i].count = Number(inp.value) || 0;
  });

  p.about = p.about || {};
  p.about.university = document.getElementById('p-univ').value;
  p.about.period     = document.getElementById('p-period').value;
  p.about.roleLabel  = document.getElementById('p-roleLabel').value;
  p.about.paragraphs = document.getElementById('p-paragraphs').value.split('\n').map(s => s.trim()).filter(Boolean);
  p.about.chips      = document.getElementById('p-chips').value.split('\n').map(line => {
    const [icon, ...rest] = line.split('|');
    if (!icon || rest.length === 0) return null;
    return { icon: icon.trim(), label: rest.join('|').trim() };
  }).filter(Boolean);

  p.socials = p.socials || {};
  p.socials.github          = document.getElementById('p-gh-url').value;
  p.socials.githubHandle    = document.getElementById('p-gh-handle').value;
  p.socials.linkedin        = document.getElementById('p-li-url').value;
  p.socials.linkedinHandle  = document.getElementById('p-li-handle').value;
  p.socials.instagram       = document.getElementById('p-ig-url').value;
  p.socials.instagramHandle = document.getElementById('p-ig-handle').value;
  p.socials.email           = document.getElementById('p-email').value;

  markDirty('profile', true);
}

/* ── TAB 2: SKILLS ───────────────────────────────────────── */
function renderSkillsTab() {
  const el = document.getElementById('tab-skills');
  const s  = state.data.skills;
  if (!s) { el.innerHTML = '<p class="help-text">Data skills belum tersedia.</p>'; return; }

  const groupsHTML = (s.groups || []).map((grp, gi) => `
    <div class="panel-card">
      <div class="panel-card-header">
        <h3><i class="${escapeHTML(grp.icon)}"></i> ${escapeHTML(grp.title)}</h3>
        <button class="btn btn-primary btn-xs" onclick="addSkillItem(${gi})">
          <i class="fa-solid fa-plus"></i> Tambah Skill
        </button>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Judul Group</label>
          <input type="text" value="${escapeHTML(grp.title)}" oninput="updateSkillGroup(${gi}, 'title', this.value)" />
        </div>
        <div class="form-group">
          <label>Icon Class (Font Awesome)</label>
          <input type="text" value="${escapeHTML(grp.icon)}" oninput="updateSkillGroup(${gi}, 'icon', this.value)" />
        </div>
      </div>
      <div class="item-list">
        ${(grp.items || []).map((item, ii) => `
          <div class="item-box">
            <div class="item-box-head">
              <div class="item-box-title">
                <span class="icon-preview-box" style="color:${escapeHTML(item.color)}"><i class="${escapeHTML(item.icon)}"></i></span>
                <span>${escapeHTML(item.name)} (${item.pct}%)</span>
              </div>
              <button class="btn btn-danger btn-xs" onclick="removeSkillItem(${gi}, ${ii})">
                <i class="fa-solid fa-trash"></i> Hapus
              </button>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Nama Skill</label>
                <input type="text" value="${escapeHTML(item.name)}" oninput="updateSkillItem(${gi}, ${ii}, 'name', this.value)" />
              </div>
              <div class="form-group">
                <label>Persentase (0-100)</label>
                <input type="number" min="0" max="100" value="${Number(item.pct) || 0}" oninput="updateSkillItem(${gi}, ${ii}, 'pct', Number(this.value))" />
              </div>
              <div class="form-group">
                <label>Icon Class</label>
                <input type="text" value="${escapeHTML(item.icon)}" oninput="updateSkillItem(${gi}, ${ii}, 'icon', this.value)" />
              </div>
              <div class="form-group">
                <label>Warna</label>
                <div class="color-input-row">
                  <input type="color" value="${escapeHTML(item.color || '#4f9cf9')}" oninput="updateSkillItem(${gi}, ${ii}, 'color', this.value)" />
                  <input type="text" value="${escapeHTML(item.color || '#4f9cf9')}" oninput="updateSkillItem(${gi}, ${ii}, 'color', this.value)" />
                </div>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');

  const ge = s.gameEngines || { title: 'Game Engines', note: '', items: [] };
  const geHTML = `
    <div class="panel-card">
      <div class="panel-card-header">
        <h3><i class="fa-solid fa-gamepad"></i> Game Engines</h3>
        <button class="btn btn-primary btn-xs" onclick="addGameEngine()">
          <i class="fa-solid fa-plus"></i> Tambah Engine
        </button>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Judul</label>
          <input type="text" value="${escapeHTML(ge.title)}" oninput="state.data.skills.gameEngines.title=this.value; markDirty('skills',true)" />
        </div>
        <div class="form-group">
          <label>Badge Catatan</label>
          <input type="text" value="${escapeHTML(ge.note || '')}" oninput="state.data.skills.gameEngines.note=this.value; markDirty('skills',true)" />
        </div>
      </div>
      <div class="item-list">
        ${(ge.items || []).map((item, idx) => `
          <div class="item-box">
            <div class="item-box-head">
              <div class="item-box-title"><span>${escapeHTML(item.icon)}</span> <span>${escapeHTML(item.name)}</span></div>
              <button class="btn btn-danger btn-xs" onclick="removeGameEngine(${idx})"><i class="fa-solid fa-trash"></i> Hapus</button>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Nama Engine</label>
                <input type="text" value="${escapeHTML(item.name)}" oninput="state.data.skills.gameEngines.items[${idx}].name=this.value; markDirty('skills',true)" />
              </div>
              <div class="form-group">
                <label>Emoji / Icon</label>
                <input type="text" value="${escapeHTML(item.icon)}" oninput="state.data.skills.gameEngines.items[${idx}].icon=this.value; markDirty('skills',true)" />
              </div>
              <div class="form-group">
                <label>Badge (Bahasa)</label>
                <input type="text" value="${escapeHTML(item.badge)}" oninput="state.data.skills.gameEngines.items[${idx}].badge=this.value; markDirty('skills',true)" />
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  el.innerHTML = groupsHTML + geHTML;
}

window.updateSkillGroup = (gi, key, val) => {
  state.data.skills.groups[gi][key] = val;
  markDirty('skills', true);
};
window.updateSkillItem = (gi, ii, key, val) => {
  state.data.skills.groups[gi].items[ii][key] = val;
  markDirty('skills', true);
};
window.addSkillItem = (gi) => {
  state.data.skills.groups[gi].items.push({ name: 'New Skill', pct: 70, color: '#4f9cf9', icon: 'fa-solid fa-code' });
  markDirty('skills', true);
  renderSkillsTab();
};
window.removeSkillItem = (gi, ii) => {
  state.data.skills.groups[gi].items.splice(ii, 1);
  markDirty('skills', true);
  renderSkillsTab();
};
window.addGameEngine = () => {
  state.data.skills.gameEngines.items.push({ name: 'Godot', icon: '🕹️', badge: 'GDScript' });
  markDirty('skills', true);
  renderSkillsTab();
};
window.removeGameEngine = (idx) => {
  state.data.skills.gameEngines.items.splice(idx, 1);
  markDirty('skills', true);
  renderSkillsTab();
};

/* ── TAB 3: LANDING PROJECTS ─────────────────────────────── */
function renderLandingProjectsTab() {
  const el = document.getElementById('tab-projects');
  const list = state.data.projects || [];

  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-card-header">
        <h3><i class="fa-solid fa-star"></i> Project di Halaman Utama (${list.length})</h3>
        <button class="btn btn-primary btn-sm" onclick="addLandingProject()">
          <i class="fa-solid fa-plus"></i> Tambah Project
        </button>
      </div>
      <div class="item-list">
        ${list.map((proj, idx) => `
          <div class="item-box">
            <div class="item-box-head">
              <div class="item-box-title">
                <span class="icon-preview-box" style="color:${escapeHTML(proj.statusColor)}"><i class="${escapeHTML(proj.statusIcon)}"></i></span>
                <span>#${idx + 1} · ${escapeHTML(proj.title)}</span>
              </div>
              <div class="item-actions">
                <button class="icon-btn" title="Naik" onclick="moveItem('projects', ${idx}, -1)" ${idx === 0 ? 'disabled' : ''}><i class="fa-solid fa-arrow-up"></i></button>
                <button class="icon-btn" title="Turun" onclick="moveItem('projects', ${idx}, 1)" ${idx === list.length - 1 ? 'disabled' : ''}><i class="fa-solid fa-arrow-down"></i></button>
                <button class="btn btn-danger btn-xs" onclick="removeLandingProject(${idx})"><i class="fa-solid fa-trash"></i></button>
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Judul Project</label>
                <input type="text" value="${escapeHTML(proj.title)}" oninput="updateLandingProj(${idx}, 'title', this.value)" />
              </div>
              <div class="form-group">
                <label>Status Badge</label>
                <input type="text" value="${escapeHTML(proj.status)}" oninput="updateLandingProj(${idx}, 'status', this.value)" />
              </div>
              <div class="form-group">
                <label>Status Icon (Font Awesome)</label>
                <input type="text" value="${escapeHTML(proj.statusIcon)}" oninput="updateLandingProj(${idx}, 'statusIcon', this.value)" />
              </div>
              <div class="form-group">
                <label>Warna Status</label>
                <div class="color-input-row">
                  <input type="color" value="${escapeHTML(proj.statusColor || '#22c55e')}" oninput="updateLandingProj(${idx}, 'statusColor', this.value)" />
                  <input type="text" value="${escapeHTML(proj.statusColor || '#22c55e')}" oninput="updateLandingProj(${idx}, 'statusColor', this.value)" />
                </div>
              </div>
            </div>
            <div class="form-group">
              <label>Deskripsi</label>
              <textarea oninput="updateLandingProj(${idx}, 'description', this.value)">${escapeHTML(proj.description)}</textarea>
            </div>
            <div class="form-group" style="margin-bottom:0">
              <label>Tags (pisahkan dengan koma)</label>
              <input type="text" value="${escapeHTML((proj.tags || []).join(', '))}" oninput="updateLandingProj(${idx}, 'tags', this.value.split(',').map(s=>s.trim()).filter(Boolean))" />
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

window.updateLandingProj = (idx, key, val) => {
  state.data.projects[idx][key] = val;
  markDirty('projects', true);
};
window.addLandingProject = () => {
  state.data.projects.unshift({
    title: 'Project Baru',
    description: 'Deskripsi singkat project baru.',
    status: 'Live',
    statusIcon: 'fa-solid fa-circle-check',
    statusColor: '#22c55e',
    tags: ['Web', 'JavaScript']
  });
  markDirty('projects', true);
  renderLandingProjectsTab();
};
window.removeLandingProject = (idx) => {
  state.data.projects.splice(idx, 1);
  markDirty('projects', true);
  renderLandingProjectsTab();
};

/* ── TAB 4: PROJECT DEMO ─────────────────────────────────── */
function renderDemoProjectsTab() {
  const el = document.getElementById('tab-projectsDemo');
  const list = state.data.projectsDemo || [];

  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-card-header">
        <h3><i class="fa-solid fa-layer-group"></i> Project di Halaman Demo (${list.length})</h3>
        <button class="btn btn-primary btn-sm" onclick="addDemoProject()">
          <i class="fa-solid fa-plus"></i> Tambah Project Demo
        </button>
      </div>
      <div class="item-list">
        ${list.map((proj, idx) => `
          <div class="item-box">
            <div class="item-box-head">
              <div class="item-box-title">
                <span class="icon-preview-box" style="color:${escapeHTML(proj.iconColor)}"><i class="${escapeHTML(proj.icon)}"></i></span>
                <span>#${idx + 1} · ${escapeHTML(proj.title)} <small style="color:var(--muted)">(${escapeHTML(proj.category)})</small></span>
              </div>
              <div class="item-actions">
                <button class="icon-btn" title="Naik" onclick="moveItem('projectsDemo', ${idx}, -1)" ${idx === 0 ? 'disabled' : ''}><i class="fa-solid fa-arrow-up"></i></button>
                <button class="icon-btn" title="Turun" onclick="moveItem('projectsDemo', ${idx}, 1)" ${idx === list.length - 1 ? 'disabled' : ''}><i class="fa-solid fa-arrow-down"></i></button>
                <button class="btn btn-danger btn-xs" onclick="removeDemoProject(${idx})"><i class="fa-solid fa-trash"></i></button>
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Judul</label>
                <input type="text" value="${escapeHTML(proj.title)}" oninput="updateDemoProj(${idx}, 'title', this.value)" />
              </div>
              <div class="form-group">
                <label>Kategori</label>
                <select onchange="updateDemoProj(${idx}, 'category', this.value)">
                  <option value="web" ${proj.category === 'web' ? 'selected' : ''}>Web</option>
                  <option value="mobile" ${proj.category === 'mobile' ? 'selected' : ''}>Mobile</option>
                  <option value="game" ${proj.category === 'game' ? 'selected' : ''}>Game</option>
                </select>
              </div>
              <div class="form-group">
                <label>Tahun</label>
                <input type="text" value="${escapeHTML(proj.year)}" oninput="updateDemoProj(${idx}, 'year', this.value)" />
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Icon Class (Font Awesome)</label>
                <input type="text" value="${escapeHTML(proj.icon)}" oninput="updateDemoProj(${idx}, 'icon', this.value)" />
              </div>
              <div class="form-group">
                <label>Warna Icon</label>
                <div class="color-input-row">
                  <input type="color" value="${escapeHTML(proj.iconColor || '#4f9cf9')}" oninput="updateDemoProj(${idx}, 'iconColor', this.value)" />
                  <input type="text" value="${escapeHTML(proj.iconColor || '#4f9cf9')}" oninput="updateDemoProj(${idx}, 'iconColor', this.value)" />
                </div>
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Link Demo / Live URL</label>
                <input type="url" value="${escapeHTML(proj.link || '')}" oninput="updateDemoProj(${idx}, 'link', this.value)" />
              </div>
              <div class="form-group">
                <label>Link GitHub (kosongkan jika tidak ada)</label>
                <input type="url" value="${escapeHTML(proj.github || '')}" oninput="updateDemoProj(${idx}, 'github', this.value.trim() || null)" />
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Tags (pisahkan koma)</label>
                <input type="text" value="${escapeHTML((proj.tags || []).join(', '))}" oninput="updateDemoProj(${idx}, 'tags', this.value.split(',').map(s=>s.trim()).filter(Boolean))" />
              </div>
              <div class="form-group">
                <label>Tech Stack (pisahkan koma)</label>
                <input type="text" value="${escapeHTML((proj.tech || []).join(', '))}" oninput="updateDemoProj(${idx}, 'tech', this.value.split(',').map(s=>s.trim()).filter(Boolean))" />
              </div>
            </div>
            <div class="form-group">
              <label>Deskripsi Singkat (di card)</label>
              <input type="text" value="${escapeHTML(proj.description)}" oninput="updateDemoProj(${idx}, 'description', this.value)" />
            </div>
            <div class="form-group" style="margin-bottom:0">
              <label>Detail Lengkap (di modal)</label>
              <textarea rows="3" oninput="updateDemoProj(${idx}, 'detail', this.value)">${escapeHTML(proj.detail)}</textarea>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

window.updateDemoProj = (idx, key, val) => {
  state.data.projectsDemo[idx][key] = val;
  markDirty('projectsDemo', true);
};
window.addDemoProject = () => {
  const maxId = state.data.projectsDemo.reduce((m, p) => Math.max(m, Number(p.id) || 0), 0);
  state.data.projectsDemo.unshift({
    id: maxId + 1,
    title: 'Project Demo Baru',
    category: 'web',
    icon: 'fa-solid fa-rocket',
    iconColor: '#4f9cf9',
    tags: ['Web', 'JavaScript'],
    description: 'Deskripsi singkat project.',
    detail: 'Penjelasan detail mengenai fitur dan teknologi yang digunakan.',
    tech: ['HTML5', 'CSS3', 'JavaScript'],
    link: 'https://yhanes-adp.my.id',
    github: null,
    year: String(new Date().getFullYear())
  });
  markDirty('projectsDemo', true);
  renderDemoProjectsTab();
};
window.removeDemoProject = (idx) => {
  state.data.projectsDemo.splice(idx, 1);
  markDirty('projectsDemo', true);
  renderDemoProjectsTab();
};

window.moveItem = (tab, idx, dir) => {
  const arr = state.data[tab];
  const target = idx + dir;
  if (target < 0 || target >= arr.length) return;
  [arr[idx], arr[target]] = [arr[target], arr[idx]];
  markDirty(tab, true);
  if (tab === 'projects') renderLandingProjectsTab();
  if (tab === 'projectsDemo') renderDemoProjectsTab();
};

/* ── TAB 5: SETTINGS & SECURITY ──────────────────────────── */
function renderSettingsTab() {
  const el = document.getElementById('tab-settings');
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-card-header"><h3><i class="fa-brands fa-github"></i> Konfigurasi GitHub Repository</h3></div>
      <div class="alert-info">
        Untuk menyimpan perubahan langsung ke website live, buat <strong>GitHub Personal Access Token (Classic / Fine-grained)</strong> dengan izin akses <code>Contents: Read &amp; Write</code> pada repo ini. Token akan dienkripsi dengan password admin kamu dan hanya disimpan di browser ini.
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>GitHub Owner / Username</label>
          <input type="text" id="gh-owner" value="${escapeHTML(state.ghConfig.owner)}" />
        </div>
        <div class="form-group">
          <label>Repository Name</label>
          <input type="text" id="gh-repo" value="${escapeHTML(state.ghConfig.repo)}" />
        </div>
        <div class="form-group">
          <label>Branch</label>
          <input type="text" id="gh-branch" value="${escapeHTML(state.ghConfig.branch)}" />
        </div>
      </div>
      <div class="form-group">
        <label>GitHub Personal Access Token (PAT)</label>
        <input type="password" id="gh-token" value="${escapeHTML(state.ghToken)}" placeholder="ghp_xxxxxxxxxxxx atau github_pat_xxxx" />
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap;">
        <button class="btn btn-primary btn-sm" id="btn-save-gh">
          <i class="fa-solid fa-floppy-disk"></i> Simpan Konfigurasi Token
        </button>
        <button class="btn btn-ghost btn-sm" id="btn-test-gh">
          <i class="fa-solid fa-plug"></i> Test Koneksi GitHub
        </button>
      </div>
    </div>

    <div class="panel-card">
      <div class="panel-card-header"><h3><i class="fa-solid fa-shield-halved"></i> Ubah Password Admin</h3></div>
      <p class="help-text" style="margin-bottom:14px;">
        Password default awal adalah <code>feurie2025</code>. Sangat disarankan segera menggantinya dengan password pribadi kamu.
      </p>
      <div class="form-row">
        <div class="form-group">
          <label>Password Baru</label>
          <input type="password" id="new-pw-input" placeholder="Masukkan password baru..." />
        </div>
        <div class="form-group">
          <label>SHA-256 Hash (otomatis)</label>
          <input type="text" id="new-pw-hash" readonly placeholder="Hash akan muncul di sini..." />
        </div>
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap;">
        <button class="btn btn-ghost btn-sm" id="btn-copy-hash">
          <i class="fa-solid fa-copy"></i> Copy Hash
        </button>
        <button class="btn btn-primary btn-sm" id="btn-update-pw-repo">
          <i class="fa-solid fa-key"></i> Update Password Langsung ke Repo
        </button>
      </div>
    </div>
  `;

  document.getElementById('btn-save-gh').addEventListener('click', saveGithubSettings);
  document.getElementById('btn-test-gh').addEventListener('click', testGithubConnection);

  const newPwInput = document.getElementById('new-pw-input');
  const newPwHash  = document.getElementById('new-pw-hash');
  newPwInput.addEventListener('input', async () => {
    newPwHash.value = newPwInput.value ? await sha256(newPwInput.value) : '';
  });

  document.getElementById('btn-copy-hash').addEventListener('click', () => {
    if (!newPwHash.value) return showToast('Ketik password baru terlebih dahulu.', 'error');
    navigator.clipboard.writeText(newPwHash.value).then(() => showToast('Hash disalin!', 'success'));
  });

  document.getElementById('btn-update-pw-repo').addEventListener('click', updatePasswordInRepo);
}

async function saveGithubSettings() {
  state.ghConfig = {
    owner:  document.getElementById('gh-owner').value.trim(),
    repo:   document.getElementById('gh-repo').value.trim(),
    branch: document.getElementById('gh-branch').value.trim() || 'main'
  };
  state.ghToken = document.getElementById('gh-token').value.trim();

  localStorage.setItem(GH_CONFIG_KEY, JSON.stringify(state.ghConfig));
  if (state.ghToken && state.sessionPassword) {
    const enc = await encryptToken(state.ghToken, state.sessionPassword);
    localStorage.setItem(GH_TOKEN_ENC_KEY, enc);
  } else if (!state.ghToken) {
    localStorage.removeItem(GH_TOKEN_ENC_KEY);
  }

  updateGithubPill();
  showToast('Konfigurasi GitHub disimpan di browser ini!', 'success');
}

async function testGithubConnection() {
  await saveGithubSettings();
  if (!state.ghToken) return showToast('Masukkan GitHub Token terlebih dahulu.', 'error');
  try {
    const { owner, repo } = state.ghConfig;
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: { Authorization: `Bearer ${state.ghToken}`, Accept: 'application/vnd.github+json' }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    showToast(`Terhubung ke ${data.full_name} (push: ${data.permissions?.push ? 'Ya' : 'Tidak'})`, 'success');
  } catch (err) {
    showToast(`Koneksi gagal: ${err.message}`, 'error');
  }
}

/* ── GitHub Contents API Save ────────────────────────────── */
function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin);
}

function base64ToUtf8(b64) {
  const bin = atob(b64.replace(/\n/g, ''));
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

async function commitFileToGitHub(filePath, contentString, commitMessage) {
  const { owner, repo, branch } = state.ghConfig;
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`;
  const headers = {
    Authorization: `Bearer ${state.ghToken}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json'
  };

  let sha = undefined;
  const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
  if (getRes.ok) {
    const fileInfo = await getRes.json();
    sha = fileInfo.sha;
  } else if (getRes.status !== 404) {
    throw new Error(`Gagal membaca ${filePath} (HTTP ${getRes.status})`);
  }

  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      message: commitMessage,
      content: utf8ToBase64(contentString),
      branch,
      ...(sha ? { sha } : {})
    })
  });

  if (!putRes.ok) {
    const errBody = await putRes.json().catch(() => ({}));
    throw new Error(errBody.message || `HTTP ${putRes.status}`);
  }
  return putRes.json();
}

async function saveCurrentTabToGitHub() {
  const tab = state.activeTab;
  const filePath = FILE_MAP[tab];
  if (!filePath) return;

  if (!state.ghToken) {
    showToast('Atur GitHub Token di tab "GitHub & Security" dulu untuk Save & Deploy.', 'error');
    switchTab('settings');
    return;
  }

  const btn = document.getElementById('btn-save-current');
  const origHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Deploying...';

  try {
    const jsonStr = JSON.stringify(state.data[tab], null, 2) + '\n';
    await commitFileToGitHub(filePath, jsonStr, `chore(admin): update ${filePath}`);
    markDirty(tab, false);
    showToast(`${filePath} berhasil disimpan & di-deploy! Tunggu ~1 menit untuk GitHub Pages.`, 'success');
  } catch (err) {
    showToast(`Gagal deploy: ${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = origHtml;
  }
}

async function updatePasswordInRepo() {
  const newPw = document.getElementById('new-pw-input').value;
  const newHash = document.getElementById('new-pw-hash').value;
  if (!newPw || !newHash) return showToast('Masukkan password baru terlebih dahulu.', 'error');
  if (!state.ghToken) return showToast('Hubungkan GitHub Token terlebih dahulu.', 'error');

  try {
    const { owner, repo, branch } = state.ghConfig;
    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/admin/admin.js?ref=${encodeURIComponent(branch)}`;
    const res = await fetch(apiUrl, {
      headers: { Authorization: `Bearer ${state.ghToken}`, Accept: 'application/vnd.github+json' }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const fileInfo = await res.json();
    const content = base64ToUtf8(fileInfo.content);
    const updated = content.replace(
      /const ADMIN_PASSWORD_HASH = '[a-f0-9]{64}';/,
      `const ADMIN_PASSWORD_HASH = '${newHash}';`
    );
    if (updated === content) throw new Error('Baris ADMIN_PASSWORD_HASH tidak ditemukan.');

    await commitFileToGitHub('admin/admin.js', updated, 'chore(admin): update admin password hash');

    // Re-encrypt token with new password
    const enc = await encryptToken(state.ghToken, newPw);
    localStorage.setItem(GH_TOKEN_ENC_KEY, enc);
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      hash: newHash,
      secret: newPw,
      expiresAt: Date.now() + SESSION_TTL_MS
    }));
    state.sessionPassword = newPw;
    showToast('Password admin berhasil diupdate ke repo!', 'success');
  } catch (err) {
    showToast(`Gagal update password: ${err.message}`, 'error');
  }
}

/* ── JSON Preview & Download ─────────────────────────────── */
function openJsonPreview() {
  const tab = state.activeTab;
  if (!(tab in FILE_MAP)) return;
  document.getElementById('json-modal-title').textContent = `Preview: ${FILE_MAP[tab]}`;
  document.getElementById('json-modal-content').textContent = JSON.stringify(state.data[tab], null, 2);
  document.getElementById('json-modal').style.display = 'flex';
}

function downloadCurrentJson() {
  const tab = state.activeTab;
  if (!(tab in FILE_MAP)) return;
  const blob = new Blob([JSON.stringify(state.data[tab], null, 2) + '\n'], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = FILE_MAP[tab].split('/').pop();
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ── Boot ────────────────────────────────────────────────── */
initAuth();
