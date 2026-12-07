/* ==========================================================================
   CCCP · Komari — Central Telemetry Bureau
   Zero-dependency Komari monitoring theme with JSON-RPC 2.0 (/api/rpc2),
   in-place DOM live updates (zero re-animation), SVG flags, and World Map.
   ========================================================================== */
(() => {
  'use strict';

  const DEMO_FORCE = /[?&]demo\b/.test(location.search);
  const SHIFT_KEY = 'cccp_komari_shift';
  const VIEW_KEY = 'cccp_komari_view';

  const $ = (s, el = document) => el.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const fmtBytes = (b) => {
    b = Number(b) || 0;
    const u = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    let i = 0;
    while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
    return `${b >= 100 || i === 0 ? b.toFixed(0) : b.toFixed(1)} ${u[i]}`;
  };
  const fmtSpeed = (bps) => fmtBytes(bps) + '/s';
  const fmtUp = (sec) => {
    sec = Number(sec) || 0;
    const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600);
    return d > 0 ? `${d}d ${h}h` : `${h}h ${Math.floor((sec % 3600) / 60)}m`;
  };
  const star6 = (cx, cy, R, r) => {
    const pts = [];
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI / 6) * i - Math.PI / 2;
      const rad = i % 2 === 0 ? (i === 0 || i === 6 ? R : R * 0.86) : r;
      pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`);
    }
    return pts.join(' ');
  };
  const logo = () => `<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="#A3201B"/><polygon points="0,100 100,56 100,100" fill="#141312"/><circle cx="50" cy="50" r="40" fill="none" stroke="#B89A62" stroke-width="2.5"/><circle cx="50" cy="50" r="32" fill="none" stroke="rgba(238,231,215,.28)" stroke-width="1" stroke-dasharray="3 4"/><polygon fill="#EEE7D7" points="${star6(50, 50, 38, 11.2)}"/><circle cx="50" cy="50" r="4.5" fill="#A3201B" stroke="#B89A62" stroke-width="1.5"/></svg>`;
  const ic = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square">${d}</svg>`;
  const I = {
    moon: ic('<path d="M20 14.5A8 8 0 119.5 4a6.5 6.5 0 0010.5 10.5z"/>'),
    close: ic('<path d="M6 6l12 12M18 6L6 18"/>'),
    admin: ic('<rect x="3" y="4" width="18" height="16"/><path d="M7 9h4M7 13h10M7 16h6"/>'),
  };
  const TICKER_ITEMS = [
    '中央遥测通报：全球节点 24 小时值守中',
    '延迟不是借口，延迟是敌人',
    '每一颗 CPU 核心，都在为共同的计划运转',
    '所有中继站心跳数据均已实时归档',
    '提醒：异常高负载节点将自动标红警示',
    '人民的算力，人民来监控',
  ];

  /* ---------- REGION / FLAG / WORLD MAP HELPERS ---------- */
  function regionToIso2(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^[a-zA-Z]{2}$/.test(s)) return s.toUpperCase();
    const cps = Array.from(s).map((c) => c.codePointAt(0));
    if (cps.length >= 2 && cps[0] >= 0x1f1e6 && cps[0] <= 0x1f1ff && cps[1] >= 0x1f1e6 && cps[1] <= 0x1f1ff) {
      return String.fromCharCode(cps[0] - 0x1f1e6 + 65, cps[1] - 0x1f1e6 + 65);
    }
    return '';
  }
  const ISO2_TO_COUNTRY = {
    US: 'United States of America', CA: 'Canada', MX: 'Mexico', BR: 'Brazil', AR: 'Argentina', CL: 'Chile',
    GB: 'United Kingdom', UK: 'United Kingdom', DE: 'Germany', FR: 'France', NL: 'Netherlands', IT: 'Italy',
    ES: 'Spain', PT: 'Portugal', CH: 'Switzerland', SE: 'Sweden', NO: 'Norway', FI: 'Finland', PL: 'Poland',
    CZ: 'Czechia', AT: 'Austria', IE: 'Ireland', BE: 'Belgium', LU: 'Luxembourg', UA: 'Ukraine', RU: 'Russia',
    TR: 'Turkey', IL: 'Israel', AE: 'United Arab Emirates', SA: 'Saudi Arabia', ZA: 'South Africa',
    CN: 'China', HK: 'Hong Kong', MO: 'Hong Kong', TW: 'Taiwan', JP: 'Japan', KR: 'South Korea', SG: 'Singapore',
    MY: 'Malaysia', TH: 'Thailand', VN: 'Vietnam', PH: 'Philippines', ID: 'Indonesia', IN: 'India',
    AU: 'Australia', NZ: 'New Zealand',
  };
  function flagHtml(iso2) {
    const code = iso2 && /^[A-Z]{2}$/.test(iso2) ? iso2 : 'UN';
    return `<img src="./assets/flags/${esc(code)}.svg" alt="${esc(code)}" loading="lazy" onerror="if(!this.dataset.fb){this.dataset.fb=1;this.src='./assets/flags/UN.svg';}">`;
  }

  function telemetryDial(pct, label = 'ONLINE RATIO') {
    const v = Math.max(0, Math.min(100, Number(pct) || 0));
    const segs = 25, on = Math.round((v / 100) * segs);
    const x0 = 20, w = 280, gap = 3, sw = (w - gap * (segs - 1)) / segs;
    let bars = '';
    for (let i = 0; i < segs; i++) {
      const x = x0 + i * (sw + gap), active = i < on, h = i % 5 === 0 ? 30 : 22;
      bars += `<rect x="${x.toFixed(2)}" y="${108 + (30 - h)}" width="${sw.toFixed(2)}" height="${h}" style="fill:${active ? (v < 60 ? 'var(--red)' : 'currentColor') : 'currentColor'}" opacity="${active ? .94 : .14}"/>`;
    }
    const px = x0 + (w * v) / 100;
    return `<svg viewBox="0 0 320 176" role="img" aria-label="${label} ${v.toFixed(1)}%">
      <rect x="4" y="4" width="312" height="168" fill="none" stroke="currentColor" opacity=".2"/>
      <polygon points="302,4 316,4 316,18" style="fill:var(--red)"/>
      <line x1="20" y1="28" x2="300" y2="28" style="stroke:var(--gold)" opacity=".55"/>
      <text x="20" y="21" fill="currentColor" opacity=".6" font-size="8.5" letter-spacing="2" style="font-family:var(--f-mono)">TELEMETRY · 01</text>
      <text x="300" y="21" text-anchor="end" style="fill:var(--gold);font-family:var(--f-mono)" font-size="8.5" letter-spacing="1.6">${v >= 80 ? 'NOMINAL' : 'DEGRADED'}</text>
      <text x="20" y="84" fill="currentColor" style="font-family:var(--f-display)" font-weight="900" font-size="44" letter-spacing="-1.5">${v.toFixed(1)}<tspan font-size="17" dx="3" opacity=".7">%</tspan></text>
      <text x="300" y="76" text-anchor="end" fill="currentColor" opacity=".55" font-size="8.5" letter-spacing="2" style="font-family:var(--f-mono)">${label}</text>
      ${bars}
      <polygon points="${px.toFixed(1)},142 ${(px - 5).toFixed(1)},150 ${(px + 5).toFixed(1)},150" style="fill:var(--red)"/>
      <text x="20" y="162" fill="currentColor" opacity=".55" font-size="8.5" style="font-family:var(--f-mono)">0%</text>
      <text x="160" y="162" text-anchor="middle" fill="currentColor" opacity=".55" font-size="8.5" style="font-family:var(--f-mono)">50%</text>
      <text x="300" y="162" text-anchor="end" fill="currentColor" opacity=".55" font-size="8.5" style="font-family:var(--f-mono)">100%</text>
    </svg>`;
  }

  function barHtml(pct, key) {
    const v = Math.max(0, Math.min(100, Number(pct) || 0));
    const cls = v >= 80 ? 'is-hot' : v >= 60 ? 'is-warn' : '';
    return `<span class="bar-track"><span class="bar-fill ${cls}" data-bar="${key}" style="width:${v.toFixed(1)}%"></span></span>`;
  }

  function sparkline(series, color = 'var(--red)') {
    const W = 680, H = 136, p = 14;
    const pts = series.map((v, i) => {
      const x = p + ((W - p * 2) * i) / Math.max(1, series.length - 1);
      const y = H - p - ((H - p * 2) * Math.max(0, Math.min(100, v))) / 100;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const area = `${p},${H - p} ${pts.join(' ')} ${W - p},${H - p}`;
    return `<svg class="spark" viewBox="0 0 ${W} ${H}">
      <line x1="${p}" y1="${H / 2}" x2="${W - p}" y2="${H / 2}" stroke="currentColor" opacity=".12" stroke-dasharray="4 4"/>
      <polygon points="${area}" style="fill:${color}" opacity=".14"/>
      <polyline points="${pts.join(' ')}" fill="none" style="stroke:${color}" stroke-width="2.2"/>
    </svg>`;
  }

  /* ---------- STATE & DEMO TELEMETRY ---------- */
  const GB = 1073741824;
  const demoNodes = [
    { uuid: 'vostok-01', name: 'VOSTOK-01 · 香港 IEPL', region: 'HK', rawRegion: '🇭🇰', group: '亚太枢纽', cpu_name: 'AMD EPYC 9654', cpu_cores: 4, mem_total: 8 * GB, disk_total: 120 * GB, os: 'Debian 12', virtualization: 'KVM', expired_at: Date.now() + 86400000 * 142, cpu: 28, ram: 46, disk: 34, up: 42e6, down: 185e6, totalUp: 4.2e12, totalDown: 18.6e12, uptime: 86400 * 94, load: '0.62 / 0.58 / 0.51', conn: '412 / 86', online: true },
    { uuid: 'soyuz-03', name: 'SOYUZ-03 · 东京 BGP', region: 'JP', rawRegion: '🇯🇵', group: '亚太枢纽', cpu_name: 'Intel Xeon 8480+', cpu_cores: 4, mem_total: 8 * GB, disk_total: 80 * GB, os: 'Ubuntu 24.04', virtualization: 'KVM', expired_at: Date.now() + 86400000 * 64, cpu: 41, ram: 58, disk: 49, up: 68e6, down: 240e6, totalUp: 7.8e12, totalDown: 29.4e12, uptime: 86400 * 128, load: '1.14 / 0.96 / 0.88', conn: '620 / 114', online: true },
    { uuid: 'mir-05', name: 'MIR-05 · 新加坡直连', region: 'SG', rawRegion: '🇸🇬', group: '亚太枢纽', cpu_name: 'AMD EPYC 7763', cpu_cores: 2, mem_total: 4 * GB, disk_total: 60 * GB, os: 'Debian 12', virtualization: 'KVM', expired_at: Date.now() + 86400000 * 21, cpu: 19, ram: 39, disk: 28, up: 24e6, down: 92e6, totalUp: 2.1e12, totalDown: 9.7e12, uptime: 86400 * 52, load: '0.31 / 0.28 / 0.25', conn: '218 / 42', online: true },
    { uuid: 'zarya-07', name: 'ZARYA-07 · 洛杉矶骨干', region: 'US', rawRegion: '🇺🇸', group: '美洲干线', cpu_name: 'AMD Ryzen 9 7950X', cpu_cores: 8, mem_total: 16 * GB, disk_total: 240 * GB, os: 'Alpine 3.20', virtualization: 'KVM', expired_at: Date.now() + 86400000 * 310, cpu: 64, ram: 71, disk: 52, up: 112e6, down: 380e6, totalUp: 16.4e12, totalDown: 54.1e12, uptime: 86400 * 214, load: '2.45 / 2.12 / 1.98', conn: '1040 / 260', online: true },
    { uuid: 'buran-09', name: 'BURAN-09 · 法兰克福 CN2', region: 'DE', rawRegion: '🇩🇪', group: '欧洲战区', cpu_name: 'AMD EPYC 9354', cpu_cores: 4, mem_total: 8 * GB, disk_total: 100 * GB, os: 'Debian 12', virtualization: 'KVM', expired_at: Date.now() + 86400000 * 88, cpu: 84, ram: 82, disk: 61, up: 94e6, down: 290e6, totalUp: 11.2e12, totalDown: 33.8e12, uptime: 86400 * 76, load: '3.12 / 2.84 / 2.40', conn: '890 / 190', online: true },
    { uuid: 'buran-10', name: 'BURAN-10 · 伦敦检修站', region: 'GB', rawRegion: '🇬🇧', group: '欧洲战区', cpu_name: 'Intel Xeon 6338', cpu_cores: 2, mem_total: 4 * GB, disk_total: 50 * GB, os: 'Debian 12', virtualization: 'KVM', expired_at: Date.now() + 86400000 * 15, cpu: 0, ram: 0, disk: 44, up: 0, down: 0, totalUp: 1.4e12, totalDown: 5.2e12, uptime: 0, load: '0.00 / 0.00 / 0.00', conn: '0 / 0', online: false },
  ];

  const state = {
    siteName: 'CCCP',
    motto: '每一颗 CPU 核心，都在为共同的计划运转。',
    demo: DEMO_FORCE,
    group: 'all',
    regionFilter: '',
    q: '',
    sort: 'default',
    view: localStorage.getItem(VIEW_KEY) || 'grid',
    nodes: [],
    history: new Map(),
    mapData: null,
    modalUuid: null,
  };

  let rpcId = 1;
  async function rpc2(method, params = {}) {
    const res = await fetch('/api/rpc2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: rpcId++, method, params }),
    });
    if (!res.ok) throw new Error(`RPC2 HTTP ${res.status}`);
    const json = await res.json();
    if (json.error) throw new Error(json.error.message || 'RPC2 error');
    return json.result;
  }

  function applyLatestStatus(statusMap) {
    if (!statusMap || typeof statusMap !== 'object') return;
    state.nodes.forEach((n) => {
      const d = statusMap[n.uuid];
      if (!d) { n.online = false; return; }
      n.online = d.online !== undefined ? !!d.online : true;
      n.cpu = Number(d.cpu?.usage ?? d.cpu ?? 0);
      const ramTotal = Number(d.ram_total ?? d.ram?.total ?? n.mem_total ?? 0);
      const ramUsed = Number(d.ram?.used ?? d.ram ?? 0);
      n.ram = ramTotal > 0 ? (ramUsed / ramTotal) * 100 : (ramUsed <= 100 ? ramUsed : 0);
      const dkTotal = Number(d.disk_total ?? d.disk?.total ?? n.disk_total ?? 0);
      const dkUsed = Number(d.disk?.used ?? d.disk ?? 0);
      n.disk = dkTotal > 0 ? (dkUsed / dkTotal) * 100 : (dkUsed <= 100 ? dkUsed : 0);
      n.down = Number(d.net_in ?? d.network?.down ?? 0);
      n.up = Number(d.net_out ?? d.network?.up ?? 0);
      n.totalUp = Number(d.net_total_up ?? d.network?.totalUp ?? 0);
      n.totalDown = Number(d.net_total_down ?? d.network?.totalDown ?? 0);
      n.uptime = Number(d.uptime ?? 0);
      const l1 = d.load ?? d.load?.load1, l5 = d.load5 ?? d.load?.load5, l15 = d.load15 ?? d.load?.load15;
      n.load = l1 != null ? `${Number(l1).toFixed(2)} / ${Number(l5 || 0).toFixed(2)} / ${Number(l15 || 0).toFixed(2)}` : '—';
      const tcp = d.connections?.tcp ?? d.connections, udp = d.connections_udp ?? d.connections?.udp;
      n.conn = tcp != null ? `${tcp} / ${udp ?? 0}` : '—';
      const h = state.history.get(n.uuid) || [];
      h.push(n.cpu); if (h.length > 24) h.shift();
      state.history.set(n.uuid, h);
    });
  }

  function seedHistory(nodes) {
    nodes.forEach((n) => {
      if (!state.history.has(n.uuid)) {
        const arr = [];
        for (let i = 0; i < 24; i++) arr.push(Math.max(2, Math.min(98, (n.cpu || 10) + Math.sin(i * 0.7) * 6)));
        state.history.set(n.uuid, arr);
      }
    });
  }

  async function loadMap() {
    for (const url of ['./assets/world-map-countries.json', '/assets/world-map-countries.json']) {
      try {
        const r = await fetch(url);
        if (r.ok) {
          state.mapData = await r.json();
          const slot = $('#map-slot');
          if (slot) slot.innerHTML = renderMap();
          return;
        }
      } catch (e) { /* try next */ }
    }
  }

  async function initData() {
    loadMap();

    if (!DEMO_FORCE) {
      try {
        const [pubRes, nodesObj, statusObj] = await Promise.all([
          fetch('/api/public').then((r) => r.ok ? r.json() : {}).catch(() => ({})),
          rpc2('common:getNodes'),
          rpc2('common:getNodesLatestStatus').catch(() => ({})),
        ]);
        const rawList = Array.isArray(nodesObj) ? nodesObj : Object.values(nodesObj || {});
        if (rawList.length >= 0 && nodesObj) {
          if (pubRes?.data?.sitename) state.siteName = pubRes.data.sitename;
          if (pubRes?.data?.theme_settings?.motto) state.motto = pubRes.data.theme_settings.motto;
          state.nodes = rawList.map((x) => {
            const iso2 = regionToIso2(x.region);
            return {
              uuid: x.uuid, name: x.name, region: iso2, rawRegion: x.region || '',
              group: x.group || '默认分组', cpu_name: x.cpu_name || 'Unknown CPU', cpu_cores: x.cpu_cores || 1,
              mem_total: Number(x.mem_total) || 0, disk_total: Number(x.disk_total) || 0, os: x.os || 'Linux',
              virtualization: x.virtualization || 'KVM', expired_at: x.expired_at ? Date.parse(x.expired_at) : null,
              cpu: 0, ram: 0, disk: 0, up: 0, down: 0, totalUp: 0, totalDown: 0, uptime: 0, load: '—', conn: '—', online: false,
            };
          });
          applyLatestStatus(statusObj);
          seedHistory(state.nodes);
          render(true);
          setInterval(async () => {
            try {
              const latest = await rpc2('common:getNodesLatestStatus');
              applyLatestStatus(latest);
              patchLiveDOM();
            } catch (e) { /* keep last known state */ }
          }, 2500);
          return;
        }
      } catch (e) { /* fall back to demo */ }
    }
    state.demo = true;
    state.nodes = demoNodes.map((n) => ({ ...n }));
    seedHistory(state.nodes);
    render(true);
    setInterval(() => {
      state.nodes.forEach((n) => {
        if (!n.online) return;
        n.cpu = Math.max(3, Math.min(97, n.cpu + (Math.random() - 0.48) * 6));
        n.ram = Math.max(8, Math.min(95, n.ram + (Math.random() - 0.5) * 2));
        n.up = Math.max(1e6, n.up * (0.9 + Math.random() * 0.2));
        n.down = Math.max(2e6, n.down * (0.9 + Math.random() * 0.2));
        const h = state.history.get(n.uuid) || [];
        h.push(n.cpu); if (h.length > 24) h.shift();
      });
      patchLiveDOM();
    }, 2500);
  }

  function filteredNodes() {
    const q = state.q.toLowerCase();
    const list = state.nodes.filter((n) => (state.group === 'all' || n.group === state.group)
      && (!state.regionFilter || (ISO2_TO_COUNTRY[n.region] || '') === state.regionFilter)
      && (!q || `${n.name} ${n.region} ${n.group} ${n.os}`.toLowerCase().includes(q)));
    if (state.sort === 'cpu') return [...list].sort((a, b) => b.cpu - a.cpu);
    if (state.sort === 'ram') return [...list].sort((a, b) => b.ram - a.ram);
    if (state.sort === 'net') return [...list].sort((a, b) => (b.up + b.down) - (a.up + a.down));
    return list;
  }

  function renderMap() {
    if (!state.mapData) {
      return `<section class="panel map-panel"><div class="map-head"><span class="label">§02 · 全球部署态势 · World Map</span><span class="label">加载世界地图中…</span></div></section>`;
    }
    const onlineCountries = new Set();
    const offlineCountries = new Set();
    state.nodes.forEach((n) => {
      const c = ISO2_TO_COUNTRY[n.region];
      if (!c) return;
      if (n.online) onlineCountries.add(c); else offlineCountries.add(c);
    });
    const m = state.mapData;
    const paths = m.countries.map((c) => {
      const on = onlineCountries.has(c.name), off = !on && offlineCountries.has(c.name);
      const cls = `map-land${on ? ' has-online' : off ? ' has-offline' : ''}${state.regionFilter === c.name ? ' is-sel' : ''}`;
      const act = on || off ? `data-act="map-country" data-v="${esc(c.name)}"` : '';
      let marker = '';
      if ((on || off) && c.smallRegionMarker) {
        const { x, y } = c.smallRegionMarker;
        marker = `<circle cx="${x}" cy="${y}" r="5.5" style="fill:${on ? 'var(--red)' : 'var(--gold)'};stroke:var(--paper);stroke-width:1.4;cursor:pointer" ${act}><title>${esc(c.name)}</title></circle>`;
      }
      return `<path class="${cls}" d="${c.pathData}" ${act}><title>${esc(c.name)}</title></path>${marker}`;
    }).join('');
    return `<section class="panel map-panel">
      <div class="map-head">
        <div><span class="label">§02 · 全球部署态势 · World Map</span></div>
        <div style="display:flex;align-items:center;gap:12px">
          ${state.regionFilter ? `<button class="tag tag--red" style="cursor:pointer" data-act="map-clear">筛选：${esc(state.regionFilter)} ×</button>` : ''}
          <span class="label">${onlineCountries.size} 个活跃区域</span>
        </div>
      </div>
      <svg class="map-svg" viewBox="0 0 ${m.w} ${m.h}" role="img" aria-label="全球节点分布图">
        <path class="map-sphere" d="${m.spherePath}"/>
        <path class="map-grat" d="${m.graticulePath}"/>
        ${paths}
      </svg>
    </section>`;
  }

  function mountShell() {
    if ($('#root')) return;
    $('#app').innerHTML = `
      <header class="topbar"><div class="topbar__in">
        <a class="brand" href="#">${logo()}<div><div class="brand__title">${esc(state.siteName)}</div><div class="brand__sub">Central Telemetry Bureau · Komari</div></div></a>
        <div class="topbar__spacer"></div>
        <span class="live-pill hide-sm"><span class="lamp lamp--on"></span>${state.demo ? '演示遥测 · LIVE' : '实时遥测 · RPC2'}</span>
        <div class="clock hide-sm">中央标准时 <b id="clock">--:--:--</b></div>
        <a class="icon-btn" href="/admin" title="管理后台 · Admin" aria-label="管理后台">${I.admin}</a>
        <button class="icon-btn" data-act="shift" title="切换日班 / 夜班">${I.moon}</button>
      </div></header>
      <main class="page" id="root"></main>
      <div id="modal-slot"></div>`;
  }

  function render(initial = false) {
    mountShell();
    const all = state.nodes;
    const online = all.filter((n) => n.online).length;
    const ratio = all.length ? (online / all.length) * 100 : 0;
    const sumUp = all.reduce((a, n) => a + (n.online ? n.up : 0), 0);
    const sumDown = all.reduce((a, n) => a + (n.online ? n.down : 0), 0);
    const sumTotal = all.reduce((a, n) => a + n.totalUp + n.totalDown, 0);
    const groups = ['all', ...new Set(all.map((n) => n.group))];
    const list = filteredNodes();

    $('#root').innerHTML = `
      <header class="phead" ${initial ? '' : 'style="animation:none"'}>
        <div class="phead__no" ${initial ? '' : 'style="animation:none"'}>01</div>
        <div class="phead__title" ${initial ? '' : 'style="animation:none"'}>
          <div class="label">Central Telemetry · 中央遥测监控局</div>
          <h1>全球中继节点实时态势</h1>
          <p class="phead__desc">${esc(state.motto)}</p>
        </div>
      </header>

      <div class="ticker" aria-hidden="true"><div class="ticker__track">${[...TICKER_ITEMS, ...TICKER_ITEMS].map((t) => `<span>${esc(t)}</span>`).join('')}</div></div>

      <section class="panel panel--ink hero" id="hero-box" ${initial ? '' : 'style="animation:none"'}>
        <div class="hero__deco"></div>
        <div>
          <div class="label">§01 · 全网运行汇总 · Fleet Telemetry</div>
          <h2 id="hero-headline" style="font-size:clamp(20px,2.2vw,26px);margin-top:8px">${online} / ${all.length} 台节点正在按计划值守</h2>
          <div class="hero__kpis">
            <div class="kpi"><span class="label">在线节点</span><b id="kpi-online">${online}<small> / ${all.length}</small></b></div>
            <div class="kpi"><span class="label">实时总下行</span><b id="kpi-down">${fmtSpeed(sumDown)}</b></div>
            <div class="kpi"><span class="label">实时总上行</span><b id="kpi-up">${fmtSpeed(sumUp)}</b></div>
            <div class="kpi"><span class="label">累计总流量</span><b id="kpi-total">${fmtBytes(sumTotal)}</b></div>
          </div>
        </div>
        <div class="hero__dial" id="hero-dial">${telemetryDial(ratio)}</div>
      </section>

      <div class="hazard" style="margin-top:var(--gap)"></div>
      <div id="map-slot">${renderMap()}</div>

      <div class="toolbar">
        <div class="seg">${groups.map((g) => `<button class="${state.group === g ? 'is-on' : ''}" data-act="group" data-v="${esc(g)}">${g === 'all' ? '全部战区' : esc(g)}</button>`).join('')}</div>
        <input class="input" data-input="q" placeholder="搜索节点 / 区域 / 系统…" value="${esc(state.q)}" style="min-width:210px">
        <select class="select" data-input="sort" aria-label="排序">
          <option value="default" ${state.sort === 'default' ? 'selected' : ''}>默认排序</option>
          <option value="cpu" ${state.sort === 'cpu' ? 'selected' : ''}>按 CPU 负载</option>
          <option value="ram" ${state.sort === 'ram' ? 'selected' : ''}>按内存占用</option>
          <option value="net" ${state.sort === 'net' ? 'selected' : ''}>按实时吞吐</option>
        </select>
        <div class="seg" style="margin-left:auto">
          <button class="${state.view === 'grid' ? 'is-on' : ''}" data-act="view" data-v="grid">卡片矩阵</button>
          <button class="${state.view === 'table' ? 'is-on' : ''}" data-act="view" data-v="table">工业表格</button>
        </div>
      </div>

      <div id="nodes-container">${renderNodes(list)}</div>

      <footer class="foot">
        <span>CCCP · CENTRAL TELEMETRY BUREAU</span>
        <span>KOMARI THEME v1.2.0 · ${state.demo ? 'DEMO' : 'ONLINE'}</span>
      </footer>`;
  }

  function renderNodes(list) {
    if (!list.length) return `<div class="panel" style="padding:48px;text-align:center"><p class="muted">当前筛选条件下暂无节点档案。</p></div>`;
    if (state.view === 'table') {
      return `<section class="panel"><div class="table-wrap"><table class="table"><thead><tr><th>状态</th><th>节点名称</th><th>战区</th><th>CPU</th><th>内存</th><th>磁盘</th><th>实时下/上行</th><th>运行时间</th></tr></thead><tbody>
        ${list.map((n) => `<tr data-act="detail" data-id="${esc(n.uuid)}" data-uuid="${esc(n.uuid)}">
          <td><span class="lamp lamp--${n.online ? 'on' : 'off'}" data-f="lamp"></span></td>
          <td><div style="display:flex;align-items:center;gap:10px"><span class="node-flag" style="width:30px;height:21px">${flagHtml(n.region, n.rawRegion)}</span><b>${esc(n.name)}</b></div></td>
          <td><span class="tag tag--gold">${esc(n.group)}</span></td>
          <td class="mono" data-f="cpu">${n.cpu.toFixed(1)}%</td>
          <td class="mono" data-f="ram">${n.ram.toFixed(1)}%</td>
          <td class="mono" data-f="disk">${n.disk.toFixed(1)}%</td>
          <td class="mono" data-f="net">↓${fmtSpeed(n.down)} / ↑${fmtSpeed(n.up)}</td>
          <td class="mono muted" data-f="up">${n.online ? fmtUp(n.uptime) : '离线'}</td>
        </tr>`).join('')}
      </tbody></table></div></section>`;
    }
    return `<div class="nodes-grid">${list.map((n, idx) => {
      const days = n.expired_at ? Math.max(0, Math.ceil((n.expired_at - Date.now()) / 86400000)) : null;
      return `<article class="panel node-card ${n.online ? '' : 'is-off'}" data-act="detail" data-id="${esc(n.uuid)}" data-uuid="${esc(n.uuid)}" tabindex="0">
        <div class="node-bar">
          <span class="node-bar__no">№ ${pad(idx + 1)}</span>
          <span class="label">${esc(n.region || 'UN')} · ${n.cpu_cores}C / ${fmtBytes(n.mem_total)}</span>
        </div>
        <div class="node-body">
          <div class="node-head">
            <span class="node-flag">${flagHtml(n.region)}</span>
            <div class="node-title"><h3>${esc(n.name)}</h3><span class="label">${esc(n.group)} · ${esc(n.os)}</span></div>
            <span class="stamp ${n.online ? 'stamp--green' : 'stamp--red'}" data-f="stamp">${n.online ? '在役' : '检修'}</span>
          </div>
          <div class="bars">
            <div class="bar-row"><span class="label">CPU</span>${barHtml(n.cpu, 'cpu')}<span class="mono" data-f="cpu" style="text-align:right;font-size:12px">${n.cpu.toFixed(0)}%</span></div>
            <div class="bar-row"><span class="label">RAM</span>${barHtml(n.ram, 'ram')}<span class="mono" data-f="ram" style="text-align:right;font-size:12px">${n.ram.toFixed(0)}%</span></div>
            <div class="bar-row"><span class="label">DSK</span>${barHtml(n.disk, 'disk')}<span class="mono" data-f="disk" style="text-align:right;font-size:12px">${n.disk.toFixed(0)}%</span></div>
          </div>
          <div class="node-net">
            <span data-f="down">↓ ${fmtSpeed(n.down)}</span>
            <span data-f="up-spd" style="text-align:right">↑ ${fmtSpeed(n.up)}</span>
          </div>
          <div class="node-foot">
            <span data-f="up">${n.online ? `UP ${fmtUp(n.uptime)}` : '停机检修'}</span>
            <span>${days != null ? `余 ${days} 天` : '长期服役'}</span>
          </div>
        </div>
      </article>`;
    }).join('')}</div>`;
  }

  /* In-place DOM update: updates metrics smoothly without replacing nodes or replaying animations */
  function patchLiveDOM() {
    const all = state.nodes;
    const online = all.filter((n) => n.online).length;
    const ratio = all.length ? (online / all.length) * 100 : 0;
    const sumUp = all.reduce((a, n) => a + (n.online ? n.up : 0), 0);
    const sumDown = all.reduce((a, n) => a + (n.online ? n.down : 0), 0);
    const sumTotal = all.reduce((a, n) => a + n.totalUp + n.totalDown, 0);
    const hl = $('#hero-headline'); if (hl) hl.textContent = `${online} / ${all.length} 台节点正在按计划值守`;
    const ko = $('#kpi-online'); if (ko) ko.innerHTML = `${online}<small> / ${all.length}</small>`;
    const kd = $('#kpi-down'); if (kd) kd.textContent = fmtSpeed(sumDown);
    const ku = $('#kpi-up'); if (ku) ku.textContent = fmtSpeed(sumUp);
    const kt = $('#kpi-total'); if (kt) kt.textContent = fmtBytes(sumTotal);
    const hd = $('#hero-dial'); if (hd) hd.innerHTML = telemetryDial(ratio);

    all.forEach((n) => {
      const card = document.querySelector(`[data-uuid="${CSS.escape(n.uuid)}"]`);
      if (!card) return;
      card.classList.toggle('is-off', !n.online);
      const lamp = card.querySelector('[data-f="lamp"]');
      if (lamp) lamp.className = `lamp lamp--${n.online ? 'on' : 'off'}`;
      const st = card.querySelector('[data-f="stamp"]');
      if (st) { st.className = `stamp ${n.online ? 'stamp--green' : 'stamp--red'}`; st.textContent = n.online ? '在役' : '检修'; }
      const setBar = (k, v) => {
        const el = card.querySelector(`[data-bar="${k}"]`);
        if (el) {
          const c = Math.max(0, Math.min(100, v));
          el.style.width = `${c.toFixed(1)}%`;
          el.className = `bar-fill ${c >= 80 ? 'is-hot' : c >= 60 ? 'is-warn' : ''}`;
        }
      };
      setBar('cpu', n.cpu); setBar('ram', n.ram); setBar('disk', n.disk);
      const isTable = card.tagName === 'TR';
      const setTxt = (k, t) => { const e = card.querySelector(`[data-f="${k}"]`); if (e) e.textContent = t; };
      setTxt('cpu', isTable ? `${n.cpu.toFixed(1)}%` : `${n.cpu.toFixed(0)}%`);
      setTxt('ram', isTable ? `${n.ram.toFixed(1)}%` : `${n.ram.toFixed(0)}%`);
      setTxt('disk', isTable ? `${n.disk.toFixed(1)}%` : `${n.disk.toFixed(0)}%`);
      setTxt('down', `↓ ${fmtSpeed(n.down)}`);
      setTxt('up-spd', `↑ ${fmtSpeed(n.up)}`);
      setTxt('net', `↓${fmtSpeed(n.down)} / ↑${fmtSpeed(n.up)}`);
      setTxt('up', n.online ? (isTable ? fmtUp(n.uptime) : `UP ${fmtUp(n.uptime)}`) : (isTable ? '离线' : '停机检修'));
    });
    if (state.modalUuid) renderModal(state.modalUuid);
  }

  function renderModal(uuid) {
    const n = state.nodes.find((x) => x.uuid === uuid);
    if (!n) return;
    state.modalUuid = uuid;
    const hist = state.history.get(uuid) || [n.cpu];
    $('#modal-slot').innerHTML = `<div class="modal-bd" data-act="close-modal"><div class="modal" onclick="event.stopPropagation()">
      <div class="modal__head">
        <div><div class="label" style="color:rgba(238,231,215,.6)">Node Dossier · 节点遥测档案</div><h3 style="margin-top:4px">${esc(n.name)}</h3></div>
        <button class="icon-btn" data-act="close-modal" aria-label="关闭">${I.close}</button>
      </div>
      <div class="modal__body">
        <div class="spec-grid">
          <div class="spec-box"><span class="label">处理器 · CPU</span><b>${esc(n.cpu_name)} (${n.cpu_cores}C)</b></div>
          <div class="spec-box"><span class="label">内存 / 磁盘</span><b>${fmtBytes(n.mem_total)} / ${fmtBytes(n.disk_total)}</b></div>
          <div class="spec-box"><span class="label">系统 / 虚拟化</span><b>${esc(n.os)} · ${esc(n.virtualization)}</b></div>
          <div class="spec-box"><span class="label">系统负载 · Load</span><b>${esc(n.load)}</b></div>
          <div class="spec-box"><span class="label">TCP / UDP 连接</span><b>${esc(n.conn)}</b></div>
          <div class="spec-box"><span class="label">累计流量</span><b>↓${fmtBytes(n.totalDown)} / ↑${fmtBytes(n.totalUp)}</b></div>
        </div>
        <div>
          <div class="label" style="margin-bottom:8px">CPU 实时遥测曲线 · Live Telemetry (${n.cpu.toFixed(1)}%)</div>
          ${sparkline(hist)}
        </div>
      </div>
    </div></div>`;
  }

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'shift') {
      const next = document.documentElement.dataset.shift === 'night' ? 'day' : 'night';
      document.documentElement.dataset.shift = next;
      localStorage.setItem(SHIFT_KEY, next);
    } else if (act === 'group') { state.group = el.dataset.v; render(); }
    else if (act === 'view') { state.view = el.dataset.v; localStorage.setItem(VIEW_KEY, state.view); render(); }
    else if (act === 'map-country') { state.regionFilter = state.regionFilter === el.dataset.v ? '' : el.dataset.v; render(); }
    else if (act === 'map-clear') { state.regionFilter = ''; render(); }
    else if (act === 'detail') { renderModal(el.dataset.id); }
    else if (act === 'close-modal') { state.modalUuid = null; $('#modal-slot').innerHTML = ''; }
  });
  document.addEventListener('input', (e) => {
    if (e.target.dataset?.input === 'q') { state.q = e.target.value; $('#nodes-container').innerHTML = renderNodes(filteredNodes()); }
  });
  document.addEventListener('change', (e) => {
    if (e.target.dataset?.input === 'sort') { state.sort = e.target.value; $('#nodes-container').innerHTML = renderNodes(filteredNodes()); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { state.modalUuid = null; $('#modal-slot').innerHTML = ''; } });

  document.documentElement.dataset.shift = localStorage.getItem(SHIFT_KEY) || 'day';
  setInterval(() => {
    const c = $('#clock');
    if (c) { const d = new Date(); c.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; }
  }, 1000);
  initData();
})();
