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
    '遥测通报：全球节点 24 小时持续监测中',
    '延迟不是借口，波动即信号',
    '每一颗 CPU 核心，都在按计划稳定运转',
    '所有节点心跳与吞吐指标已实时同步',
    '高负载节点（≥80%）将自动触发深红警示',
    'Central Command & Control Panel · 构成主义工业遥测主题',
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
  const REGION_OVERRIDES = {
    US: 'United States of America', TR: 'Turkey', MO: 'Macao', HK: 'Hong Kong', TW: 'Taiwan',
    GB: 'United Kingdom', UK: 'United Kingdom', KR: 'South Korea', RU: 'Russia', SG: 'Singapore',
  };
  const regionNamesEn = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
  function iso2ToMapName(iso2) {
    if (!iso2 || iso2 === 'UN') return '';
    if (REGION_OVERRIDES[iso2]) return REGION_OVERRIDES[iso2];
    try { return regionNamesEn?.of(iso2)?.trim() || ''; } catch (e) { return ''; }
  }
  function parseTags(raw) {
    if (!raw) return [];
    const arr = Array.isArray(raw) ? raw : String(raw).split(/[;；,，]/);
    return arr.map((s) => String(s).trim()).filter(Boolean).map((s) => {
      const m = s.match(/^(.+?)<([a-zA-Z0-9#-]+)>$/);
      return m ? { text: m[1].trim(), color: m[2].trim() } : { text: s, color: '' };
    });
  }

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

  function miniScope(series, hot) {
    const W = 180, H = 42, p = 3;
    const arr = series && series.length > 1 ? series : [0, 0];
    const pts = arr.map((v, i) => {
      const x = p + ((W - p * 2) * i) / (arr.length - 1);
      const y = H - p - ((H - p * 2) * Math.max(0, Math.min(100, v))) / 100;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const c = hot ? 'var(--red)' : 'var(--gold)';
    return `<svg class="node-scope__svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="currentColor" opacity=".12" stroke-dasharray="3 3"/>
      <polygon points="${p},${H - p} ${pts.join(' ')} ${W - p},${H - p}" style="fill:${c}" opacity=".16"/>
      <polyline points="${pts.join(' ')}" fill="none" style="stroke:${c}" stroke-width="1.8" vector-effect="non-scaling-stroke"/>
    </svg>`;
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
    motto: '每一颗 CPU 核心，都在按计划稳定运转。',
    demo: DEMO_FORCE,
    group: 'all',
    regionFilter: '',
    q: '',
    sort: 'default',
    view: localStorage.getItem(VIEW_KEY) || 'grid',
    nodes: [],
    history: new Map(),
    mapData: null,
    mapSelected: '',
    mapZoom: 1,
    mapTx: 0,
    mapTy: 0,
    activeUuid: '',
    pingHours: 1,
    pingCache: new Map(),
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
      n.totalUp = Number(d.net_total_out ?? d.net_total_up ?? d.network?.totalUp ?? 0);
      n.totalDown = Number(d.net_total_in ?? d.net_total_down ?? d.network?.totalDown ?? 0);
      n.trafficCycleMode = typeof d.traffic_cycle_mode === 'string' ? d.traffic_cycle_mode : '';
      n.trafficCycleStart = typeof d.traffic_cycle_start === 'string' ? d.traffic_cycle_start : '';
      n.trafficCycleEnd = typeof d.traffic_cycle_end === 'string' ? d.traffic_cycle_end : '';
      n.trafficCalibrated = typeof d.traffic_calibrated === 'boolean' ? d.traffic_calibrated : false;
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
              tags: parseTags(x.tags), public_remark: String(x.public_remark || '').trim(),
              trafficLimit: Number(x.traffic_limit) || 0,
              trafficLimitType: String(x.traffic_limit_type || '').toLowerCase(),
              trafficCycleMode: '', trafficCycleStart: '', trafficCycleEnd: '', trafficCalibrated: false,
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
      && (!state.regionFilter || iso2ToMapName(n.region) === state.regionFilter)
      && (!q || `${n.name} ${n.region} ${n.group} ${n.os} ${(n.tags || []).map((t) => t.text).join(' ')} ${n.public_remark || ''}`.toLowerCase().includes(q)));
    if (state.sort === 'cpu') return [...list].sort((a, b) => b.cpu - a.cpu);
    if (state.sort === 'ram') return [...list].sort((a, b) => b.ram - a.ram);
    if (state.sort === 'net') return [...list].sort((a, b) => (b.up + b.down) - (a.up + a.down));
    return list;
  }

  function buildRegionMap() {
    const map = new Map();
    state.nodes.forEach((n) => {
      const name = iso2ToMapName(n.region);
      if (!name) return;
      let r = map.get(name);
      if (!r) { r = { name, iso2: n.region, online: 0, offline: 0, nodes: [] }; map.set(name, r); }
      r.nodes.push(n);
      if (n.online) r.online++; else r.offline++;
    });
    map.forEach((r) => { r.status = r.online === 0 ? 'offline' : r.offline === 0 ? 'online' : 'partial'; });
    return map;
  }

  // Mainland focus overrides (ignoring distant overseas exclaves like French Guiana / Alaska / Chukotka)
  const MAINLAND_FOCUS = {
    'United States of America': [235, 198, 2.9],
    'France': [506, 174, 4.6],
    'Russia': [655, 118, 2.2],
    'Netherlands': [514, 152, 5.2],
    'United Kingdom': [492, 148, 4.8],
    'Norway': [525, 116, 3.8],
    'Denmark': [524, 142, 5.0],
    'Spain': [488, 196, 4.6],
    'Portugal': [476, 198, 5.2],
    'Canada': [250, 130, 2.4],
    'China': [768, 218, 2.7],
    'Australia': [838, 392, 2.9],
  };

  function focusCountry(name) {
    if (!state.mapData) return;
    const c = state.mapData.countries.find((x) => x.name === name);
    if (!c) return;
    const W = state.mapData.w, H = state.mapData.h;
    let cx = W / 2, cy = H / 2, z = 2.6;
    if (MAINLAND_FOCUS[name]) {
      [cx, cy, z] = MAINLAND_FOCUS[name];
    } else if (c.smallRegionMarker) {
      cx = c.smallRegionMarker.x; cy = c.smallRegionMarker.y; z = 5.4;
    } else if (c.bounds) {
      const [minX, minY, maxX, maxY] = c.bounds;
      cx = (minX + maxX) / 2; cy = (minY + maxY) / 2;
      const bw = Math.max(18, maxX - minX), bh = Math.max(14, maxY - minY);
      z = Math.max(1.8, Math.min(5.2, Math.min((W * 0.55) / bw, (H * 0.55) / bh)));
    }
    state.mapZoom = z;
    state.mapTx = W / 2 - cx * z;
    state.mapTy = H / 2 - cy * z;
  }

  function resetMapView() {
    state.mapSelected = '';
    state.mapZoom = 1; state.mapTx = 0; state.mapTy = 0;
  }

  function renderMap() {
    if (!state.mapData) {
      return `<section class="panel map-panel"><div class="map-head"><span class="label">§02 · 全球部署态势 · World Map</span><span class="label">加载世界地图中…</span></div></section>`;
    }
    const rMap = buildRegionMap();
    const m = state.mapData;
    const paths = m.countries.map((c) => {
      const info = rMap.get(c.name);
      const st = info ? ` st-${info.status}` : '';
      const sel = state.mapSelected === c.name ? ' is-sel' : '';
      const act = info ? `data-act="map-select" data-v="${esc(c.name)}"` : '';
      const tip = info ? `data-tip="${esc(c.name)} · ${info.online}/${info.nodes.length} 在线"` : '';
      let marker = '';
      if (info && c.smallRegionMarker) {
        const { x, y } = c.smallRegionMarker;
        const fill = info.status === 'online' ? 'var(--green)' : info.status === 'partial' ? 'var(--amber)' : 'var(--red)';
        marker = `<circle cx="${x}" cy="${y}" r="5" style="fill:${fill};stroke:var(--paper);stroke-width:1.4;cursor:pointer" ${act} ${tip}/>`;
      }
      return `<path class="map-land${st}${sel}" d="${c.pathData}" ${act} ${tip}/>${marker}`;
    }).join('');
    const selInfo = state.mapSelected ? rMap.get(state.mapSelected) : null;
    const tf = `translate(${state.mapTx.toFixed(1)} ${state.mapTy.toFixed(1)}) scale(${state.mapZoom.toFixed(3)})`;
    return `<section class="panel map-panel">
      <div class="map-head">
        <div style="display:flex;align-items:center;gap:12px">
          <span class="label">§02 · 全球部署态势 · World Map</span>
          ${state.regionFilter ? `<button class="tag tag--red" style="cursor:pointer" data-act="map-clear">已筛选：${esc(state.regionFilter)} ×</button>` : ''}
        </div>
        <div class="map-legend">
          <span><i style="background:var(--green)"></i>全部在线</span>
          <span><i style="background:var(--amber)"></i>部分离线</span>
          <span><i style="background:var(--red)"></i>全部离线</span>
          <span>共 ${rMap.size} 个区域</span>
        </div>
      </div>
      <div class="map-stage ${selInfo ? 'has-side' : ''}">
        <div class="map-canvas" id="map-canvas">
          <svg class="map-svg" viewBox="0 0 ${m.w} ${m.h}" role="img" aria-label="全球节点分布图">
            <g class="map-viewport" id="map-vp" transform="${tf}">
              <path class="map-sphere" d="${m.spherePath}"/>
              <path class="map-grat" d="${m.graticulePath}"/>
              ${paths}
            </g>
          </svg>
          <div class="map-tip" id="map-tip"></div>
          <div class="map-ctrls">
            <button data-act="map-zoom" data-d="1.35" title="放大">+</button>
            <button data-act="map-zoom" data-d="0.74" title="缩小">−</button>
            <button data-act="map-reset" title="重置视角">↺</button>
          </div>
        </div>
        <aside class="map-side">
          ${selInfo ? `
            <div class="map-side__head">
              <div style="display:flex;align-items:center;gap:10px;min-width:0">
                <span class="node-flag" style="width:26px;height:26px">${flagHtml(selInfo.iso2)}</span>
                <div style="min-width:0"><div class="label" style="color:rgba(238,231,215,.6)">Region · 区域详情</div><b style="font-size:13.5px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(selInfo.name)}</b></div>
              </div>
              <button class="icon-btn" style="width:28px;height:28px" data-act="map-reset" aria-label="关闭">${I.close}</button>
            </div>
            <div class="map-side__list">
              ${selInfo.nodes.map((n) => `<div class="map-side__item" data-act="detail" data-id="${esc(n.uuid)}">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px">
                  <b style="font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(n.name)}</b>
                  <span class="lamp lamp--${n.online ? 'on' : 'off'}"></span>
                </div>
                <div class="mono muted" style="font-size:11px">CPU ${n.cpu.toFixed(0)}% · RAM ${n.ram.toFixed(0)}% · ↓${fmtSpeed(n.down)}</div>
              </div>`).join('')}
            </div>
            <div class="map-side__foot">
              <button class="map-btn map-btn--red" data-act="map-filter" data-v="${esc(selInfo.name)}">${state.regionFilter === selInfo.name ? '取消列表筛选' : '筛选下方节点'}</button>
              <button class="map-btn" data-act="map-reset">重置地图</button>
            </div>` : ''}
        </aside>
      </div>
      <div class="map-chips">
        ${Array.from(rMap.values()).map((r) => `<button class="map-chip ${state.mapSelected === r.name ? 'is-on' : ''}" data-act="map-select" data-v="${esc(r.name)}">${flagHtml(r.iso2)}<span>${esc(r.iso2)}</span><span class="muted">${r.online}/${r.nodes.length}</span></button>`).join('')}
      </div>
    </section>`;
  }

  function mountShell() {
    if ($('#root')) return;
    $('#app').innerHTML = `
      <div class="bg-rails" aria-hidden="true">
        <div class="bg-rail bg-rail--l">
          <span class="bg-rail__cross">+</span>
          <span class="bg-rail__txt">SECTOR-04 · TELEMETRY ARCHIVE · 55°45′N 37°37′E</span>
          <span class="bg-rail__bar"></span>
          <span class="bg-rail__cross">+</span>
        </div>
        <div class="bg-rail bg-rail--r">
          <span class="bg-rail__cross">+</span>
          <span class="bg-rail__bar"></span>
          <span class="bg-rail__txt">FREQ 142.8 MHZ · SYNC LOCKED · CCCP-KOMARI</span>
          <span class="bg-rail__cross">+</span>
        </div>
        <svg class="bg-orbital" viewBox="0 0 200 200">
          <circle cx="100" cy="100" r="88" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3 6"/>
          <circle cx="100" cy="100" r="64" fill="none" stroke="currentColor" stroke-width="1"/>
          <polygon fill="currentColor" points="${star6(100, 100, 44, 12.5)}"/>
        </svg>
      </div>
      <header class="topbar"><div class="topbar__in">
        <a class="brand" href="#">${logo()}<div><div class="brand__title">${esc(state.siteName)}</div><div class="brand__sub">Central Telemetry Bureau · Komari</div></div></a>
        <div class="topbar__spacer"></div>
        <span class="live-pill hide-sm"><span class="lamp lamp--on"></span>${state.demo ? '演示遥测 · LIVE' : '实时遥测 · RPC2'}</span>
        <div class="clock hide-sm">标准时 <b id="clock">--:--:--</b></div>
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
          <div class="label">Central Telemetry · 遥测监控台</div>
          <h1>全球节点实时态势</h1>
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
        <div class="seg">${groups.map((g) => `<button class="${state.group === g ? 'is-on' : ''}" data-act="group" data-v="${esc(g)}">${g === 'all' ? '全部分组' : esc(g)}</button>`).join('')}</div>
        <input class="input" data-input="q" placeholder="搜索节点 / 区域 / 系统…" value="${esc(state.q)}" style="min-width:210px">
        <select class="select" data-input="sort" aria-label="排序" style="margin-left:auto">
          <option value="default" ${state.sort === 'default' ? 'selected' : ''}>默认通道序</option>
          <option value="cpu" ${state.sort === 'cpu' ? 'selected' : ''}>按 CPU 负载</option>
          <option value="ram" ${state.sort === 'ram' ? 'selected' : ''}>按内存占用</option>
          <option value="net" ${state.sort === 'net' ? 'selected' : ''}>按实时吞吐</option>
        </select>
      </div>

      <div id="nodes-container">${renderNodes(list)}</div>

      <footer class="foot">
        <span>Powered by Komari · Theme <a href="https://github.com/Bryant-Xue/cccp-komari-theme" target="_blank" rel="noopener" style="text-decoration:underline">CCCP (cccp-komari-theme)</a></span>
        <span>v2.4.0 · ${state.demo ? 'DEMO' : 'LIVE'}</span>
      </footer>`;
  }

  function calcTraffic(n) {
    const t = n.trafficLimitType || '';
    const u = Number(n.totalUp) || 0, d = Number(n.totalDown) || 0;
    const used = t === 'up' ? u : t === 'down' ? d : t === 'max' ? Math.max(u, d) : t === 'min' ? Math.min(u, d) : u + d;
    const badge = t === 'payg' ? 'PAYG' : t === 'fair' ? 'FAIR' : '';
    let resetText = '';
    if (n.trafficCycleEnd) {
      const ts = Date.parse(n.trafficCycleEnd);
      if (!Number.isNaN(ts)) {
        const dt = new Date(ts);
        const left = Math.max(0, Math.ceil((ts - Date.now()) / 86400000));
        resetText = `重置 ${pad(dt.getMonth() + 1)}.${pad(dt.getDate())} (余${left}d)`;
      }
    }
    return { used, limit: n.trafficLimit || 0, badge, resetText, calibrated: !!n.trafficCalibrated };
  }

  function vuClass(v) { return v >= 80 ? 'is-hot' : v >= 60 ? 'is-warn' : ''; }

  function buildDemoPing(uuid) {
    const seed = Array.from(String(uuid)).reduce((a, c) => a + c.charCodeAt(0), 0);
    return [
      { name: '电信 · CT', base: 28 + (seed % 35), loss: 0 },
      { name: '联通 · CU', base: 42 + (seed % 50), loss: seed % 5 === 0 ? 5 : 0 },
      { name: '移动 · CM', base: 55 + (seed % 65), loss: 0 },
    ].map((t, ti) => {
      const vals = [];
      for (let i = 0; i < 20; i++) {
        if (t.loss && i === 13) vals.push(-1);
        else vals.push(Math.max(8, Math.round(t.base + Math.sin(i * 0.8 + ti) * 12 + (seed % 9))));
      }
      const valid = vals.filter((v) => v >= 0);
      const avg = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0;
      const loss = ((vals.length - valid.length) / vals.length) * 100;
      return { name: t.name, latest: valid[valid.length - 1] ?? -1, avg, loss, vals };
    });
  }

  async function fetchPing(uuid, hours) {
    const key = `${uuid}:${hours}`;
    if (state.demo) {
      const d = buildDemoPing(uuid);
      state.pingCache.set(key, d);
      paintPingSlot(uuid, d);
      return;
    }
    try {
      const res = await rpc2('common:getRecords', { uuid, type: 'ping', hours });
      const tasks = Array.isArray(res?.tasks) ? res.tasks : [];
      const recs = Array.isArray(res?.records) ? res.records : [];
      const byTask = new Map();
      tasks.forEach((t) => byTask.set(t.id, { name: t.name || `Task #${t.id}`, vals: [] }));
      recs.forEach((r) => {
        const id = r.task_id ?? r.id;
        if (!byTask.has(id)) byTask.set(id, { name: r.task_name || `Probe #${id}`, vals: [] });
        byTask.get(id).vals.push(Number(r.value ?? -1));
      });
      const list = Array.from(byTask.values()).map((t) => {
        const tail = t.vals.slice(-20);
        const valid = tail.filter((v) => v >= 0);
        const avg = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0;
        const loss = tail.length ? ((tail.length - valid.length) / tail.length) * 100 : 0;
        return { name: t.name, latest: valid[valid.length - 1] ?? -1, avg, loss, vals: tail };
      });
      state.pingCache.set(key, list);
      paintPingSlot(uuid, list);
    } catch (e) {
      paintPingSlot(uuid, []);
    }
  }

  function renderPingRows(list) {
    if (!list) return `<div class="muted mono" style="font-size:11px;padding:6px 0">正在采集延迟遥测…</div>`;
    if (!list.length) return `<div class="muted mono" style="font-size:11px;padding:6px 0">该节点暂无延迟探针数据</div>`;
    return list.map((p) => {
      const max = Math.max(...p.vals.filter((v) => v >= 0), 100);
      const bars = (p.vals.length ? p.vals : Array(20).fill(-1)).map((v) => {
        if (v < 0) return `<i class="is-loss" title="丢包"></i>`;
        const h = Math.max(12, Math.min(100, (v / max) * 100));
        const cls = v >= 180 ? 'is-hi' : v >= 80 ? 'is-mid' : '';
        return `<i class="${cls}" style="height:${h.toFixed(0)}%" title="${v.toFixed(0)} ms"></i>`;
      }).join('');
      return `<div class="ping-row">
        <div class="ping-row__top">
          <span class="ping-row__name">${esc(p.name)}</span>
          <span>${p.latest >= 0 ? `${p.latest.toFixed(0)}ms` : 'TIMEOUT'} <span class="muted">avg ${p.avg.toFixed(0)}ms</span>${p.loss > 0 ? ` <span class="red">${p.loss.toFixed(0)}%损</span>` : ''}</span>
        </div>
        <div class="ping-bars">${bars}</div>
      </div>`;
    }).join('');
  }

  function paintPingSlot(uuid, list) {
    if (state.activeUuid !== uuid) return;
    const slot = $('#ping-slot');
    if (slot) slot.innerHTML = renderPingRows(list);
  }

  function renderInspector(n, lockAnim = false) {
    if (!n) return `<div class="inspector"><p class="muted">请选择左侧任意通道以接入主示波器。</p></div>`;
    const hist = state.history.get(n.uuid) || [n.cpu];
    const days = n.expired_at ? Math.max(0, Math.ceil((n.expired_at - Date.now()) / 86400000)) : null;
    const pKey = `${n.uuid}:${state.pingHours}`;
    const pList = state.pingCache.get(pKey);
    if (!pList) setTimeout(() => fetchPing(n.uuid, state.pingHours), 0);
    return `<aside class="inspector" id="inspector" data-insp="${esc(n.uuid)}">
      <div class="inspector__head">
        <span class="node-flag">${flagHtml(n.region)}</span>
        <div style="min-width:0;flex:1">
          <div class="label">Master Oscilloscope · 主示波器</div>
          <h3 style="font-size:16px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(n.name)}</h3>
        </div>
        <span class="stamp ${n.online ? 'stamp--green' : 'stamp--red'}" data-if="stamp">${n.online ? '在线' : '离线'}</span>
      </div>
      ${(n.tags && n.tags.length) ? `<div class="blade__tags" style="margin-bottom:0">${n.tags.map((t) => `<span class="blade__tag">${esc(t.text)}</span>`).join('')}</div>` : ''}
      ${n.public_remark ? `<div class="remark-box"><div class="label" style="margin-bottom:4px">Public Remark · 公开备注</div>${esc(n.public_remark)}</div>` : ''}
      <div class="inspector__crt ${lockAnim ? 'is-lock' : ''}">
        <div class="inspector__nums">
          <div><span class="label" style="color:rgba(238,231,215,.55)">CPU</span><b data-if="cpu" style="color:${n.cpu >= 80 ? '#E04B42' : '#EEE7D7'}">${n.cpu.toFixed(1)}%</b></div>
          <div><span class="label" style="color:rgba(238,231,215,.55)">RAM</span><b data-if="ram">${n.ram.toFixed(1)}%</b></div>
          <div><span class="label" style="color:rgba(238,231,215,.55)">DSK</span><b data-if="disk">${n.disk.toFixed(1)}%</b></div>
        </div>
        <div data-if="spark">${sparkline(hist, n.cpu >= 75 ? '#D9382E' : '#C4A86F')}</div>
      </div>
      <div class="ping-box">
        <div class="ping-head">
          <span class="label">Ping Telemetry · 延迟遥测</span>
          <div class="ping-tabs">
            ${[1, 6, 24].map((h) => `<button class="${state.pingHours === h ? 'is-on' : ''}" data-act="ping-h" data-h="${h}">${h}H</button>`).join('')}
          </div>
        </div>
        <div id="ping-slot">${renderPingRows(pList)}</div>
      </div>
      <dl class="inspector__kv">
        <dt>处理器</dt><dd>${esc(n.cpu_name)} (${n.cpu_cores}C)</dd>
        <dt>内存 / 磁盘</dt><dd>${fmtBytes(n.mem_total)} / ${fmtBytes(n.disk_total)}</dd>
        <dt>系统环境</dt><dd>${esc(n.os)} · ${esc(n.virtualization)}</dd>
        <dt>实时吞吐</dt><dd data-if="net">↓${fmtSpeed(n.down)} / ↑${fmtSpeed(n.up)}</dd>
        <dt>累计流量</dt><dd data-if="total">${(() => {
          const tr = calcTraffic(n);
          const core = tr.limit > 0 ? `${fmtBytes(tr.used)} / ${fmtBytes(tr.limit)}` : `↓${fmtBytes(n.totalDown)} / ↑${fmtBytes(n.totalUp)}`;
          const b = tr.badge ? ` <span class="tr-badge">${tr.badge}</span>` : '';
          const cal = tr.calibrated ? ` <span class="tr-badge tr-badge--cal">已矫正</span>` : '';
          return core + b + cal;
        })()}</dd>
        ${(() => { const tr = calcTraffic(n); return tr.resetText ? `<dt>流量周期</dt><dd data-if="cycle">${esc(tr.resetText)}</dd>` : ''; })()}
        <dt>系统负载</dt><dd data-if="load">${esc(n.load)}</dd>
        <dt>连接数</dt><dd data-if="conn">${esc(n.conn)}</dd>
        <dt>运行时间</dt><dd data-if="up">${n.online ? fmtUp(n.uptime) : '离线'}${days != null ? ` · 余 ${days} 天` : ''}</dd>
      </dl>
    </aside>`;
  }

  function renderNodes(list) {
    if (!list.length) return `<div class="panel" style="padding:48px;text-align:center"><p class="muted">当前筛选条件下暂无遥测通道。</p></div>`;
    if (!state.activeUuid || !list.some((x) => x.uuid === state.activeUuid)) state.activeUuid = list[0].uuid;
    const activeNode = list.find((x) => x.uuid === state.activeUuid) || list[0];
    return `<section class="console-deck">
      <div class="rack">${list.map((n, idx) => {
        const days = n.expired_at ? Math.max(0, Math.ceil((n.expired_at - Date.now()) / 86400000)) : null;
        return `<div class="blade ${n.uuid === activeNode.uuid ? 'is-active' : ''} ${n.online ? '' : 'is-off'}" data-act="select-blade" data-id="${esc(n.uuid)}" data-uuid="${esc(n.uuid)}" tabindex="0">
          <div class="blade__top">
            <span class="blade__ch">CH-${pad(idx + 1)} · ${n.cpu_cores}C/${fmtBytes(n.mem_total).replace(/\s+/g, '')}</span>
            <span class="lamp lamp--${n.online ? 'on' : 'off'}" data-f="lamp"></span>
          </div>
          <div class="blade__id">
            <span class="node-flag" style="width:28px;height:28px">${flagHtml(n.region)}</span>
            <div style="min-width:0"><div class="blade__name">${esc(n.name)}</div><div class="label" style="font-size:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(n.group)} · ${esc(n.os)}</div></div>
          </div>
          <div class="vu-row">
            <div class="vu-bars" title="CPU / RAM / DSK">
              <div class="vu-chan"><div class="vu-col"><i data-vu="cpu" class="${vuClass(n.cpu)}" style="height:${Math.max(4, n.cpu).toFixed(0)}%"></i></div><span class="vu-lbl">C</span></div>
              <div class="vu-chan"><div class="vu-col"><i data-vu="ram" class="${vuClass(n.ram)}" style="height:${Math.max(4, n.ram).toFixed(0)}%"></i></div><span class="vu-lbl">R</span></div>
              <div class="vu-chan"><div class="vu-col"><i data-vu="disk" class="${vuClass(n.disk)}" style="height:${Math.max(4, n.disk).toFixed(0)}%"></i></div><span class="vu-lbl">D</span></div>
            </div>
            <div class="vu-meta">
              <span>CPU</span><span data-f="cpu">${n.cpu.toFixed(0)}%</span>
              <span>RAM</span><span data-f="ram">${n.ram.toFixed(0)}%</span>
              <span>DSK</span><span data-f="disk">${n.disk.toFixed(0)}%</span>
            </div>
          </div>
          ${(n.tags && n.tags.length) ? `<div class="blade__tags">${n.tags.slice(0, 4).map((t) => `<span class="blade__tag">${esc(t.text)}</span>`).join('')}</div>` : ''}
          <div class="blade__net"><span data-f="down">↓${fmtSpeed(n.down)}</span><span data-f="up-spd">↑${fmtSpeed(n.up)}</span></div>
          <div class="blade__foot"><span data-f="up">${n.online ? `UP ${fmtUp(n.uptime)}` : '离线'}</span><span>${(() => {
            const tr = calcTraffic(n);
            const parts = [];
            if (tr.badge) parts.push(`<span class="tr-badge">${tr.badge}</span>`);
            if (tr.calibrated) parts.push(`<span class="tr-badge tr-badge--cal">校</span>`);
            if (tr.limit > 0) parts.push(`${fmtBytes(tr.used)}/${fmtBytes(tr.limit)}`);
            else if (days != null) parts.push(`余 ${days}d`);
            else parts.push(`总 ${fmtBytes(tr.used)}`);
            return parts.join(' ');
          })()}</span></div>
        </div>`;
      }).join('')}
      </div>
      ${renderInspector(activeNode)}
    </section>`;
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
      const setVu = (k, v) => {
        const el = card.querySelector(`[data-vu="${k}"]`);
        if (el) { el.style.height = `${Math.max(4, Math.min(100, v)).toFixed(0)}%`; el.className = vuClass(v); }
      };
      setVu('cpu', n.cpu); setVu('ram', n.ram); setVu('disk', n.disk);
      const setTxt = (k, t) => { const e = card.querySelector(`[data-f="${k}"]`); if (e) e.textContent = t; };
      setTxt('cpu', `${n.cpu.toFixed(0)}%`);
      setTxt('ram', `${n.ram.toFixed(0)}%`);
      setTxt('disk', `${n.disk.toFixed(0)}%`);
      setTxt('down', `↓${fmtSpeed(n.down)}`);
      setTxt('up-spd', `↑${fmtSpeed(n.up)}`);
    });
    const insp = $('#inspector');
    if (insp && state.activeUuid) {
      const cur = all.find((x) => x.uuid === state.activeUuid);
      if (cur && insp.dataset.insp === cur.uuid) {
        const setI = (k, t) => { const e = insp.querySelector(`[data-if="${k}"]`); if (e) e.textContent = t; };
        setI('cpu', `${cur.cpu.toFixed(1)}%`);
        setI('ram', `${cur.ram.toFixed(1)}%`);
        setI('disk', `${cur.disk.toFixed(1)}%`);
        setI('net', `↓${fmtSpeed(cur.down)} / ↑${fmtSpeed(cur.up)}`);
        setI('total', `↓${fmtBytes(cur.totalDown)} / ↑${fmtBytes(cur.totalUp)}`);
        setI('load', cur.load);
        setI('conn', cur.conn);
        const days = cur.expired_at ? Math.max(0, Math.ceil((cur.expired_at - Date.now()) / 86400000)) : null;
        setI('up', `${cur.online ? fmtUp(cur.uptime) : '离线'}${days != null ? ` · 余 ${days} 天` : ''}`);
        const st = insp.querySelector('[data-if="stamp"]');
        if (st) { st.className = `stamp ${cur.online ? 'stamp--green' : 'stamp--red'}`; st.textContent = cur.online ? '在线' : '离线'; }
        const sp = insp.querySelector('[data-if="spark"]');
        if (sp) sp.innerHTML = sparkline(state.history.get(cur.uuid) || [cur.cpu], cur.cpu >= 75 ? '#D9382E' : '#C4A86F');
      }
    }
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
    if (!el) {
      if (e.target.closest('#map-canvas') && !e.target.closest('.map-ctrls') && (state.mapSelected || state.mapZoom > 1.01)) {
        resetMapView();
        const slot = $('#map-slot'); if (slot) slot.innerHTML = renderMap();
      }
      return;
    }
    const act = el.dataset.act;
    if (act === 'shift') {
      const next = document.documentElement.dataset.shift === 'night' ? 'day' : 'night';
      document.documentElement.dataset.shift = next;
      localStorage.setItem(SHIFT_KEY, next);
    } else if (act === 'group') { state.group = el.dataset.v; render(); }
    else if (act === 'view') { state.view = el.dataset.v; localStorage.setItem(VIEW_KEY, state.view); render(); }
    else if (act === 'map-select') {
      const v = el.dataset.v;
      if (state.mapSelected === v) resetMapView();
      else { state.mapSelected = v; focusCountry(v); }
      const slot = $('#map-slot'); if (slot) slot.innerHTML = renderMap();
    } else if (act === 'map-filter') {
      state.regionFilter = state.regionFilter === el.dataset.v ? '' : el.dataset.v;
      const slot = $('#map-slot'); if (slot) slot.innerHTML = renderMap();
      $('#nodes-container').innerHTML = renderNodes(filteredNodes());
    } else if (act === 'map-zoom') {
      const d = Number(el.dataset.d) || 1, W = state.mapData?.w || 1000, H = state.mapData?.h || 560;
      const nz = Math.max(1, Math.min(6, state.mapZoom * d));
      const ratio = nz / state.mapZoom;
      state.mapTx = W / 2 - (W / 2 - state.mapTx) * ratio;
      state.mapTy = H / 2 - (H / 2 - state.mapTy) * ratio;
      state.mapZoom = nz;
      if (nz <= 1.01) { state.mapZoom = 1; state.mapTx = 0; state.mapTy = 0; }
      const vp = $('#map-vp'); if (vp) vp.setAttribute('transform', `translate(${state.mapTx.toFixed(1)} ${state.mapTy.toFixed(1)}) scale(${state.mapZoom.toFixed(3)})`);
    } else if (act === 'map-reset') {
      resetMapView();
      const slot = $('#map-slot'); if (slot) slot.innerHTML = renderMap();
    } else if (act === 'map-clear') {
      state.regionFilter = '';
      const slot = $('#map-slot'); if (slot) slot.innerHTML = renderMap();
      $('#nodes-container').innerHTML = renderNodes(filteredNodes());
    }
    else if (act === 'select-blade') {
      state.activeUuid = el.dataset.id;
      document.querySelectorAll('.blade').forEach((b) => b.classList.toggle('is-active', b.dataset.uuid === state.activeUuid));
      const cur = state.nodes.find((x) => x.uuid === state.activeUuid);
      const insp = $('#inspector'); if (insp && cur) insp.outerHTML = renderInspector(cur, true);
    } else if (act === 'ping-h') {
      state.pingHours = Number(el.dataset.h) || 1;
      document.querySelectorAll('.ping-tabs button').forEach((b) => b.classList.toggle('is-on', Number(b.dataset.h) === state.pingHours));
      if (state.activeUuid) fetchPing(state.activeUuid, state.pingHours);
    } else if (act === 'detail') {
      state.activeUuid = el.dataset.id;
      renderModal(el.dataset.id);
    }
    else if (act === 'close-modal') { state.modalUuid = null; $('#modal-slot').innerHTML = ''; }
  });
  document.addEventListener('input', (e) => {
    if (e.target.dataset?.input === 'q') { state.q = e.target.value; $('#nodes-container').innerHTML = renderNodes(filteredNodes()); }
  });
  document.addEventListener('change', (e) => {
    if (e.target.dataset?.input === 'sort') { state.sort = e.target.value; $('#nodes-container').innerHTML = renderNodes(filteredNodes()); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { state.modalUuid = null; $('#modal-slot').innerHTML = ''; } });

  let mapDrag = null;
  document.addEventListener('pointerdown', (e) => {
    const cv = e.target.closest('#map-canvas');
    if (!cv || e.target.closest('.map-ctrls') || state.mapZoom <= 1.01) return;
    mapDrag = { x: e.clientX, y: e.clientY, tx: state.mapTx, ty: state.mapTy, rect: cv.getBoundingClientRect() };
    const vp = $('#map-vp'); if (vp) vp.classList.add('is-drag');
  });
  document.addEventListener('pointermove', (e) => {
    const tip = $('#map-tip');
    if (tip) {
      const hit = e.target.closest?.('[data-tip]');
      if (hit && !mapDrag) {
        const cv = $('#map-canvas');
        if (cv) {
          const r = cv.getBoundingClientRect();
          tip.textContent = hit.dataset.tip;
          tip.style.display = 'block';
          tip.style.left = `${Math.min(r.width - 150, Math.max(8, e.clientX - r.left + 12))}px`;
          tip.style.top = `${Math.max(8, e.clientY - r.top - 32)}px`;
        }
      } else tip.style.display = 'none';
    }
    if (!mapDrag || !state.mapData) return;
    const dx = ((e.clientX - mapDrag.x) / mapDrag.rect.width) * state.mapData.w;
    const dy = ((e.clientY - mapDrag.y) / mapDrag.rect.height) * state.mapData.h;
    state.mapTx = mapDrag.tx + dx;
    state.mapTy = mapDrag.ty + dy;
    const vp = $('#map-vp'); if (vp) vp.setAttribute('transform', `translate(${state.mapTx.toFixed(1)} ${state.mapTy.toFixed(1)}) scale(${state.mapZoom.toFixed(3)})`);
  });
  document.addEventListener('pointerup', () => {
    if (!mapDrag) return;
    mapDrag = null;
    const vp = $('#map-vp'); if (vp) vp.classList.remove('is-drag');
  });
  document.addEventListener('wheel', (e) => {
    const cv = e.target.closest?.('#map-canvas');
    if (!cv || !state.mapData) return;
    e.preventDefault();
    const r = cv.getBoundingClientRect();
    const mx = ((e.clientX - r.left) / r.width) * state.mapData.w;
    const my = ((e.clientY - r.top) / r.height) * state.mapData.h;
    const factor = e.deltaY < 0 ? 1.18 : 0.85;
    const nz = Math.max(1, Math.min(6, state.mapZoom * factor));
    const ratio = nz / state.mapZoom;
    state.mapTx = mx - (mx - state.mapTx) * ratio;
    state.mapTy = my - (my - state.mapTy) * ratio;
    state.mapZoom = nz;
    if (nz <= 1.01) { state.mapZoom = 1; state.mapTx = 0; state.mapTy = 0; }
    const vp = $('#map-vp'); if (vp) vp.setAttribute('transform', `translate(${state.mapTx.toFixed(1)} ${state.mapTy.toFixed(1)}) scale(${state.mapZoom.toFixed(3)})`);
  }, { passive: false });
  document.addEventListener('dblclick', (e) => {
    if (!e.target.closest?.('#map-canvas')) return;
    resetMapView();
    const slot = $('#map-slot'); if (slot) slot.innerHTML = renderMap();
  });

  document.documentElement.dataset.shift = localStorage.getItem(SHIFT_KEY) || 'day';
  setInterval(() => {
    const c = $('#clock');
    if (c) { const d = new Date(); c.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; }
  }, 1000);
  initData();
})();
