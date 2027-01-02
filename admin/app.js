/* 브랜드리움 어드민 화면. 데이터는 api.js(API) 에서만 읽고 쓴다. 사용자 입력은 화면에 넣기 전에 꼭 esc() 를 거친다. */
(() => {
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const fmt = n => Math.round(+n || 0).toLocaleString('ko-KR');
const won = n => fmt(n) + '원';
// 큰 금액은 타일에서 줄여 쓴다: 6,377,453 → 637.7만원
const wonS = n => { n = Math.round(+n || 0); return n >= 1e8 ? (n / 1e8).toFixed(n >= 1e9 ? 0 : 1) + '억원' : n >= 1e5 ? (n / 1e4).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + '만원' : won(n); };
console.assert(wonS(6377453) === '637.7만원' && wonS(45000) === '45,000원' && wonS(123456789) === '1.2억원' && wonS(30000000) === '3000만원', 'wonS');
const pct = (a, b) => (b && a <= b ? (a / b * 100).toFixed(1) + '%' : '-'); // 방문 기록이 막힌 기기의 문의 때문에 100%가 넘으면 틀린 숫자라 보이지 않는다
const D = 864e5;
const kday = API.kday;
const LS = API.LS;

const ST = { new: '새 문의', sent: '본사 전달', contacted: '상담 중', meeting: '미팅', contract: '계약', open: '오픈', hold: '보류', invalid: '무효' };
const ST_AG = { new: '새 문의', sent: '확인함', contacted: '상담', meeting: '제안서', contract: '계약', open: '운영 시작', hold: '보류', invalid: '무효' };
const ST_CL = { new: '새 신청', sent: '확인함', contacted: '안내함', meeting: '입금 기다림', contract: '등록 확정', open: '수료', hold: '보류', invalid: '취소' };
const stOf = own => (own === '_class' ? ST_CL : own ? ST_AG : ST); // own = 우리 것('_agency' 광고 수주, '_class' 강의 신청), 업체 문의는 빈 값
const ST_SITE = { new: '새 문의', sent: '확인함', contacted: '상담 중', meeting: '예약·견적', contract: '계약', open: '완료', hold: '보류', invalid: '무효' }; // 가맹모집이 아닌 업체 홈페이지
const ours = l => l.site[0] === '_';
const stFor = l => (ours(l) ? stOf(l.site) : (sites().find(x => x.id === l.site) || {}).kind === 'site' ? ST_SITE : ST);
const leadHref = l => `#${l.site === '_class' ? 'class' : l.site === '_agency' ? 'agency' : 'leads'}?id=${encodeURIComponent(l.id)}`;
const FLOW = ['new', 'sent', 'contacted', 'meeting', 'contract', 'open', 'hold', 'invalid'];
const SRC = { ad: '네이버 광고', blog: '블로그', search: '검색', ai: 'AI 답변', sns: 'SNS', direct: '직접 방문', etc: '기타' };
const WHERE = { blog: '블로그', place: '플레이스', web: '웹문서', ad: '광고' };
const SITE_ST = { pilot: '시안', active: '정식 운영', paused: '멈춤' }; // 값은 시트·서버와 같고 이름만 바꿈(12-23 대표 "시안인지 정식 운영인지 한눈에")
const SITE_KIND = { franchise: '가맹모집', site: '업체 홈페이지' };
const CHECKS = [['disclosure', '정보공개서 등록 확인 (franchise.ftc.go.kr)'], ['direct1y', '직영점 1년 이상 운영 확인'], ['consign', '개인정보 처리위탁 계약 체결'], ['privacy', '본사 처리방침에 우리 회사를 수탁자로 기재'], ['copyOk', '광고·페이지 문구 본사 서면 승인']];
const WEEK = '일월화수목금토';

const telFmt = p => String(p || '').replace(/\D/g, '').replace(/^(02|0\d{2})(\d{3,4})(\d{4})$/, '$1-$2-$3');
const md = d => `${+d.slice(5, 7)}.${+d.slice(8, 10)}`;
const longDay = d => { const [y, m, dd] = d.split('-').map(Number); return `${m}월 ${dd}일 (${WEEK[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]})`; };
const when = ts => { const s = (Date.now() - ts) / 1000; if (s < 60) return '방금'; if (s < 3600) return Math.floor(s / 60) + '분 전'; if (s < 86400) return Math.floor(s / 3600) + '시간 전'; if (s < 86400 * 7) return Math.floor(s / 86400) + '일 전'; return md(kday(ts)); };
const fullTime = ts => new Date(ts).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' });

/* ---------- 날짜 범위 ---------- */
const today = () => kday(Date.now());
const addDays = (d, n) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };
const mk = (from, to, label) => { const days = []; for (let d = from; d <= to; d = addDays(d, 1)) days.push(d); return { from, to, days, label }; };
function range(p) {
  const t = today();
  if (p === 'month') return mk(t.slice(0, 8) + '01', t, '이번 달');
  if (p === 'prev') { const end = addDays(t.slice(0, 8) + '01', -1); return mk(end.slice(0, 8) + '01', end, '지난 달'); }
  if (/^\d{4}-\d{2}$/.test(p)) { const end = addDays(addDays(p + '-01', 32).slice(0, 8) + '01', -1); return mk(p + '-01', end < t ? end : t, `${+p.slice(5)}월`); }
  return mk(addDays(t, -(+p - 1)), t, `최근 ${p}일`);
}
const prevOf = r => mk(addDays(r.from, -r.days.length), addDays(r.from, -1), '');
console.assert(range('7').days.length === 7 && addDays('2026-12-31', 1) === '2027-01-01' && range('2026-02').days.length >= 28, 'range');

/* ---------- 상태 ---------- */
const S = { data: null, base: {}, openD: {}, err: '', sort: 'cost', adsPreview: null, gate: location.hash === '#boot' ? 'boot' : 'login', gateOk: '', tempPw: null, drafts: {}, openAt: {}, memoDraft: {}, memoFail: {}, form: null, who: '', more: null, checksOpen: false };
const isOwner = () => (API.me() || {}).role === 'owner';
const pwValid = (pw, uid) => pw.length >= 8 && pw.length <= 64 && /[a-zA-Z]/.test(pw) && /\d/.test(pw) && pw !== uid; // 서버 pwOk_ 와 같은 규칙
const sites = () => (S.data ? S.data.sites : []);
const siteName = id => (id === '_agency' ? '브랜드리움' : id === '_class' ? '바이브코딩 강의' : (sites().find(s => s.id === id) || {}).name || id);
const allIds = () => sites().map(s => s.id);

function stats(ids, r) {
  const inR = d => d >= r.from && d <= r.to;
  const daily = S.data.daily.filter(x => ids.includes(x.s) && inR(x.d));
  const leads = S.data.leads.filter(l => ids.includes(l.site) && inR(kday(l.ts)));
  const ads = S.data.ads.filter(a => ids.includes(a.site) && inR(a.d));
  const sum = (arr, k) => arr.reduce((a, x) => a + (+x[k] || 0), 0);
  // 같은 사람(같은 사이트·같은 번호)이 여러 번 보낸 문의는 한 사람으로 센다: 가온밀면 간편 상담 → 자세한 신청서(12-22 점검). 파기돼 번호가 빈 건은 한 건씩
  const people = arr => new Set(arr.map(l => (l.phone ? l.site + '|' + l.phone : l.id))).size;
  const has = st => people(leads.filter(l => st.includes(l.status)));
  return {
    view: sum(daily, 'view'), uv: sum(daily, 'uv'), start: sum(daily, 'start'), call: sum(daily, 'call'), kakao: sum(daily, 'kakao'),
    mobile: daily.reduce((a, x) => a + (x.dev ? x.dev.m : 0), 0),
    leads: people(leads), cost: sum(ads, 'cost'), imp: sum(ads, 'imp'), clk: sum(ads, 'clk'),
    rankW: ads.reduce((a, x) => a + (+x.rank || 0) * (+x.imp || 0), 0),
    talk: has(['contacted', 'meeting', 'contract', 'open']), meet: has(['meeting', 'contract', 'open']), contract: has(['contract', 'open']), open: has(['open']),
    adLeads: people(leads.filter(l => l.src === 'ad')), daily, list: leads, ads
  };
}
const perDay = (st, r, k) => r.days.map(d => st.daily.filter(x => x.d === d).reduce((a, x) => a + (+x[k] || 0), 0));
const leadsPerDay = (st, r) => r.days.map(d => st.list.filter(l => kday(l.ts) === d).length);
const isLate = l => ['new', 'sent'].includes(l.status) && !l.contactedAt && Date.now() - l.ts > D && l.name !== '(파기)';

/* ---------- 할 일(건수)과 확인할 것(업체별 안내) ---------- */
function todos() {
  const L = S.data.leads, n = f => L.filter(f).length, own = isOwner(), fresh = id => l => l.site === id && l.status === 'new';
  return [
    [n(fresh('_agency')), '브랜드리움 상담 신청', '건', '#agency?status=new', 'new'],
    [n(l => !ours(l) && l.status === 'new'), own ? '업체로 온 새 문의' : '새 문의', '건', '#leads?status=new', 'new'],
    [n(l => !ours(l) && isLate(l)), '하루 넘게 연락 안 한 문의', '건', '#leads?status=late', 'bad'],
    [n(fresh('_class')), '강의 신청', '건', '#class?status=new', 'new'],
    [works().filter(w => w.status === 'new').length, '확인할 과제', '개', '#class?tab=works&st=new', ''],
    [(S.data.users || []).filter(u => u.status === 'pending').length, '승인 기다리는 계정', '개', '#users', ''],
    [own ? (S.data.previews || []).filter(p => Date.now() - p.last < D).length : 0, '하루 안에 열어 본 시안', '곳', '#previews', '']
  ].filter(x => x[0]);
}
// [급한 정도, 글, 주소, 단추 이름, 업체]
function alerts() {
  const out = [], now = Date.now(), L = S.data.leads, t = today();
  if (isOwner()) sites().filter(s => s.status !== 'paused').forEach(s => {
    const dv = d => S.data.daily.filter(x => x.s === s.id && x.d === d).reduce((a, x) => a + x.view, 0);
    let before = 0;
    for (let i = 2; i < 16; i++) before += dv(addDays(t, -i));
    if (before >= 28 && dv(t) + dv(addDays(t, -1)) === 0) out.push(['warn', `${s.name}: 날마다 있던 방문이 이틀째 없어요. 사이트가 열리는지 확인하세요.`, `#sites?id=${s.id}`, '업체 보기', s.id]); // 하루 두 번도 안 열리던 곳은 이틀 비는 일이 흔해 알리지 않는다
    const r14 = range('14'), kw = {};
    S.data.ads.filter(a => a.site === s.id && a.d >= r14.from).forEach(a => { kw[a.kw] = (kw[a.kw] || 0) + (+a.cost || 0); });
    Object.keys(kw).filter(k => kw[k] >= 50000 && !L.some(l => l.site === s.id && l.src === 'ad' && l.kw === k && kday(l.ts) >= r14.from))
      .sort((a, b) => kw[b] - kw[a]).slice(0, 2)
      .forEach(k => out.push(['warn', `${s.name}: '${k}' 키워드에 최근 14일 광고비 ${won(kw[k])}을 썼는데 문의가 없어요.`, `#exposure?site=${s.id}`, '키워드 보기', s.id]));
    if (s.kind === 'site') return;
    const chk = s.disclosureChecked ? Date.parse(s.disclosureChecked) : 0, old = !chk || now - chk > 90 * D, miss = CHECKS.filter(([k]) => !(s.checks || {})[k]).length;
    if (old || miss) out.push([old ? 'warn' : 'info', `${s.name}: ${[old && (chk ? '정보공개서를 확인한 지 90일이 넘었어요' : '정보공개서 등록을 아직 확인하지 않았어요'), miss && `법규 점검표 ${miss}개가 비어 있어요`].filter(Boolean).join('. ')}.`, `#sites?id=${s.id}&more=1`, '점검표 열기', s.id]);
  });
  const ret = S.data.retention || 365;
  const soon = L.filter(l => l.name !== '(파기)' && !['contract', 'open'].includes(l.status) && l.ts < now - (ret - 30) * D).length;
  if (soon) out.push(['info', `30일 안에 개인정보가 자동으로 지워질 문의가 ${soon}건 있어요(보관 ${ret}일).`, '#leads?status=all', '문의함', '']);
  const rank = { bad: 0, warn: 1, info: 2 };
  return out.sort((a, b) => rank[a[0]] - rank[b[0]]);
}
const ICON = { bad: '!', warn: '!', info: 'i' };
const alertItem = ([lv, msg, href, act], inSite) => `<li class="alert ${lv}"><span class="ic" aria-hidden="true">${ICON[lv]}</span><p><span class="sr">${lv === 'bad' ? '긴급' : lv === 'warn' ? '주의' : '안내'}: </span>${esc(inSite === true ? msg.slice(msg.indexOf(': ') + 2) : msg)}<a href="${esc(href)}">${esc(act)}</a></p></li>`;

/* ---------- 그래프 (한 색, 마우스를 올리면 값) ---------- */
const niceMax = v => { if (v <= 4) return 4; const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 2.5, 5, 10].map(m => m * p).find(m => m >= v); };
const pending = [];
function chart(kind, days, vals, label, unit) {
  const id = 'c' + Math.random().toString(36).slice(2, 8);
  pending.push(() => drawChart($('#' + id), kind, days, vals, label, unit));
  return `<div class="chart" id="${id}"></div>`;
}
function drawChart(el, kind, days, vals, label, unit) {
  if (!el) return;
  const W = Math.max(260, el.clientWidth), H = kind === 'bar' ? 150 : 210, P = { l: 34, r: 8, t: 10, b: 24 };
  const max = niceMax(Math.max(...vals, 1)), n = days.length, iw = W - P.l - P.r, ih = H - P.t - P.b;
  const step = iw / n;
  const x = i => (kind === 'bar' ? P.l + step * i + step / 2 : P.l + (n === 1 ? iw / 2 : i * iw / (n - 1)));
  const y = v => P.t + ih * (1 - v / max);
  const grid = [0, max / 2, max].map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`).join('');
  const xl = [...new Set([0, Math.floor((n - 1) / 2), n - 1])].map(i => `<text class="ax" x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 && kind !== 'bar' ? 'start' : i === n - 1 && kind !== 'bar' ? 'end' : 'middle'}">${md(days[i])}</text>`).join('');
  let marks = '';
  if (kind === 'line') {
    const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
    marks = `<path class="ar" d="M${pts[0]} L${pts.join(' L')} L${x(n - 1)},${y(0)} L${x(0)},${y(0)}Z"/><path class="ln" d="M${pts.join(' L')}"/><line class="cross" y1="${P.t}" y2="${y(0)}" visibility="hidden"/><circle class="dot" r="5" visibility="hidden"/>`;
  } else {
    const bw = Math.max(2, step - 2); // 막대 사이 2px
    marks = vals.map((v, i) => {
      if (!v) return '';
      const x0 = x(i) - bw / 2, y0 = y(v), r = Math.min(4, bw / 2, y(0) - y0);
      return `<path class="bar" data-i="${i}" d="M${x0},${y(0)} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + bw - r} Q${x0 + bw},${y0} ${x0 + bw},${y0 + r} V${y(0)} Z"/>`;
    }).join('');
  }
  const total = vals.reduce((a, b) => a + b, 0);
  el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(label)} ${md(days[0])}부터 ${md(days[n - 1])}까지, 합계 ${fmt(total)}${unit}, 하루 최고 ${fmt(Math.max(...vals))}${unit}"><g class="grid">${grid}</g>${marks}${xl}<rect x="${P.l}" y="0" width="${iw}" height="${H}" fill="transparent"/></svg><div class="tip" hidden></div>`;
  const svg = $('svg', el), tip = $('.tip', el);
  const show = e => {
    const b = svg.getBoundingClientRect(), mx = e.clientX - b.left;
    const i = Math.max(0, Math.min(n - 1, kind === 'bar' ? Math.floor((mx - P.l) / step) : Math.round((mx - P.l) / (iw / Math.max(1, n - 1)))));
    tip.hidden = false;
    tip.innerHTML = `${longDay(days[i])} <b>${esc(label)} ${fmt(vals[i])}${unit}</b>`;
    tip.style.left = Math.min(Math.max(x(i), 70), W - 70) + 'px';
    tip.style.top = y(vals[i]) + 'px';
    if (kind === 'line') {
      const c = $('.cross', svg), d = $('.dot', svg);
      c.setAttribute('x1', x(i)); c.setAttribute('x2', x(i)); c.setAttribute('visibility', 'visible');
      d.setAttribute('cx', x(i)); d.setAttribute('cy', y(vals[i])); d.setAttribute('visibility', 'visible');
    } else $$('.bar', svg).forEach(p => p.classList.toggle('hl', +p.dataset.i === i));
  };
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; $$('.cross,.dot', svg).forEach(z => z.setAttribute('visibility', 'hidden')); $$('.bar', svg).forEach(p => p.classList.remove('hl')); });
}
const spark = vals => { const m = Math.max(...vals, 1), w = 90, h = 24; return `<svg class="spark" width="${w}" height="${h}" aria-hidden="true"><polyline fill="none" stroke="var(--brand)" stroke-width="1.5" points="${vals.map((v, i) => `${(i * w / Math.max(1, vals.length - 1)).toFixed(1)},${(h - 2 - v / m * (h - 4)).toFixed(1)}`).join(' ')}"/></svg>`; };
const hbars = (items, max) => { const m = max || Math.max(...items.map(i => i.v), 1); return `<div class="hbars">${items.map(i => `<div class="hbar"><span>${esc(i.label)}</span><i style="width:${Math.min(100, i.v / m * 100).toFixed(1)}%"></i><em><b>${fmt(i.v)}</b>${i.note ? ' · ' + esc(i.note) : ''}</em></div>`).join('')}</div>`; };
const dayTable = (r, cols) => `<details class="no-print"><summary class="btn sm">표로 보기</summary><div class="tw"><table><thead><tr><th>날짜</th>${cols.map(c => `<th class="n">${esc(c[0])}</th>`).join('')}</tr></thead><tbody>${r.days.map((d, i) => `<tr><td>${longDay(d)}</td>${cols.map(c => `<td class="n">${fmt(c[1][i])}</td>`).join('')}</tr>`).reverse().join('')}</tbody></table></div></details>`;

/* ---------- 공통 조각 ---------- */
const only = () => !isOwner() && sites().length === 1; // 볼 업체가 하나뿐인 계정: 업체 이름과 고르는 칸을 되풀이하지 않는다
const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'ko');
// 고른 업체가 없으면 '업체 고르기'부터(엉뚱한 업체에 저장하지 않게)
const siteSelect = (name, cur, all = true) => (only() ? `<input type="hidden" name="${name}" value="${esc(all ? 'all' : sites()[0].id)}">`
  : `<select name="${name}" aria-label="업체 고르기">${all ? '<option value="all">전체 업체</option>' : sites().some(s => s.id === cur) ? '' : '<option value="" selected disabled>업체 고르기</option>'}${Object.entries(SITE_ST).map(([st, t]) => { const g = sites().filter(s => s.status === st).sort(byName); return g.length ? `<optgroup label="${t}">${g.map(s => `<option value="${esc(s.id)}" ${s.id === cur ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>`);
// 사이트에 그 칸이 실제로 있는 업체. 새 사이트에 소식·매장 칸을 넣으면 여기에도 더한다(빠지면 그 업체 계정에 메뉴가 안 보인다)
const USES = { posts: ['applesquare-cheonan', 'ikidsart', 'ikidsband', 'lumibookclub', 'mkvision', 'thesoongyeol'], stores: ['gaonmilmyeon', 'dadamgol', 'cranepasta'] };
const uses = (k, id) => !API.isLive() || USES[k].includes(id) || (S.data[k] || []).some(x => x.site === id) || (k === 'stores' && (S.data.menus || []).some(x => x.site === id));
// 업체를 아직 안 골랐을 때
function vPick(route, title, k) {
  const list = f => `<div class="pick">${sites().filter(f).sort(byName).map(s => `<a class="btn" href="#${route}?site=${encodeURIComponent(s.id)}">${esc(s.name)}</a>`).join('')}</div>`, off = k ? sites().filter(s => !uses(k, s.id)).length : 0;
  return `<div class="top"><div><h1>${title}</h1></div></div>${sites().length ? `<section class="panel"><h2>어느 업체를 볼까요?</h2>${list(s => !k || uses(k, s.id))}${off ? `<details class="more" style="margin:16px 0 0"><summary class="btn sm">사이트에 이 칸이 없는 업체 ${off}곳</summary><div style="margin-top:10px">${list(s => !uses(k, s.id))}</div></details>` : ''}</section>` : '<section class="panel muted">먼저 업체 메뉴에서 업체를 등록하세요.</section>'}`;
}
const periodBtns = (cur, opts = ['7', '30', 'month', 'prev']) => `<div class="row" role="group" aria-label="기간">${opts.map(p => `<button class="btn sm" type="button" data-period="${p}" aria-pressed="${p === cur}">${range(p).label}</button>`).join('')}</div>`;
function delta(cur, prev, lowerBetter) {
  if (!prev || cur > prev * 10) return ''; // 지난 기간이 거의 비어 있으면 퍼센트가 뜻이 없다
  const c = (cur - prev) / prev * 100;
  if (Math.abs(c) < 0.5) return '<small>지난 기간과 같음</small>';
  const good = lowerBetter ? c < 0 : c > 0;
  return `<small class="${good ? 'up' : 'down'}">지난 기간보다 ${c > 0 ? '+' : ''}${c.toFixed(0)}%</small>`;
}
// 숫자 이름 풀이: 타일 이름에 마우스를 올리면 보이고, '숫자 뜻 보기'를 누르면 휴대폰에서도 보인다
const TERMS = {
  '방문자': '같은 사람이 하루에 여러 번 와도 1명으로 센 방문자 수',
  '페이지 조회': '사이트 페이지가 열린 횟수(같은 사람이 여러 번 보면 모두 셈)',
  '문의 남긴 비율': '방문자 중 문의를 남긴 사람의 비율',
  '휴대폰 비율': '페이지 조회 중 휴대폰으로 본 비율',
  '광고 노출': '네이버 광고가 검색 결과에 보인 횟수',
  '클릭률': '광고가 보인 횟수 중 눌린 비율',
  '평균 노출 순위': '광고가 검색 결과에서 보인 평균 자리(1위가 맨 위)',
  '문의 1건당 광고비': '광고비를 광고로 들어온 문의 수로 나눈 값'
};
const kpi = (label, val, d) => `<div class="kpi"><span${TERMS[label] ? ` class="term" title="${esc(TERMS[label])}"` : ''}>${esc(label)}</span><b>${val}</b>${d || ''}</div>`;
const terms = labels => `<details class="more terms no-print"><summary class="btn sm">숫자 뜻 보기</summary><dl>${labels.map(k => `<dt>${esc(k)}</dt><dd>${esc(TERMS[k])}</dd>`).join('')}</dl></details>`;
const pill = l => `<span class="pill ${l.status}">${stFor(l)[l.status] || l.status}</span>`;
const qs = () => new URLSearchParams(location.hash.split('?')[1] || '');
const go = (route, params) => { const p = new URLSearchParams(params); location.hash = route + (p.toString() ? '?' + p : ''); };
const hrefQ = patch => { const p = qs(); Object.entries(patch).forEach(([k, v]) => (v === '' || v == null ? p.delete(k) : p.set(k, v))); const r = location.hash.slice(1).split('?')[0] || 'home'; return '#' + r + (p.toString() ? '?' + p : ''); };
const setQ = patch => { location.hash = hrefQ(patch); };
const narrow = () => matchMedia('(max-width:860px)').matches; // 휴대폰 화면(아래 탭 막대가 보이는 너비)
// 받침에 맞춰 '로/으로'(ㄹ 받침은 '로')
const ro = w => { const s = String(w), c = s.charCodeAt(s.length - 1) - 0xAC00, j = c >= 0 && c < 11172 ? c % 28 : 0; return s + (j === 0 || j === 8 ? '로' : '으로'); };
console.assert(ro('본사 전달') === '본사 전달로' && ro('미팅') === '미팅으로' && ro('제안서') === '제안서로' && ro('계약') === '계약으로', 'ro');
// 저장 버튼 표시를 한 가지로: 누르는 동안 '저장 중…', 끝나면 원래 글로
async function saving(btn, job) { const t = btn.textContent; btn.disabled = true; btn.textContent = '저장 중…'; try { return await job(); } finally { btn.disabled = false; btn.textContent = t; } }

/* ---------- 현황 ---------- */
function vHome() {
  const p = qs().get('p') || '30', r = range(p), pr = prevOf(r), ids = allIds(), own = isOwner(), many = sites().length > 1;
  const st = stats(ids, r), ps = stats(ids, pr), ad = st.cost || ps.cost, job = todos(), al = alerts(), show = S.checksOpen ? al : al.slice(0, 3);
  const recent = S.data.leads.slice(0, 6), pv = own ? (S.data.previews || []).slice(0, 5) : [];
  return `<div class="top"><div><h1>현황</h1><p class="hint">${longDay(today())}</p></div></div>
  <section class="todo" aria-label="오늘 할 일">${job.map(([n, t, u, href, c]) => `<a class="ti ${c}" href="${href}"><span>${t}</span><b>${n}${u}</b></a>`).join('') || '<p class="ti none">새로 처리할 일이 없어요.</p>'}</section>
  ${al.length ? `<section aria-labelledby="chk"><h2 id="chk">확인할 것 <span class="muted">${al.length}개</span></h2><ul class="alerts" id="checklist">${show.map(alertItem).join('')}</ul>${al.length > 3 ? `<p class="mored"><button class="btn sm" type="button" id="checks" aria-expanded="${S.checksOpen}" aria-controls="checklist">${S.checksOpen ? '접기' : `${al.length - 3}개 더 보기`}</button></p>` : ''}</section>` : ''}
  <div class="top sub"><h2>${many ? '업체 사이트 전체' : '사이트 기록'} <span class="muted">${md(r.from)}~${md(r.to)}</span></h2>${periodBtns(p)}</div>
  <div class="kpis">
    ${kpi('방문자', fmt(st.uv) + '명', delta(st.uv, ps.uv))}${kpi('문의', fmt(st.leads) + '건', delta(st.leads, ps.leads))}${kpi('전화 누름', fmt(st.call) + '번', delta(st.call, ps.call))}${kpi('카톡 누름', fmt(st.kakao) + '번', delta(st.kakao, ps.kakao))}
    ${ad ? kpi('광고비', wonS(st.cost), delta(st.cost, ps.cost, true)) + kpi('문의 1건당 광고비', st.adLeads ? wonS(st.cost / st.adLeads) : '-', st.adLeads && ps.adLeads ? delta(st.cost / st.adLeads, ps.cost / ps.adLeads, true) : '') : ''}
  </div>
  <div class="grid2">
    <section class="panel"><h2>최근 문의</h2>${recent.length ? `<ul class="rlist">${recent.map(l => `<li><a href="${esc(leadHref(l))}"><span class="g"><b>${esc(l.name)}</b> <span class="muted">${esc([many || ours(l) ? siteName(l.site) : l.region, SRC[l.src]].filter(Boolean).join(' · '))}</span></span>${pill(l)}<span class="muted nw">${when(l.ts)}</span></a></li>`).join('')}</ul><p class="mored"><a href="#leads?status=all">문의함 열기</a></p>` : '<p class="muted">아직 문의가 없어요.</p>'}</section>
    ${pv.length ? `<section class="panel"><h2>최근 열어 본 시안</h2><ul class="rlist">${pv.map(x => `<li><a href="${PV}${esc(x.id)}/" target="_blank" rel="noopener"><span class="g"><b data-pv="${esc(x.id)}">${esc((S.pvName || {})[x.id] || x.id)}</b> <span class="muted">${fmt(x.n)}번</span></span><span class="muted nw">${when(x.last)}</span></a></li>`).join('')}</ul><p class="mored"><a href="#previews">시안 열람 열기</a></p></section>`
    : `<section class="panel"><h2>하루 방문자</h2>${chart('line', r.days, perDay(st, r, 'uv'), '방문자', '명')}</section>`}
  </div>
  ${many ? homeSites(r, ad) : ''}`;
}
// 업체별: 이 기간에 기록이 있는 곳만 표로, 나머지는 이름만
function homeSites(r, ad) {
  const all = [...(isOwner() && API.isLive() ? [{ id: '_agency', name: '브랜드리움 회사 사이트' }] : []), ...sites()].map(s => ({ s, x: stats([s.id], r), late: S.data.leads.filter(l => l.site === s.id && isLate(l)).length }));
  const has = o => o.x.uv || o.x.leads || o.late, on = all.filter(has).sort((a, b) => b.x.leads - a.x.leads || b.x.uv - a.x.uv), off = all.filter(o => !has(o)).map(o => o.s).sort(byName), nr = narrow();
  const href = s => (s.id === '_agency' ? '#traffic?site=_agency' : isOwner() ? `#sites?id=${encodeURIComponent(s.id)}` : `#traffic?site=${encodeURIComponent(s.id)}`);
  return `<section class="panel" style="margin-top:16px"><h2>업체별 기록</h2>${on.length ? `<div class="tw"><table><thead><tr><th>업체</th><th class="n">방문자</th><th class="n">문의</th><th class="n">전화</th><th class="n">카톡</th>${ad && !nr ? '<th class="n">광고비</th>' : ''}</tr></thead><tbody>
  ${on.map(({ s, x, late }) => `<tr class="click" data-href="${esc(href(s))}"><td><a class="tl" href="${esc(href(s))}">${esc(s.name)}</a>${late ? `<span class="tag">연락 안 함 ${late}</span>` : ''}</td><td class="n">${nr ? '' : spark(perDay(x, r, 'uv'))}${fmt(x.uv)}</td><td class="n">${fmt(x.leads)}</td><td class="n">${fmt(x.call)}</td><td class="n">${fmt(x.kakao)}</td>${ad && !nr ? `<td class="n">${x.cost ? won(x.cost) : '-'}</td>` : ''}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">이 기간에는 기록이 없어요.</p>'}
  ${off.length ? `<p class="hint" style="margin-top:12px">기록이 없는 곳: ${off.map(s => `<a href="${esc(href(s))}">${esc(s.name)}</a>`).join(', ')}</p>` : ''}</section>`;
}
function bindHome() {
  const b = $('#checks');
  if (b) b.addEventListener('click', () => { S.checksOpen = !S.checksOpen; render(); $('#checks').focus(); });
  namePreviews();
}

/* ---------- 문의함 (업체 문의, 브랜드리움 상담, 강의 신청이 함께 쓴다) ---------- */
// 문의함 위 탭: [값, 이름]. 예전 링크의 status=new·late·all·단계 이름도 그대로 열린다
const LEAD_TABS = [['active', '남은 문의'], ['new', '새 문의'], ['late', '연락 안 함'], ['won', '계약·완료'], ['all', '전체']];
const leadIn = st => l => (st === 'all' ? true : st === 'active' ? ['new', 'sent', 'contacted', 'meeting'].includes(l.status) : st === 'late' ? isLate(l) : st === 'won' ? ['contract', 'open'].includes(l.status) : l.status === st);
const NEXT = { new: 'sent', sent: 'contacted', contacted: 'meeting', meeting: 'contract', contract: 'open' };
const MORE = 50; // 한 번에 그리는 문의 수(401건을 한꺼번에 그리면 PC 17,306px·휴대폰 35,520px였다)
function vLeads(agency) {
  const q = qs(), ag = agency, cls = agency === '_class';
  const fSite = ag ? agency : q.get('site') || 'all', fSt = q.get('status') || 'active', fQ = (q.get('q') || '').trim(), fP = q.get('p') || 'all';
  const from = fP === 'all' ? '' : range(fP).from;
  const base = S.data.leads.filter(l => (ag ? l.site === ag : !ours(l) && (fSite === 'all' || l.site === fSite)))
    .filter(l => !from || kday(l.ts) >= from)
    .filter(l => !fQ || String(l.name).includes(fQ) || String(l.phone).endsWith(fQ.replace(/\D/g, '') || '@'));
  const list = base.filter(leadIn(fSt)), fk = [ag, fSite, fSt, fQ, fP].join('|');
  if (!S.more || S.more.k !== fk) S.more = { k: fk, n: MORE }; // 조건을 바꾸면 처음 50건부터
  const shown = list.slice(0, S.more.n), rest = list.length - shown.length;
  const sel = S.data.leads.find(l => l.id === q.get('id'));
  const X = ag ? (l, k) => esc((l.extra || {})[k] || '-') : null;
  // '1~5곳'처럼 숫자일 때만 앞에 '가맹점'(직영점만·가맹 사업 안 함은 그대로 읽힘)
  const stores = l => { const v = (l.extra || {})['가맹점 수'] || ''; return esc(/곳/.test(v) ? '가맹점 ' + v : v || '-'); };
  const tabs = LEAD_TABS.filter(([k]) => !(ag && k === 'late')).map(([k, t]) => `<a href="${esc(hrefQ({ status: k, id: '' }))}" ${k === fSt ? 'aria-current="true"' : ''}>${k === 'won' && ag ? (cls ? '등록·수료' : '계약·운영 시작') : cls && k === 'new' ? '새 신청' : cls && k === 'active' ? '남은 신청' : t} <b>${base.filter(leadIn(k)).length}</b></a>`).join('');
  const none = '조건에 맞는 문의가 없어요. 위에서 단계나 기간을 바꿔 보세요.';
  const late = l => (isLate(l) ? '<span class="tag">연락 안 함</span>' : '');
  // 휴대폰: 표 대신 한 건씩 카드(표는 좁은 화면에서 글자가 한 자씩 끊겼다)
  const rows = narrow()
    ? `<ul class="lcards">${shown.map(l => `<li class="lc click ${sel && sel.id === l.id ? 'sel' : ''}" data-id="${esc(l.id)}" tabindex="0"><div class="l1"><b>${esc(l.name)}</b>${l.dup ? '<span class="tag">중복</span>' : ''}<span class="muted">${ag ? X(l, cls ? '매장' : '브랜드') : only() ? '' : esc(siteName(l.site))}</span><time class="muted" datetime="${new Date(l.ts).toISOString()}">${when(l.ts)}</time></div>
        <div class="l2">${pill(l)}${late(l)}<span class="muted">${cls ? X(l, '희망 회차') : ag ? `${stores(l)} · ${X(l, '원하는 서비스')}` : `${SRC[l.src] || ''}${l.region ? ' · ' + esc(l.region) : ''}`}</span>${telBtn(l)}</div></li>`).join('') || `<li class="muted lc">${none}</li>`}</ul>`
    : `<div class="tw"><table><thead><tr><th>접수</th>${cls ? '<th>이름</th><th>연락처</th><th>매장</th><th>희망 회차</th>' : ag ? '<th>브랜드</th><th>담당자</th><th>가맹점 수</th><th>정보공개서</th><th>원하는 서비스</th>' : (only() ? '' : '<th>업체</th>') + '<th>이름</th><th>연락처</th><th>지역</th><th>온 곳</th>'}<th>단계</th></tr></thead><tbody>
    ${shown.map(l => `<tr class="click ${sel && sel.id === l.id ? 'sel' : ''}" data-id="${esc(l.id)}" tabindex="0"><td class="muted nw" title="${esc(fullTime(l.ts))}">${when(l.ts)}</td>
      ${cls ? `<td class="nw"><b>${esc(l.name)}</b>${l.dup ? '<span class="tag">중복</span>' : ''}</td><td class="nw">${esc(telFmt(l.phone) || '-')}</td><td>${X(l, '매장')}</td><td>${X(l, '희망 회차')}</td>` : ag ? `<td class="nw"><b>${X(l, '브랜드')}</b></td><td class="nw">${esc(l.name)}</td><td class="nw">${X(l, '가맹점 수')}</td><td class="nw">${X(l, '정보공개서')}</td><td>${X(l, '원하는 서비스')}</td>`
        : `${only() ? '' : `<td>${esc(siteName(l.site))}</td>`}<td><b>${esc(l.name)}</b>${l.dup ? '<span class="tag">중복</span>' : ''}</td><td>${esc(telFmt(l.phone) || '-')}</td><td>${esc(l.region || '-')}</td><td>${SRC[l.src] || ''}${l.kw ? `<br><span class="muted">${esc(l.kw)}</span>` : ''}</td>`}
      <td>${pill(l)}${late(l)}</td></tr>`).join('') || `<tr><td colspan="7" class="muted">${none}</td></tr>`}
  </tbody></table></div>`;
  return `<div class="top"><div><h1>${cls ? '강의 신청자' : ag ? '브랜드리움 상담' : isOwner() ? '업체 문의' : '문의함'}</h1><p class="hint">${cls ? '입금을 확인하면 등록 확정으로 바꾸고 수강 코드를 보내 주세요.' : ag ? '회사 사이트로 들어온 상담 신청이에요.' : isOwner() ? '업체 사이트로 들어온 문의예요.' : '사이트로 들어온 문의예요.'}</p></div></div>
  <nav class="seg no-print" aria-label="처리 단계">${tabs}</nav>
  <form class="row lf no-print" id="lf" role="search">
    ${ag ? '' : siteSelect('site', fSite)}
    <select name="p" aria-label="기간"><option value="all">전체 기간</option><option value="7">최근 7일</option><option value="30">최근 30일</option><option value="90">최근 90일</option></select>
    <input type="text" name="q" value="${esc(fQ)}" placeholder="이름 또는 번호 끝 4자리" aria-label="검색">
    <button class="btn" type="submit">찾기</button>
  </form>
  <div class="split"><section class="panel">${rows}
    ${rest > 0 ? `<div class="row" style="justify-content:center;margin-top:14px"><button class="btn" type="button" id="leadmore">${Math.min(MORE, rest)}건 더 보기 <span class="muted">(남은 ${rest}건)</span></button></div>` : ''}
    ${list.length ? `<p class="mored no-print"><button class="btn sm" type="button" id="csv">엑셀로 내보내기 (${list.length}건)</button></p>` : ''}</section>
  ${sel ? detail(sel, ag) : `<section class="panel detail ph muted" style="position:static">${cls ? '왼쪽에서 신청을' : '왼쪽에서 문의를'} 누르면 자세한 내용과 처리 단계가 여기 보여요.</section>`}</div>`;
}
const telOf = l => { const d = String(l.phone).replace(/\D/g, ''); return d.length >= 9 && l.name !== '(파기)' ? d : ''; };
const telBtn = l => (telOf(l) ? `<a class="btn sm callb" href="tel:${telOf(l)}" aria-label="${esc(l.name)}에게 전화 걸기">전화</a>` : '');
function detail(l, ag) {
  const digits = String(l.phone).replace(/\D/g, ''), names = stFor(l), nx = NEXT[l.status];
  const ex = Object.entries(l.extra || {}), memo = S.memoDraft[l.id] ?? l.memo;
  return `<section class="panel detail" aria-label="문의 상세"><div class="row" style="justify-content:space-between"><h2>${esc(l.name)} <span class="muted" style="font-weight:500">${esc(siteName(l.site))}</span></h2><button class="btn sm close" type="button" data-close>닫기</button></div>
    <div class="dact">${nx ? `<button class="btn pri" type="button" data-st="${nx}">${esc(ro(names[nx]))} 넘기기</button>` : ''}${!telOf(l) ? '' : narrow() ? `<a class="btn" href="tel:${digits}">전화 걸기</a><a class="btn" href="sms:${digits}">문자 쓰기</a>` : `<button class="btn" type="button" data-copy="${esc(telFmt(l.phone))}">번호 복사</button>`}</div>
    <p class="row" style="margin:0 0 12px;gap:6px"><span class="muted">지금 단계</span>${pill(l)}${isLate(l) ? '<span class="tag">하루 넘게 연락 기록 없음</span>' : ''}</p>
    <dl><dt>접수</dt><dd>${esc(fullTime(l.ts))}</dd>
    <dt>연락처</dt><dd>${digits.length >= 9 ? `<a href="tel:${digits}">${esc(telFmt(l.phone))}</a>` : esc(telFmt(l.phone) || '-')}</dd>
    ${ag ? '' : `<dt>이름</dt><dd>${esc(l.name)}</dd><dt>지역</dt><dd>${esc(l.region || '-')}</dd>`}
    ${ex.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}
    <dt>온 곳</dt><dd>${SRC[l.src] || '-'}${l.kw ? ` · 키워드 '${esc(l.kw)}'` : ''} · ${l.dev === 'm' ? '휴대폰' : '컴퓨터'}</dd>
    <dt>동의</dt><dd>${esc(l.consent || '-')}</dd>
    ${l.dup ? '<dt>중복</dt><dd><span class="tag">최근 30일 안 같은 번호 문의 있음</span></dd>' : ''}</dl>
    <details class="more other" ${nx ? '' : 'open'}><summary class="btn sm">다른 단계로 바꾸기</summary>
    <div class="steps" role="group" aria-label="처리 단계 바꾸기">${FLOW.map(s => `<button class="btn sm" type="button" data-st="${s}" aria-pressed="${l.status === s}">${names[s]}</button>`).join('')}</div></details>
    ${ag ? '' : `<label class="row" style="margin-bottom:12px"><input type="checkbox" data-contacted ${l.contactedAt ? 'checked' : ''}> 연락함 ${l.contactedAt ? `<span class="muted">(${esc(fullTime(l.contactedAt))}, 접수 후 ${((l.contactedAt - l.ts) / 36e5).toFixed(1)}시간)</span>` : ''}</label>`}
    <label class="f">메모 <span class="muted" style="font-weight:500">쓰다 멈추면 저장돼요</span><textarea data-memo maxlength="1000" placeholder="통화 내용, 약속한 날짜 등">${esc(memo)}</textarea></label>
    <p class="muted" id="saved" role="status" style="margin:6px 0 0;min-height:1.5em;font-size:13px"></p>
  </section>`;
}
function bindLeads(agency) {
  const f = $('#lf');
  if (f) {
    const q = qs();
    if (q.get('p')) f.elements.p.value = q.get('p');
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f); setQ({ site: d.get('site'), p: d.get('p'), q: d.get('q'), id: '' }); });
    $$('select', f).forEach(s => s.addEventListener('change', () => f.requestSubmit()));
  }
  $$('.click[data-id]').forEach(tr => { const open = e => { if (e.target.closest('a')) return; setQ({ id: tr.dataset.id }); }; tr.addEventListener('click', open); tr.addEventListener('keydown', e => { if (e.key === 'Enter') open(e); }); });
  const mb = $('#leadmore');
  if (mb) mb.addEventListener('click', () => { const n = S.more.n; S.more.n += MORE; render(); ($('#leadmore') || $$('.click[data-id]')[n] || $('#main')).focus(); });
  const id = qs().get('id'), l = S.data.leads.find(x => x.id === id);
  $('#csv') && $('#csv').addEventListener('click', () => exportCsv(agency));
  if (!l) return;
  const say = (msg, bad) => { const s = $('#saved'); if (s && qs().get('id') === l.id) { s.textContent = msg; s.className = bad ? 'err' : 'muted'; } }; // 결과는 판 안에도 남긴다(알림은 4초 뒤 사라진다)
  const save = async (patch, msg) => {
    try {
      await API.setLead(l.id, patch); pullNo++; // 저장 전에 출발한 받기(옛 값)는 버린다
      Object.assign(l, patch.status ? { status: patch.status, statusAt: Date.now() } : {}, patch.contacted !== undefined ? { contactedAt: patch.contacted ? Date.now() : '' } : {});
      render(); say(msg);
    } catch (e) {
      const m = errMsg(e), box = $('[data-contacted]'); toast('저장하지 못했어요', m);
      if (box && qs().get('id') === l.id) box.checked = !!l.contactedAt;
      say('저장하지 못했어요. ' + m, true);
    }
  };
  $$('[data-st]').forEach(b => b.addEventListener('click', () => save({ status: b.dataset.st }, `${stFor(l)[b.dataset.st]} 단계로 바꿨어요.`)));
  const c = $('[data-contacted]'); if (c) c.addEventListener('change', () => save({ contacted: c.checked }, '저장했어요.'));
  // 메모: 쓰다 1.5초 멈추거나 칸을 벗어나면 저장. 저장 전 글은 S.memoDraft 에 두어 화면을 다시 그려도 남는다
  const memo = $('[data-memo]');
  let tm, last = l.memo;
  const saveMemo = async () => {
    clearTimeout(tm);
    const v = S.memoDraft[l.id]; if (v === undefined || v === last) return;
    last = v; delete S.memoFail[l.id]; say('메모 저장 중…');
    try {
      await API.setLead(l.id, { memo: v }); pullNo++; l.memo = v;
      if (S.memoDraft[l.id] === v) delete S.memoDraft[l.id];
      delete S.memoFail[l.id];
      say('메모를 저장했어요.');
    } catch (e) {
      const m = errMsg(e); last = null; if (!(l.id in S.memoDraft)) return; // 이어 쓴 글이 이미 저장됐다
      S.memoFail[l.id] = '메모를 저장하지 못했어요. ' + m; toast('메모를 저장하지 못했어요', m); memoFailed();
    }
  };
  const memoFailed = () => { // 다시 저장될 때까지 남는다(30초마다 다시 그려도)
    say(S.memoFail[l.id], true);
    const s = $('#saved'), b = document.createElement('button'); if (!s || qs().get('id') !== l.id) return;
    Object.assign(b, { type: 'button', className: 'btn sm', textContent: '다시 저장', onclick: saveMemo }); b.dataset.resave = ''; s.append(' ', b);
  };
  if (S.memoFail[l.id]) memoFailed();
  memo.addEventListener('input', () => { S.memoDraft[l.id] = memo.value; say(''); clearTimeout(tm); tm = setTimeout(saveMemo, 1500); });
  memo.addEventListener('blur', saveMemo);
  const cl = $('[data-close]'); if (cl) cl.addEventListener('click', () => setQ({ id: '' }));
}
function exportCsv(agency) {
  if (!confirm(`이름과 연락처가 들어간 파일이에요. ${agency === '_class' ? '강의 안내에만 쓰고' : '해당 업체 담당자에게만 보내고'}, 다 쓰면 지워 주세요. 내보낼까요?`)) return;
  const ag = agency, q = qs(), fSite = q.get('site') || 'all';
  const list = S.data.leads.filter(l => (ag ? l.site === ag : !ours(l) && (fSite === 'all' || l.site === fSite)));
  const keys = [...new Set(list.flatMap(l => Object.keys(l.extra || {})))];
  const head = ['번호', '접수', '업체', '이름', '연락처', '지역', ...keys, '온 곳', '키워드', '단계', '연락한 때', '메모'];
  const rows = list.map(l => [l.id, new Date(l.ts).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }), siteName(l.site), l.name, telFmt(l.phone), l.region, ...keys.map(k => (l.extra || {})[k] || ''), SRC[l.src] || '', l.kw, stFor(l)[l.status], l.contactedAt ? new Date(l.contactedAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '', l.memo]);
  // 엑셀이 수식으로 읽지 않게 = + - @ 로 시작하는 칸은 앞에 ' 를 붙인다
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const blob = new Blob(['﻿' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${ag === '_class' ? '강의신청' : ag ? '브랜드리움상담' : '문의'}_${fSite}_${today()}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- 유입 ---------- */
function vTraffic() {
  const q = qs(), site = q.get('site') || 'all', p = q.get('p') || '30', r = range(p), ids = site === 'all' ? allIds() : [site];
  const st = stats(ids, r), ps = stats(ids, prevOf(r));
  const src = {}; st.daily.forEach(x => Object.entries(x.src || {}).forEach(([k, v]) => { src[k] = (src[k] || 0) + v; }));
  const srcItems = Object.keys(SRC).filter(k => src[k]).sort((a, b) => src[b] - src[a]).map(k => { const nl = st.list.filter(l => l.src === k).length; return { label: SRC[k], v: src[k], note: `문의 ${nl}건, ${pct(nl, src[k])}` }; });
  const uv = perDay(st, r, 'uv'), ld = leadsPerDay(st, r);
  return `<div class="top"><div><h1>방문자</h1><p class="hint">${only() ? esc(sites()[0].name) : site === 'all' ? '업체 사이트 전체' : esc(siteName(site))} · ${md(r.from)}~${md(r.to)}</p></div>
    <div class="row">${siteSelect('site', site).replace('</select>', isOwner() ? `<option value="_agency" ${site === '_agency' ? 'selected' : ''}>브랜드리움 회사 사이트</option><option value="_class" ${site === '_class' ? 'selected' : ''}>강의 쪽</option></select>` : '</select>')}${periodBtns(p, ['7', '30', '90'])}</div></div>
  <div class="kpis">
    ${kpi('방문자', fmt(st.uv) + '명', delta(st.uv, ps.uv))}${kpi('페이지 조회', fmt(st.view))}${kpi('문의', fmt(st.leads) + '건', delta(st.leads, ps.leads))}
    ${kpi('문의 남긴 비율', pct(st.leads, st.uv))}${kpi('전화 누름', fmt(st.call) + '번', delta(st.call, ps.call))}${kpi('카톡 누름', fmt(st.kakao) + '번', delta(st.kakao, ps.kakao))}${kpi('휴대폰 비율', pct(st.mobile, st.view))}
  </div>
  ${terms(['방문자', '페이지 조회', '문의 남긴 비율', '휴대폰 비율'])}
  <section class="panel"><h2>하루 방문자</h2>${chart('line', r.days, uv, '방문자', '명')}</section>
  <section class="panel"><h2>하루 문의</h2>${chart('bar', r.days, ld, '문의', '건')}${dayTable(r, [['방문자', uv], ['문의', ld]])}</section>
  <div class="grid2">
    <section class="panel"><h2>어디서 왔나</h2><p class="hint" style="margin:-6px 0 14px">페이지 조회 기준, 옆은 그 경로로 온 문의</p>${srcItems.length ? hbars(srcItems) : '<p class="muted">아직 기록이 없어요.</p>'}</section>
    ${st.start || st.leads ? `<section class="panel funnel"><h2>방문에서 문의까지</h2><p class="hint" style="margin:-6px 0 14px">어느 단계에서 많이 빠지는지 봅니다</p>${hbars([{ label: '방문자', v: st.uv }, { label: '신청서 쓰기 시작', v: st.start, note: pct(st.start, st.uv) }, { label: '문의', v: st.leads, note: pct(st.leads, st.uv) }, { label: '상담 이상', v: st.talk, note: '문의 중 ' + pct(st.talk, st.leads) }, { label: '계약', v: st.contract }], Math.max(st.uv, st.leads, st.start))}</section>` : ''}
  </div>`;
}

/* ---------- 검색·광고 (광고 성과·검색 순위) ---------- */
function vExposure() {
  const q = qs(), site = q.get('site') || S.site || 'all', p = q.get('p') || '30', r = range(p), ids = site === 'all' ? allIds() : [site];
  const st = stats(ids, r), ps = stats(ids, prevOf(r)), any = st.ads.length || ps.ads.length;
  const kw = {};
  st.ads.forEach(a => { const o = kw[a.kw] || (kw[a.kw] = { kw: a.kw, imp: 0, clk: 0, cost: 0, rw: 0 }); o.imp += +a.imp || 0; o.clk += +a.clk || 0; o.cost += +a.cost || 0; o.rw += (+a.rank || 0) * (+a.imp || 0); });
  const rows = Object.values(kw).map(o => ({ ...o, leads: st.list.filter(l => l.src === 'ad' && l.kw === o.kw).length }));
  const key = S.sort;
  rows.sort((a, b) => (key === 'kw' ? a.kw.localeCompare(b.kw) : key === 'cpl' ? (a.leads ? a.cost / a.leads : 1e12) - (b.leads ? b.cost / b.leads : 1e12) : b[key] - a[key]));
  const rk = S.data.ranks.filter(x => ids.includes(x.site)).sort((a, b) => (a.d < b.d ? 1 : -1));
  const latest = {};
  rk.forEach(x => { const k = x.site + '|' + x.kw + '|' + x.where; (latest[k] = latest[k] || []).push(x); });
  const th = (k, label) => `<th class="n"><button class="btn sm" type="button" data-sort="${k}" aria-pressed="${key === k}">${label}</button></th>`;
  return `<div class="top"><div><h1>검색·광고</h1><p class="hint">네이버 광고 성과와 검색 순위예요.</p></div>
    <div class="row">${siteSelect('site', site)}${periodBtns(p, ['7', '30', '90'])}</div></div>
  ${any ? `<div class="kpis">
    ${kpi('광고 노출', fmt(st.imp), delta(st.imp, ps.imp))}${kpi('클릭', fmt(st.clk), delta(st.clk, ps.clk))}${kpi('클릭률', pct(st.clk, st.imp))}
    ${kpi('광고비', wonS(st.cost), delta(st.cost, ps.cost, true))}${kpi('평균 노출 순위', st.imp ? (st.rankW / st.imp).toFixed(1) + '위' : '-')}
    ${kpi('광고로 온 문의', fmt(st.adLeads) + '건')}${kpi('문의 1건당 광고비', st.adLeads ? wonS(st.cost / st.adLeads) : '-')}
  </div>
  ${terms(['광고 노출', '클릭률', '평균 노출 순위', '문의 1건당 광고비'])}
  <section class="panel"><h2>키워드별 성과</h2><div class="tw"><table><thead><tr><th><button class="btn sm" type="button" data-sort="kw" aria-pressed="${key === 'kw'}">키워드</button></th>${th('imp', '노출')}${th('clk', '클릭')}<th class="n">클릭률</th>${th('cost', '광고비')}<th class="n">평균 순위</th>${th('leads', '문의')}${th('cpl', '문의당 광고비')}</tr></thead><tbody>
    ${rows.map(o => `<tr><td><b>${esc(o.kw)}</b>${o.cost >= 50000 && !o.leads ? '<span class="tag">문의 없음</span>' : ''}</td><td class="n">${fmt(o.imp)}</td><td class="n">${fmt(o.clk)}</td><td class="n">${pct(o.clk, o.imp)}</td><td class="n">${won(o.cost)}</td><td class="n">${o.imp ? (o.rw / o.imp).toFixed(1) : '-'}</td><td class="n">${o.leads}</td><td class="n">${o.leads ? won(o.cost / o.leads) : '-'}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">이 기간에는 광고 기록이 없어요.</td></tr>'}
  </tbody></table></div><p class="hint">문의 수는 광고를 눌러 들어온 사람이 남긴 문의만 셉니다.</p></section>` : '<section class="panel muted">이 기간에는 광고 기록이 없어요.</section>'}
  <div class="grid2">
    <section class="panel"><h2>검색 순위 기록</h2><div class="tw"><table><thead><tr><th>키워드</th><th>위치</th><th class="n">최근</th><th class="n">지난번</th><th>기록일</th></tr></thead><tbody>
      ${Object.values(latest).map(a => { const [c, b] = a; const ch = b && c.rank && b.rank ? b.rank - c.rank : 0; return `<tr><td>${esc(c.kw)}${site === 'all' ? ` <span class="muted">${esc(siteName(c.site))}</span>` : ''}</td><td>${WHERE[c.where] || ''}</td><td class="n"><b>${c.rank || '-'}위</b> ${ch ? `<small class="${ch > 0 ? 'up' : 'down'}">${ch > 0 ? '▲' + ch : '▼' + -ch}</small>` : ''}</td><td class="n">${b ? (b.rank || '-') + '위' : '-'}</td><td class="muted">${md(c.d)}</td></tr>`; }).join('') || '<tr><td colspan="5" class="muted">아직 기록이 없어요.</td></tr>'}
    </tbody></table></div>
    ${isOwner() ? `<details class="more no-print" style="margin:14px 0 0" ${S.openD.rank ? 'open' : ''} data-keep="rank"><summary class="btn sm">순위 적기</summary><form id="rankf" class="form" style="margin-top:12px"><label class="f">날짜<input type="date" name="d" value="${today()}" required></label><label class="f">업체${siteSelect('s', site, false)}</label><label class="f">키워드<input type="text" name="kw" maxlength="60" required></label><label class="f">위치<select name="where">${Object.entries(WHERE).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><label class="f">순위<input type="number" name="rank" min="1" max="1000" required></label><div class="row" style="align-items:flex-end"><button class="btn pri">순위 기록</button></div></form><p class="err" id="rankerr" role="alert"></p></details>` : ''}</section>
    ${isOwner() ? `<section class="panel no-print"><h2>광고 보고서 가져오기</h2><details class="more" style="margin:0" ${S.openD.ads || S.adsPreview ? 'open' : ''} data-keep="ads"><summary class="btn sm">보고서 붙여 넣기</summary><p class="hint" style="margin:10px 0">네이버 광고 보고서를 엑셀로 열어 표를 통째로 복사해 붙여 넣으세요. 첫 줄에 '키워드, 노출수, 클릭수, 총비용' 같은 제목이 있어야 해요.</p>
      <form id="adsf"><div class="form"><label class="f">업체${siteSelect('s', site, false)}</label><label class="f">날짜 칸이 없을 때 쓸 날짜<input type="date" name="d" value="${addDays(today(), -1)}"></label></div>
      <label class="f" style="margin-top:10px">보고서 내용<textarea name="txt" placeholder="일별	키워드	노출수	클릭수	총비용(VAT포함,원)	평균노출순위"></textarea></label>
      <div class="row" style="margin-top:8px"><button class="btn" type="submit">미리 보기</button>${S.adsPreview ? `<button class="btn pri" type="button" id="adsgo">${S.adsPreview.length}줄 가져오기</button>` : ''}</div></form>
      <p class="err" id="adserr" role="alert"></p>
      ${S.adsPreview ? `<div class="tw"><table><thead><tr><th>날짜</th><th>키워드</th><th class="n">노출</th><th class="n">클릭</th><th class="n">비용</th><th class="n">순위</th></tr></thead><tbody>${S.adsPreview.slice(0, 6).map(a => `<tr><td>${esc(a.d)}</td><td>${esc(a.kw)}</td><td class="n">${fmt(a.imp)}</td><td class="n">${fmt(a.clk)}</td><td class="n">${won(a.cost)}</td><td class="n">${a.rank === '' ? '-' : esc(a.rank)}</td></tr>`).join('')}</tbody></table></div>${S.adsPreview.length > 6 ? `<p class="hint">그 밖에 ${S.adsPreview.length - 6}줄</p>` : ''}` : ''}
    </details></section>` : ''}
  </div>`;
}
// 붙여 넣은 표 읽기: 탭 또는 쉼표, 큰따옴표 칸 지원
function parseTable(txt) {
  const lines = txt.replace(/\r/g, '').split('\n').filter(x => x.trim());
  const sep = lines.some(x => x.includes('\t')) ? '\t' : ',';
  return lines.map(line => { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const c = line[i]; if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === sep) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map(s => s.trim()); });
}
function parseAds(txt, site, fallbackDay) {
  const t = parseTable(txt);
  const hi = t.findIndex(r => r.some(c => /키워드/.test(c)));
  if (hi < 0) throw new Error("첫 줄에서 '키워드' 칸을 찾지 못했어요.");
  const h = t[hi], col = re => h.findIndex(c => re.test(c.replace(/\s/g, '')));
  const c = { d: col(/^(일별|날짜|일자|기간|date)/i), kw: col(/키워드/), imp: col(/노출수|^노출$/), clk: col(/클릭수|^클릭$/), cost: col(/총비용|비용/), rank: col(/평균노출순위|순위/) };
  if (c.imp < 0 || c.clk < 0 || c.cost < 0) throw new Error("'노출수, 클릭수, 총비용' 칸이 모두 있어야 해요.");
  const n = v => Number(String(v || '').replace(/[^\d.]/g, '')) || 0;
  const day = v => { const m = String(v || '').match(/(\d{4})[.\-/년 ]+(\d{1,2})[.\-/월 ]+(\d{1,2})/); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
  return t.slice(hi + 1).filter(r => r[c.kw] && !/합계|총계|전체/.test(r[c.kw]))
    .map(r => ({ d: c.d >= 0 ? day(r[c.d]) || fallbackDay : fallbackDay, s: site, kw: r[c.kw].slice(0, 60), imp: n(r[c.imp]), clk: n(r[c.clk]), cost: n(r[c.cost]), rank: c.rank >= 0 && r[c.rank] !== '' && r[c.rank] !== '-' ? n(r[c.rank]) : '' }))
    .filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r.d));
}
console.assert(parseAds('일별\t키워드\t노출수\t클릭수\t총비용(VAT포함,원)\t평균노출순위\n2026.12.01.\t솥밥 창업\t1,200\t30\t"45,000"\t2.3\n합계\t\t1200\t30\t45000\t', 'x', '2026-12-02').length === 1, 'parseAds');
console.assert(parseAds('키워드,노출수,클릭수,총비용\n"a,b",10,1,"1,000"', 'x', '2026-12-02')[0].cost === 1000, 'parseAds csv');
function bindExposure() {
  $$('[data-sort]').forEach(b => b.addEventListener('click', () => { S.sort = b.dataset.sort; render(); }));
  if (!isOwner()) return; // 아래 입력 칸은 대표 화면에만 있다
  const af = $('#adsf');
  af.addEventListener('submit', e => {
    e.preventDefault(); const d = new FormData(af);
    if (!d.get('s')) { $('#adserr').textContent = '업체를 골라 주세요.'; return; }
    try { S.adsPreview = parseAds(d.get('txt'), d.get('s'), d.get('d')); if (!S.adsPreview.length) throw new Error('가져올 줄이 없어요. 날짜를 확인하세요.'); S.adsText = d.get('txt'); render(); }
    catch (err) { S.adsPreview = null; $('#adserr').textContent = err.message; }
  });
  if (S.adsText) af.elements.txt.value = S.adsText;
  const go2 = $('#adsgo');
  if (go2) go2.addEventListener('click', async () => {
    try { const r = await API.importAds(S.adsPreview); toast('광고 성과를 가져왔어요', `${r.added}줄 반영${r.skipped ? `, ${r.skipped}줄 건너뜀` : ''}`); S.adsPreview = null; S.adsText = ''; await refresh(); }
    catch (err) { $('#adserr').textContent = errMsg(err); }
  });
  const rf = $('#rankf');
  rf.addEventListener('submit', async e => {
    e.preventDefault(); const d = new FormData(rf), rank = +d.get('rank');
    if (!d.get('s')) { $('#rankerr').textContent = '업체를 골라 주세요.'; return; }
    if (!d.get('kw').trim() || !(rank >= 1)) { $('#rankerr').textContent = '키워드와 순위를 적어 주세요.'; return; }
    const r = { d: d.get('d'), s: d.get('s'), kw: d.get('kw').trim(), where: d.get('where'), rank };
    try { await API.addRank(r); S.data.ranks.push({ d: r.d, site: r.s, kw: r.kw, where: r.where, rank }); toast('순위를 기록했어요', `${r.kw} ${rank}위`); render(); refresh(); }
    catch (err) { $('#rankerr').textContent = errMsg(err); }
  });
}

/* ---------- 업체 ---------- */
// monthlyFee는 이름만 옛것(시트 열 위치·서버와 맞춤), 뜻은 페이지 제작비
const opened = id => (S.data ? S.data.leads : []).filter(l => l.site === id && l.status === 'open').length;
// 표는 상태(정식 운영·시안·멈춤)로 묶고, 위 단추로 종류(가맹모집·업체 홈페이지)를 거른다
const SITE_GROUPS = [['active', 'launched'], ['pilot', 'started'], ['paused', 'started']]; // [상태, 이 날짜가 최근인 순서]
const shortUrl = u => String(u || '').replace(/^https?:\/\//, '').replace(/\/(index\.html)?$/, '');
function vSites() {
  const q = qs(), id = q.get('id'), s = sites().find(x => x.id === id);
  if (id === 'new') return `<p class="back"><a href="#sites">← 업체 목록</a></p><div class="top"><div><h1>업체 추가</h1></div></div>${siteForm({ id: '', status: 'pilot', kind: 'site', started: today(), checks: {} }, true)}`;
  if (s) return vSite(s);
  const fk = SITE_KIND[q.get('kind')] ? q.get('kind') : 'all', list = sites().filter(x => fk === 'all' || (x.kind || 'franchise') === fk), r = range('30'), nr = narrow();
  const tab = (k, t, n) => `<a href="#sites${k === 'all' ? '' : '?kind=' + k}" ${fk === k ? 'aria-current="true"' : ''}>${t} <b>${n}</b></a>`;
  const row = x => {
    const fr = x.kind !== 'site', done = CHECKS.filter(([k]) => (x.checks || {})[k]).length, n = opened(x.id), st = stats([x.id], r), href = `#sites?id=${encodeURIComponent(x.id)}`;
    const age = x.status === 'pilot' && x.started ? `${Math.round((Date.parse(today()) - Date.parse(x.started)) / D) + 1}일째` : '-', day = x.launched && x.status !== 'pilot' ? md(x.launched) : age;
    const tags = fr ? (done < CHECKS.length ? `<span class="tag">점검표 ${done}/${CHECKS.length}</span>` : '') + (n ? `<span class="pill open">새 가맹점 ${n}</span>` : '') : '';
    const openBtn = x.url ? `<a class="btn sm" href="${esc(x.url)}" target="_blank" rel="noopener" aria-label="${esc(x.name)} 사이트 새 창으로 열기">사이트 열기</a>` : '<span class="muted">주소 없음</span>';
    const key = esc([x.name, x.industry, x.id, x.hqName].join(' ').toLowerCase());
    return nr ? `<li data-key="${key}" data-href="${esc(href)}" class="click"><span class="g"><a class="tl" href="${esc(href)}">${esc(x.name)}</a>${tags}<br><span class="muted">${esc([x.industry, day === '-' ? '' : x.status === 'pilot' ? day : day + ' 공개', `방문자 ${fmt(st.uv)}`, st.leads ? `문의 ${st.leads}` : ''].filter(Boolean).join(' · '))}</span></span>${x.url ? openBtn.replace('사이트 열기</a>', '열기</a>') : ''}</li>`
      : `<tr class="click" data-key="${key}" data-href="${esc(href)}"><td><a class="tl" href="${esc(href)}">${esc(x.name)}</a>${tags}</td><td class="muted">${esc(x.industry || '-')}</td><td class="nw">${day}</td><td class="n">${fmt(st.uv)}</td><td class="n">${fmt(st.leads)}</td><td>${esc(x.hqName || '-')}</td><td class="nw">${openBtn}</td></tr>`;
  };
  const groups = SITE_GROUPS.map(([st, by]) => {
    const g = list.filter(x => x.status === st).sort((a, b) => String(b[by] || '').localeCompare(String(a[by] || '')) || byName(a, b));
    return g.length ? `<section class="panel" data-group><h2>${SITE_ST[st]} <span class="muted">${g.length}곳</span></h2>${nr ? `<ul class="rlist sl">${g.map(row).join('')}</ul>` : `<div class="tw"><table class="fix"><colgroup><col><col style="width:16%"><col style="width:10%"><col style="width:11%"><col style="width:9%"><col style="width:13%"><col style="width:130px"></colgroup><thead><tr><th>업체</th><th>업종</th><th>${st === 'pilot' ? '진행' : '공개일'}</th><th class="n">30일 방문자</th><th class="n">문의</th><th>담당자</th><th>사이트</th></tr></thead><tbody>${g.map(row).join('')}</tbody></table></div>`}</section>` : '';
  }).join('');
  return `<div class="top"><div><h1>업체</h1></div><a class="btn pri" href="#sites?id=new">업체 추가</a></div>
  <div class="row lf"><input type="search" id="siteq" value="${esc(S.siteQ || '')}" placeholder="업체 이름, 업종, 담당자" aria-label="업체 찾기"><nav class="seg" aria-label="종류로 거르기">${tab('all', '전체', sites().length)}${Object.entries(SITE_KIND).map(([k, t]) => tab(k, t, sites().filter(x => (x.kind || 'franchise') === k).length)).join('')}</nav></div>
  ${groups || '<section class="panel muted">이 종류의 업체가 아직 없어요.</section>'}<p class="muted" id="sitenone" hidden>찾는 업체가 없어요. 이름을 짧게 적어 보세요.</p>`;
}
// 업체 한 곳: 이 업체로 할 수 있는 일을 한 화면에
function vSite(s) {
  const id = encodeURIComponent(s.id), x = stats([s.id], range('30')), px = stats([s.id], prevOf(range('30'))), nl = S.data.leads.filter(l => l.site === s.id).length, al = alerts().filter(a => a[4] === s.id);
  const acc = (S.data.users || []).filter(u => u.role !== 'owner' && u.sites.includes(s.id)), tel = String(s.hqPhone || '').replace(/\D/g, '');
  const menu = [[`#leads?site=${id}&status=all`, '문의', nl], ...(uses('posts', s.id) ? [[`#posts?site=${id}`, '소식', postsOf(s.id).length]] : []), ...(uses('stores', s.id) ? [[`#stores?site=${id}`, '매장·메뉴']] : []), ...(CONTENT[s.id] ? [[`#content?site=${id}`, '사이트 내용']] : []), [`#traffic?site=${id}`, '방문자'], [`#report?site=${id}`, '월간 리포트']];
  return `<p class="back"><a href="#sites">← 업체 목록</a></p>
  <div class="top"><div><h1>${esc(s.name)}</h1><p class="hint">${esc([SITE_ST[s.status], SITE_KIND[s.kind || 'franchise'], s.industry, s.launched && s.status !== 'pilot' ? md(s.launched) + ' 공개' : ''].filter(Boolean).join(' · '))}</p></div>${s.url ? `<div class="row"><a class="btn pri" href="${esc(s.url)}" target="_blank" rel="noopener">사이트 열기</a><button class="btn" type="button" data-copy="${esc(s.url)}">주소 복사</button></div>` : ''}</div>
  <nav class="seg" aria-label="${esc(s.name)} 바로 가기">${menu.map(([h, t, n]) => `<a href="${esc(h)}">${t}${n ? ` <b>${n}</b>` : ''}</a>`).join('')}</nav>
  ${al.length ? `<ul class="alerts">${al.filter(a => !a[2].startsWith('#sites') || a[2].includes('more=1')).map(a => alertItem(a, true)).join('')}</ul>` : ''}
  <div class="kpis">${kpi('방문자', fmt(x.uv) + '명', delta(x.uv, px.uv) || '<small>최근 30일</small>')}${kpi('문의', fmt(x.leads) + '건', delta(x.leads, px.leads) || '<small>최근 30일</small>')}${kpi('전화 누름', fmt(x.call) + '번', delta(x.call, px.call) || '<small>최근 30일</small>')}${kpi('카톡 누름', fmt(x.kakao) + '번', delta(x.kakao, px.kakao) || '<small>최근 30일</small>')}</div>
  <section class="panel"><h2>담당자와 계정</h2><dl class="info"><dt>담당자</dt><dd>${esc(s.hqName || '-')}</dd><dt>연락처</dt><dd>${tel.length >= 8 ? `<a href="tel:${tel}">${esc(telFmt(s.hqPhone))}</a> <button class="btn sm" type="button" data-copy="${esc(telFmt(s.hqPhone))}">복사</button>` : esc(s.hqPhone || '-')}</dd><dt>로그인 계정</dt><dd>${acc.map(u => `<a href="#users?id=${encodeURIComponent(u.id)}">${esc(u.id)}</a>${u.status === 'active' ? '' : ` (${USER_ST[u.status]})`}`).join(', ') || '아직 없음'}</dd></dl></section>
  ${siteForm(s, false)}`;
}
function siteForm(s, isNew) {
  const v = k => esc(s[k] ?? '');
  const fr = (s.kind || 'franchise') !== 'site', ck = s.checks || {};
  /* 대표 12-23 "너무 어려운 정보입력창들이 너무 많아": 자주 쓰는 칸만 보이고 나머지는 '더 보기'에 접는다(현황판 법규 알림으로 들어오면 &more=1 로 펼침). 접힌 칸도 같이 저장돼 값이 지워지지 않는다 */
  return `<form class="panel" id="sitef" novalidate><h2>${isNew ? '새 업체' : '업체 정보 고치기'}</h2>
  <div class="form">
    ${isNew ? `<label class="f">영문 이름 (주소에 쓰는 이름, 예: gaonmilmyeon)<input type="text" name="id" value="${v('id')}" pattern="[a-z0-9_-]{2,24}" required></label>` : `<input type="hidden" name="id" value="${v('id')}">`}
    <label class="f">업체 이름<input type="text" name="name" value="${v('name')}" maxlength="40" required></label>
    <label class="f">업종<input type="text" name="industry" value="${v('industry')}" maxlength="30"></label>
    <label class="f">종류<select name="kind">${Object.entries(SITE_KIND).map(([k, t]) => `<option value="${k}" ${(s.kind || 'franchise') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="f">상태<select name="status">${Object.entries(SITE_ST).map(([k, t]) => `<option value="${k}" ${s.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="f">시작일<input type="date" name="started" value="${v('started')}"></label>
    <label class="f">정식 공개일<input type="date" name="launched" value="${v('launched')}"></label>
    <label class="f">사이트 주소<input type="url" name="url" value="${v('url')}" maxlength="200"></label>
    <label class="f">담당자<input type="text" name="hqName" value="${v('hqName')}" maxlength="30"></label>
    <label class="f">담당자 연락처<input type="text" name="hqPhone" value="${v('hqPhone')}" maxlength="20"></label>
    <label class="f">제작비 (원)<input type="number" name="monthlyFee" value="${v('monthlyFee')}" min="0" step="10000"></label>
  </div>
  <label class="f" style="margin-top:14px">메모<textarea name="memo" maxlength="1000">${v('memo')}</textarea></label>
  <details class="more" ${qs().get('more') ? 'open' : ''} style="margin:18px 0 0"><summary class="btn sm">더 보기 (자주 안 쓰는 칸)</summary>
    <div class="form" style="margin-top:12px">
      <label class="f">문의 알림 메일 (업체가 메일로 받을 때만, 쉼표로 3개까지)<input type="text" name="notify" value="${v('notify')}" maxlength="200"></label>
      <label class="f">계약 시작일<input type="date" name="contractStart" value="${v('contractStart')}"></label>
    </div>
    <fieldset data-legal ${fr ? '' : 'hidden'} style="border:0;padding:0;margin:18px 0 0"><legend><h2 style="margin:0 0 4px">가맹 법규 점검표 (가맹모집 업체만)</h2><span class="hint">날짜를 적으면 완료로 봅니다. 정보공개서는 공정위 가맹사업거래 사이트에서 직접 조회하세요.</span></legend>
      <div class="form" style="margin-top:10px">
        <label class="f">정보공개서 등록번호<input type="text" name="disclosureNo" value="${v('disclosureNo')}" maxlength="30"></label>
        <label class="f">정보공개서 확인일<input type="date" name="disclosureChecked" value="${v('disclosureChecked')}"></label>
        ${CHECKS.map(([k, t]) => `<label class="f">${esc(t)}<input type="date" name="ck_${k}" value="${esc(ck[k] || '')}"></label>`).join('')}
      </div></fieldset>
  </details>
  <div class="ptb"><p class="err" id="siteerr" role="alert"></p><button class="btn pri" type="submit" data-save>저장하기</button></div></form>`;
}
function bindSites() {
  const f = $('#sitef'), sq = $('#siteq');
  if (sq) { // 찾기: 글자를 적는 대로 목록을 거른다
    const find = () => { const k = (S.siteQ = sq.value).trim().toLowerCase(); let n = 0; $$('[data-key]').forEach(el => { el.hidden = !el.dataset.key.includes(k); n += !el.hidden; }); $$('[data-group]').forEach(g => { g.hidden = !$('[data-key]:not([hidden])', g); }); $('#sitenone').hidden = n > 0 || !k; };
    sq.addEventListener('input', find); find();
  }
  if (!f) return;
  if (qs().get('more') && S.moreShown !== location.hash) { S.moreShown = location.hash; setTimeout(() => $('details.more', f).scrollIntoView({ block: 'start' })); } // '점검표 열기'로 들어오면 점검표가 보이게
  const kind = f.elements.kind;
  kind.addEventListener('change', () => { $('[data-legal]', f).hidden = kind.value === 'site'; });
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    const err = !/^[a-z0-9_-]{2,24}$/.test(d.id) || d.id[0] === '_' ? '영문 이름은 영문 소문자·숫자·-·_ 로 2~24자예요.' : !d.name.trim() ? '업체 이름을 적어 주세요.'
      : qs().get('id') === 'new' && sites().some(x => x.id === d.id) ? '이미 있는 영문 이름이에요.' : d.notify && d.notify.split(',').some(x => x.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.trim())) ? '알림 메일 주소 형식을 확인하세요.' : '';
    if (err) { $('#siteerr').textContent = err; return; }
    const site = { id: d.id, name: d.name.trim(), industry: d.industry, url: d.url, hqName: d.hqName, hqPhone: d.hqPhone, notify: d.notify, disclosureNo: d.disclosureNo, disclosureChecked: d.disclosureChecked, contractStart: d.contractStart, monthlyFee: +d.monthlyFee || 0, status: d.status, memo: d.memo, checks: {},
      kind: d.kind, started: d.started, launched: d.launched || (d.status === 'active' ? today() : '') }; // 정식 운영으로 바꾸며 공개일을 비워 두면 오늘로
    CHECKS.forEach(([k]) => { if (d['ck_' + k]) site.checks[k] = d['ck_' + k]; });
    try {
      await saving($('[data-save]', f), () => API.saveSite(site)); toast('저장했어요', site.name);
      const i = S.data.sites.findIndex(x => x.id === site.id);
      S.data.sites[i < 0 ? S.data.sites.length : i] = Object.assign({}, S.data.sites[i], site); // 전체를 다시 받는 4~7초를 기다리지 않게 화면부터 바꾼다
      go('sites', { id: site.id }); render(); refresh();
    }
    catch (er) { $('#siteerr').textContent = errMsg(er); }
  });
}

/* ---------- 매장·대표 메뉴 ---------- */
// 사진 주소는 여기 한 곳에서만 만든다(주소 방식을 바꿀 때 이것만 고친다)
const photoUrl = id => (id.startsWith('img/') ? CONTENT[contentSite()] + id : `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w400`); // img/ = 사이트에 처음부터 있던 그림(사이트 내용의 포스터)
const STORE_ST = { open: '운영 중', soon: '오픈 예정' };
const LINKS = [['place', '네이버 플레이스 링크', 'https://naver.me/…', 'naverhelp'], ['kakao', '카카오맵 링크', 'https://place.map.kakao.com/…', 'kakaohelp']];
const PHOTO_ERR = ['사진을 다시 올려 주세요.', 'up'];
const isHttps = v => /^https:\/\//i.test(String(v || '').trim());
const https = v => v.trim().replace(/^(http:\/\/)?(?=[\w가-힣-]+\.)/i, 'https://'); // 'naver.me/…'처럼 붙여 넣은 주소
console.assert(['naver.me/a', 'http://naver.me/a', ' https://naver.me/a '].every(v => https(v) === 'https://naver.me/a') && https('') === '' && https('tel:010') === 'tel:010', 'https');
const saveName = L => (L.src ? L.unit + ' 저장' : '저장하기'); // 사이트 내용 화면에는 저장 단추가 둘이라 이름을 나눈다
const rowKey = () => Math.random().toString(36).slice(2, 10);
const blankStore = () => ({ k: rowKey(), name: '', area: '', state: 'open', when: '', tag: '', place: '', kakao: '', photo: '', show: true });
const blankMenu = () => ({ k: rowKey(), name: '', desc: '', price: '', tag: '', photo: '', show: true });
const storeSite = () => { const ids = allIds(), q = qs().get('site'); return ids.includes(q) ? q : ids.length === 1 ? ids[0] : S.site; };
// 두 목록은 줄 편집·사진 올리기·저장 부품을 같이 쓰고 이 표만 다르다. err: 서버 오류 이름 → [줄 안내, 포커스할 칸]
const LISTS = {
  stores: { unit: '매장', count: '곳', max: 60, none: '아직 매장이 없어요.', blank: blankStore, fields: storeFields,
    err: { name: ['지점명을 적어 주세요.', 'name'], place: ['네이버 플레이스 링크는 네이버 지도 주소만 넣을 수 있어요.', 'place'], kakao: ['카카오맵 링크는 카카오맵 주소만 넣을 수 있어요.', 'kakao'], photo: PHOTO_ERR },
    pick: ({ name, area, state, when, tag, place, kakao, photo, show }) => ({ name: name.trim(), area, state, when, tag, place: https(place), kakao: https(kakao), photo, show }),
    sum: x => [x.area, x.state === 'soon' ? ('오픈 예정 ' + (x.when || '')).trim() : '', x.tag].filter(Boolean).join(' · '),
    save: (s, l) => API.saveStores(s, l) },
  menus: { unit: '메뉴', count: '개', max: 30, none: '아직 대표 메뉴가 없어요.', blank: blankMenu, fields: menuFields,
    err: { name: ['메뉴 이름을 적어 주세요.', 'name'], photo: PHOTO_ERR },
    pick: ({ name, desc, price, tag, photo, show }) => ({ name: name.trim(), desc, price, tag, photo, show }),
    sum: x => [x.price, x.tag].filter(Boolean).join(' · '),
    save: (s, l) => API.saveMenus(s, l) }
};
// 고치는 중인 목록은 목록·사이트마다 S.drafts 에 둔다. 저장 전(dirty)이면 서버에서 새로 받아도 덮지 않는다
function draftOf(kind, site) {
  const L = LISTS[kind], key = kind + ':' + site, d = S.drafts[key], src = L.src ? L.src(site) : S.data[kind];
  if (d && (d.dirty || d.src === src)) return d; // 서버 목록이 그대로면 같은 초안을 쓴다(줄 열기·접기만 해도 새로 만들지 않게)
  return (S.drafts[key] = { dirty: false, src, list: (L.src ? src.map(L.load) : (src || []).filter(x => x.site === site)).map(x => ({ ...L.blank(), ...x, show: !!x.show })) });
}
// 사진은 브라우저에서 긴 변 1280px, JPEG 82%로 줄여서 보낸다
async function shrink(file, max = 1280) {
  let img;
  try { img = await createImageBitmap(file); } catch (_) { throw new Error('img'); }
  const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // 투명한 PNG가 검게 나오지 않게
  g.drawImage(img, 0, 0, c.width, c.height);
  return { data: c.toDataURL('image/jpeg', 0.82), w: c.width, h: c.height };
}
function storeFields(x) {
  return `<label class="f">지점명<input type="text" data-f="name" value="${esc(x.name)}" maxlength="30" required></label>
    <label class="f">지역<input type="text" data-f="area" value="${esc(x.area)}" maxlength="30" placeholder="예: 서울 강남구"></label>
    <label class="f">상태<select data-f="state">${Object.entries(STORE_ST).map(([k, t]) => `<option value="${k}" ${x.state === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="f">오픈 시기 (오픈 예정일 때)<input type="text" data-f="when" value="${esc(x.when)}" maxlength="20" placeholder="예: 2027년 1월" ${x.state === 'soon' ? '' : 'disabled'}></label>
    <label class="f">표시 글 (작은 꼬리표)<input type="text" data-f="tag" value="${esc(x.tag)}" maxlength="20" placeholder="예: 여름철 영업"></label>
    ${LINKS.map(([f, t, ph, help]) => `<div class="lnk"><label class="f">${t}<input type="url" data-f="${f}" value="${esc(x[f])}" maxlength="300" placeholder="${ph}" aria-describedby="${help}"></label><a data-open="${f}" href="${isHttps(x[f]) ? esc(x[f].trim()) : '#'}" target="_blank" rel="noopener" ${isHttps(x[f]) ? '' : 'hidden'}>열어 보기<span class="sr"> (${t}, 새 창)</span></a></div>`).join('')}`;
}
function menuFields(x) {
  return `<label class="f">메뉴 이름<input type="text" data-f="name" value="${esc(x.name)}" maxlength="30" required></label>
    <label class="f">설명<input type="text" data-f="desc" value="${esc(x.desc)}" maxlength="80" placeholder="예: 가마솥에 바로 지어 내는 솥밥"></label>
    <label class="f">가격 표시<input type="text" data-f="price" value="${esc(x.price)}" maxlength="20" placeholder="예: 13,900원" aria-describedby="pricehelp"></label>
    <label class="f">표시 글 (작은 꼬리표)<input type="text" data-f="tag" value="${esc(x.tag)}" maxlength="12" placeholder="예: 대표"></label>`;
}
// 줄 하나: 접힌 카드(이름·요약·순서) 또는 펼친 칸(목록마다 다른 칸 + 같은 사진·공개·순서·삭제 부품). 펼치는 줄은 목록마다 하나
function rowBox(kind, x, i, n, open) {
  const L = LISTS[kind], lab = `${i + 1}번째 ${L.unit}`, al = t => `aria-label="${lab} ${t}"`;
  const move = `<button class="btn sm" type="button" data-act="up" ${i ? '' : 'disabled'} ${al('위로')}>위로</button><button class="btn sm" type="button" data-act="down" ${i < n - 1 ? '' : 'disabled'} ${al('아래로')}>아래로</button>`;
  const thumb = L.photo === false ? '' : x.photo ? `<img class="thumb" src="${esc(photoUrl(x.photo))}" alt="${open ? lab + ' 사진' : ''}" loading="lazy">` : '<span class="thumb muted">사진 없음</span>';
  if (!open) return `<div class="fold" data-k="${x.k}" data-i="${i}">${thumb}<div class="fs"><b>${i + 1}. ${x.name.trim() ? esc(x.name) : '<span class="muted">이름 없음</span>'}</b><span class="muted">${esc(L.sum(x)) || '&nbsp;'}</span></div>${x.show ? '' : '<span class="pill">숨김</span>'}
  <div class="row">${move}<button class="btn sm" type="button" data-act="open" ${al('고치기')}>고치기</button></div></div>`;
  return `<fieldset class="store" data-k="${x.k}" data-i="${i}"><legend>${lab}${x.name ? ' · ' + esc(x.name) : ''}</legend>
  <div class="form">${L.fields(x)}</div>
  ${L.photo === false ? '' : `<div class="row photo">${thumb}
    <div class="form1"><label class="f">사진 올리기<input type="file" accept="image/*" data-up aria-describedby="photohelp"></label>
    <div class="row">${x.photo ? `<button class="btn sm" type="button" data-act="nophoto" ${al('사진 빼기')}>사진 빼기</button>` : ''}<span class="muted" data-upmsg role="status"></span></div></div></div>`}
  <div class="row" style="margin-top:12px"><label class="row"><input type="checkbox" data-f="show" ${x.show ? 'checked' : ''}> 공개 (사이트에 보이기)</label><span style="flex:1"></span>
    ${move}<button class="btn sm" type="button" data-act="del" ${al('삭제')}>삭제</button><button class="btn sm" type="button" data-act="fold" ${al('접기')}>접기</button></div>
</fieldset>`;
}
function listBody(kind, site) {
  const L = LISTS[kind], d = draftOf(kind, site), n = d.list.length, o = S.openAt[kind + ':' + site] ?? -1;
  return `${d.list.map((x, i) => rowBox(kind, x, i, n, i === o)).join('') || `<p class="muted">${L.none} 아래 '${L.unit} 추가'를 눌러 넣으세요.</p>`}
    ${n >= L.max ? `<p class="hint">${ERR[kind]}</p>` : ''}
    <div class="ptb"><p class="err" data-err role="alert"></p><button class="btn" type="button" data-act="add" ${n >= L.max ? 'disabled' : ''}>+ ${L.unit} 추가</button><span data-state role="status" class="${d.dirty ? 'dirty' : 'muted'}">${d.dirty ? '저장하지 않은 변경이 있어요' : n ? `${L.unit} ${n}${L.count}` : ''}</span><button class="btn pri" type="button" data-save>${saveName(L)}</button></div>`;
}
function vStores() {
  const site = storeSite();
  if (!site) return vPick('stores', '매장·메뉴', 'stores');
  const tab = qs().get('tab') === 'menus' ? 'menus' : 'stores';
  const others = allIds().filter(x => x !== site && ['stores', 'menus'].some(k => (S.drafts[k + ':' + x] || {}).dirty)).map(siteName);
  const tabs = [['stores', '매장'], ['menus', '대표 메뉴']].map(([k, t]) => { const d = draftOf(k, site); return `<a href="${esc(hrefQ({ tab: k === 'stores' ? '' : k }))}" ${k === tab ? 'aria-current="true"' : ''}>${t} <b>${d.list.length}</b>${d.dirty ? '<span class="tag">저장 안 함</span>' : ''}</a>`; }).join('');
  return `<div class="top"><div><h1>매장·메뉴</h1><p class="hint">고친 뒤 아래 '저장하기'를 눌러야 사이트에 반영돼요.</p></div><div class="row">${siteSelect('site', site, false)}</div></div>
  ${others.length ? `<div class="alert warn" role="status"><span class="ic" aria-hidden="true">!</span><p>${esc(others.join(', '))} 매장·메뉴에 저장하지 않은 변경이 있어요. 위에서 다시 고르면 이어서 고칠 수 있어요.</p></div>` : ''}
  ${uses('stores', site) ? '' : `<div class="alert warn"><span class="ic" aria-hidden="true">!</span><p>${esc(siteName(site))} 사이트에는 아직 이 칸이 없어요. 여기서 저장해도 사이트에 보이지 않아요.</p></div>`}
  <nav class="seg" aria-label="매장 또는 대표 메뉴">${tabs}</nav>
  ${tab === 'stores' ? `<section class="panel" id="stores"><h2 class="sr">매장</h2>
    <details class="more how"><summary class="btn sm">링크·사진 넣는 법</summary>
    <p class="hint" id="naverhelp">네이버 플레이스 링크: 네이버 지도에서 매장을 열고 '공유' → '링크 복사'로 받은 주소(naver.me/…)를 붙여 넣으세요.</p>
    <p class="hint" id="kakaohelp">카카오맵 링크: 카카오맵에서 매장을 열고 '공유' → '링크 복사'로 받은 주소(place.map.kakao.com/… 또는 kko.to/…)를 붙여 넣으세요.</p>
    <p class="hint" id="photohelp">사진: 본사가 쓸 권리가 있는 사진만 올려 주세요(플레이스에 손님이 올린 사진은 쓰면 안 돼요).</p></details>
    ${listBody('stores', site)}
  </section>` : `<section class="panel" id="menus"><h2 class="sr">대표 메뉴</h2>
    <p class="hint" id="pricehelp" style="margin:0 0 12px">가격은 매장마다 다르면 비워 두세요. 사진은 본사가 쓸 권리가 있는 것만 올려 주세요.</p><span id="photohelp" hidden>사진은 본사가 쓸 권리가 있는 것만 올려 주세요.</span>
    ${listBody('menus', site)}
  </section>`}`;
}
function bindStores() { ['stores', 'menus'].forEach(bindList); }
function bindList(kind) {
  const sec = $('#' + kind); if (!sec) return;
  const L = LISTS[kind], site = L.src ? contentSite() : storeSite(), d = S.drafts[kind + ':' + site], ok = kind + ':' + site;
  const q = s => $(`#${kind} ${s}`); // 다시 그린 뒤에도 새 화면에서 찾도록 매번 찾는다
  const fsOf = k => q(`[data-k="${k}"]`);
  const rowOf = el => { const f = el.closest('[data-k]'); return f ? d.list.find(x => x.k === f.dataset.k) : null; };
  const mark = () => { d.dirty = true; const s = q('[data-state]'); s.textContent = '저장하지 않은 변경이 있어요'; s.className = 'dirty'; q('[data-err]').textContent = ''; };
  // 칸 고르기: 그 줄을 펼친 뒤 찾는다(줄 번호로 찾아서, 다시 그려 초안이 새로 만들어져도 맞는 줄)
  const focusField = (i, f) => {
    if (S.openAt[ok] !== i) { S.openAt[ok] = i; render(); }
    const r = q(`[data-i="${i}"]`), el = r && $(`[data-f="${f}"],[data-${f}]`, r); if (el) el.focus();
  };
  const fail = (msg, i, f) => { if (i != null) focusField(i, f); const m = q('[data-err]'); if (m) m.textContent = msg; };
  sec.addEventListener('input', e => {
    const t = e.target, f = t.dataset.f, x = rowOf(t);
    if (!x || !f || t.type === 'checkbox' || t.tagName === 'SELECT') return;
    x[f] = t.value; mark();
    const a = $(`[data-open="${f}"]`, t.closest('[data-k]'));
    if (a) { a.hidden = !isHttps(t.value); if (!a.hidden) a.href = t.value.trim(); }
  });
  sec.addEventListener('change', e => {
    const t = e.target, x = rowOf(t); if (!x) return;
    if (t.dataset.f === 'show') { x.show = t.checked; mark(); }
    else if (t.dataset.f === 'state') { x.state = t.value; $('[data-f=when]', t.closest('[data-k]')).disabled = x.state !== 'soon'; mark(); }
    else if (t.dataset.f === 'go') { x.go = t.value; $('[data-urlbox]', t.closest('[data-k]')).hidden = x.go !== 'url'; mark(); }
    else if (t.matches('[data-up]') && t.files[0]) upload(x, t);
  });
  sec.addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const act = b.dataset.act, x = rowOf(b), i = d.list.indexOf(x), o = S.openAt[ok] ?? -1;
    if (act === 'open' || act === 'fold') { // 펼치기·접기는 고친 것이 아니다
      S.openAt[ok] = act === 'open' ? i : -1; render();
      const r = q(`[data-i="${i}"]`), el = r && $(act === 'open' ? 'input' : '[data-act=open]', r); if (el) el.focus();
      return;
    }
    if (act === 'add') { d.list.push(L.blank()); S.openAt[ok] = d.list.length - 1; }
    else if (act === 'up' || act === 'down') { const j = act === 'up' ? i - 1 : i + 1; [d.list[i], d.list[j]] = [d.list[j], d.list[i]]; S.openAt[ok] = o === i ? j : o === j ? i : o; }
    else if (act === 'del') { d.list.splice(i, 1); S.openAt[ok] = o === i ? -1 : o > i ? o - 1 : o; }
    else if (act === 'nophoto') x.photo = '';
    d.dirty = true; render();
    // 다시 그린 뒤에도 키보드로 쓰던 자리를 잃지 않게 포커스를 돌려 둔다
    const k = act === 'add' ? d.list[d.list.length - 1].k : act === 'del' ? (d.list[i] || d.list[i - 1] || {}).k : x.k;
    const fs = k && fsOf(k), want = fs && $(act === 'up' || act === 'down' ? `[data-act="${act}"]` : act === 'nophoto' ? '[data-up]' : 'input', fs);
    (want && !want.disabled ? want : (fs && $('input,button:not([disabled])', fs)) || q('[data-act=add]')).focus();
  });
  async function upload(x, input) {
    const msg = $('[data-upmsg]', input.closest('[data-k]'));
    d.dirty = true; d.busy = (d.busy || 0) + 1; msg.textContent = '사진을 줄여서 올리는 중…';
    try {
      const p = await (L.shrink || shrink)(input.files[0]), id = await API.uploadPhoto(site, p.data);
      x.photo = id; if (L.shrink) { x.w = p.w; x.h = p.h; }
      render(); toast('사진을 올렸어요', `'${saveName(L)}' 단추를 눌러야 사이트에 반영돼요.`);
      const fs = fsOf(x.k); if (fs) $('[data-up]', fs).focus();
    } catch (er) { msg.textContent = ''; fail(`${d.list.indexOf(x) + 1}번째 ${L.unit} 사진: ${errMsg(er)}`); } finally { d.busy--; }
  }
  q('[data-save]').addEventListener('click', async e => {
    if (d.busy) { fail('사진이 올라가는 중이에요. 다 올라간 뒤 눌러 주세요.'); return; } // 지금 저장하면 사진이 빠진 채 저장된다
    if (!d.dirty) {
      const o = { notices: 'posters', posters: 'notices' }[kind], other = o && (S.drafts[o + ':' + site] || {}).dirty && LISTS[o];
      fail(`${L.unit}에는 바뀐 것이 없어요.${other ? ` 고친 ${other.unit}는 '${saveName(other)}'을 눌러 주세요.` : ''}`); return;
    }
    const blank = d.list.findIndex(x => !x.name.trim());
    if (blank >= 0) { fail(`${blank + 1}번째 ${L.unit}의 ${L.err.name[0]}`, blank, 'name'); return; }
    const list = d.list.map(L.pick);
    q('[data-err]').textContent = '';
    try {
      await saving(e.currentTarget, () => L.save(site, list));
      if (!L.src) S.data[kind] = (S.data[kind] || []).filter(x => x.site !== site).concat(list.map(x => ({ site, ...x })));
      d.dirty = !!d.busy || JSON.stringify(d.list.map(L.pick)) !== JSON.stringify(list); // 저장이 가는 사이 더 쓰거나 고른 사진은 아직 저장 전이다
      S.openAt[ok] = -1; toast('저장했어요', L.done || `${siteName(site)} ${L.unit} ${list.length}${L.count}`); render(); refresh();
    } catch (er) {
      const r = L.err[er.message], row = r && er.i != null;
      fail(row ? `${er.i + 1}번째 ${L.unit}의 ${r[0]}` : errMsg(er), row ? er.i : null, row ? r[1] : null);
    }
  });
}

/* ---------- 소식(업체 정식 사이트 글, 12-14 · 블록식 글쓰기 12-15) ---------- */
// 업체 사이트가 하루 한 번(새벽 5시쯤) 서버에서 읽어 '소식' 칸·글 페이지를 만든다(사이트 쪽 tools/site-blog-update.py). 글 형식 약속은 SKILL '정식 사이트 소식'
// 화면에서는 글·소제목·사진 칸을 위에서 아래로 쌓고(네이버 블로그처럼), 저장할 때만 약속된 본문(빈 줄 = 문단, '## ' = 소제목, 한 줄 [사진N] = 사진)으로 바꾼다
const POST_PHOTOS = 20; // 서버 savePost_·사이트 update.py와 같은 수
const postsOf = site => (S.data.posts || []).filter(p => p.site === site);
const postHref = (site, edit) => '#posts?' + new URLSearchParams(edit ? { site, edit } : { site });
const bigPhoto = id => `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w900`;
const photoN = d => new Set(d.blocks.filter(b => b.t === 'img').map(b => b.id)).size;
const draftKey = (site, key) => `yj_post:${(API.me() || {}).id}:${site}:${key}`;
// 업체별 글 틀: [이름, 제목 예시, 칸들]. ['h', 소제목] · ['p', 흐린 안내 글(저장 안 됨)]. shortcut: 사이트 ID로 묶음, 틀 쓰는 업체가 늘면 업체 설정 칸으로
const POST_TPL = {
  'applesquare-cheonan': [
    ['수리 후기', '예: 아이폰 15 Pro 액정 교체', [['h', '기종과 증상'], ['p', '예: 아이폰 15 Pro를 떨어뜨려 액정이 깨지고 터치가 안 됐어요.'], ['h', '수리 내용'], ['p', '예: 액정을 교체했어요. 맡기고 1시간 뒤 찾아가셨어요.'], ['h', '수리 전·후'], ['p', '아래 [+ 사진] 버튼으로 수리 전·후 사진을 넣어 주세요.']]],
    ['필름 부착', '예: 아이패드 프로 11 저반사 필름 부착', [['h', '기종'], ['p', '예: 아이패드 프로 11'], ['h', '붙인 필름'], ['p', '예: 저반사 필름. 지문이 덜 묻고 빛 반사가 줄어요.'], ['h', '부착 사진'], ['p', '아래 [+ 사진] 버튼으로 붙이기 전·후 사진을 넣어 주세요.']]]
  ]
};
// 본문 → 칸. 사이트 update.py body_html과 같은 줄 규칙이고, 본문에 안 쓴 사진은 끝에 붙는다(사이트도 같음)
function toBlocks(body, photos) {
  const out = [], used = new Set();
  let para = null;
  String(body || '').replace(/\r\n?/g, '\n').split('\n').forEach(line => {
    const t = line.trim(), m = /^\[사진(\d+)\]$/.exec(t), n = m ? +m[1] : 0;
    if (n > 0 && n <= photos.length) { out.push({ t: 'img', id: photos[n - 1] }); used.add(n - 1); para = null; }
    else if (t.startsWith('## ') && t.slice(3).trim()) { out.push({ t: 'h', v: t.slice(3).trim() }); para = null; }
    else if (para) para.v += '\n' + t;
    else if (t) out.push(para = { t: 'p', v: t });
  });
  photos.forEach((id, i) => { if (!used.has(i)) out.push({ t: 'img', id }); });
  out.forEach(b => { if (b.t === 'p') b.v = b.v.trim(); });
  if (!out.length || out[out.length - 1].t !== 'p') out.push({ t: 'p', v: '' }); // 끝에 이어 쓸 글 칸
  return out;
}
// 칸 → 본문·사진 목록(저장할 때). 빈 칸과, 아래에 아무것도 안 쓴 소제목(틀에서 비워 둔 칸)은 뺀다
function fromBlocks(blocks) {
  const photos = [], parts = [];
  const full = blocks.map(b => (b.t === 'img' ? b : { t: b.t, v: b.t === 'h' ? b.v.replace(/\s+/g, ' ').trim() : b.v.replace(/\r\n?/g, '\n').trim() })).filter(b => b.t === 'img' || b.v);
  full.forEach((b, i) => {
    if (b.t === 'img') { const k = photos.includes(b.id) ? photos.indexOf(b.id) : photos.push(b.id) - 1; parts.push(`[사진${k + 1}]`); }
    else if (b.t === 'p') parts.push(b.v);
    else if (full[i + 1] && full[i + 1].t !== 'h') parts.push('## ' + b.v);
  });
  return { body: parts.join('\n\n'), photos };
}
// 이 기기에 남은 임시 글은 내 브라우저 것이라도 모양을 확인하고 쓴다
const cleanBlocks = a => {
  const out = (Array.isArray(a) ? a : []).filter(b => b && (b.t === 'p' || b.t === 'h' || (b.t === 'img' && /^[\w-]{10,100}$/.test(b.id))))
    .map(b => (b.t === 'img' ? { t: 'img', id: b.id } : { t: b.t, v: String(b.v || '') }));
  return out.length ? out : [{ t: 'p', v: '' }];
};
// 쓰는 중인 글은 S.postDraft 하나에 둔다(30초마다 새로 받아도, 창 크기를 바꿔도 지워지지 않게)
function postDraft(site, key) {
  const d = S.postDraft;
  if (d && d.site === site && d.key === key) return d;
  const p = key === 'new' ? null : postsOf(site).find(x => x.id === key);
  if (key !== 'new' && !p) return null;
  let saved = null;
  try { saved = JSON.parse(LS.get(draftKey(site, key)) || 'null'); } catch (_) { /* 깨진 임시 글은 무시 */ }
  return (S.postDraft = { site, key, dirty: false, id: p ? p.id : '', title: p ? p.title : '', date: p ? p.date : today(), blocks: toBlocks(p ? p.body : '', p ? p.photos : []),
    show: p ? p.show : true, cur: null, sel: -1, tph: '', saved: saved && Array.isArray(saved.blocks) ? saved : null });
}
function vPosts() {
  const site = storeSite();
  if (!site) return vPick('posts', '소식', 'posts');
  const key = qs().get('edit'), d = key && postDraft(site, key);
  if (d) return vPostEdit(d);
  const list = postsOf(site), sr = p => `<span class="sr"> (${esc(p.title)})</span>`;
  return `<div class="top"><div><h1>소식</h1><p class="hint">저장한 글은 하루 안에 사이트 '소식' 칸에 올라가요.</p></div><div class="row">${siteSelect('site', site, false)}</div></div>
  ${uses('posts', site) ? '' : `<div class="alert warn"><span class="ic" aria-hidden="true">!</span><p>${esc(siteName(site))} 사이트에는 아직 이 칸이 없어요. 여기서 저장해도 사이트에 보이지 않아요.</p></div>`}
  <section class="panel"><div class="row" style="margin-bottom:12px"><a class="btn pri" href="${esc(postHref(site, 'new'))}">새 글 쓰기</a><span class="muted" role="status">${list.length ? `글 ${list.length}개` : ''}</span></div>
  ${list.length ? `<ul class="plist">${list.map(p => `<li><span class="muted nw">${esc(p.date)}</span><span class="pt">${esc(p.title)}</span>${p.show ? '' : '<span class="pill">숨김</span>'}
    <span class="row"><a class="btn sm" href="${esc(postHref(site, p.id))}">고치기${sr(p)}</a><button class="btn sm" type="button" data-pact="show" data-id="${esc(p.id)}">${p.show ? '숨기기' : '공개하기'}${sr(p)}</button><button class="btn sm" type="button" data-pact="del" data-id="${esc(p.id)}">지우기${sr(p)}</button></span></li>`).join('')}</ul>` : `<p class="muted">아직 쓴 글이 없어요. '새 글 쓰기'를 눌러 첫 글을 써 보세요.</p>`}
  <p class="err" id="posterr" role="alert"></p></section>`;
}
function vPostEdit(d) {
  const n = photoN(d), last = d.blocks.length - 1, empty = d.blocks.every(b => b.t === 'p' && !b.v.trim());
  const tpls = !d.id && empty ? POST_TPL[d.site] || [] : [];
  const when = d.saved && new Date(d.saved.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  let pn = 0;
  const blk = (b, i) => {
    const k = `${i + 1}번째 칸`, tools = `<div class="bt"><button class="btn sm" type="button" data-bact="up" data-i="${i}" aria-label="${k} 위로" ${i ? '' : 'disabled'}>↑</button><button class="btn sm" type="button" data-bact="down" data-i="${i}" aria-label="${k} 아래로" ${i < last ? '' : 'disabled'}>↓</button><button class="btn sm" type="button" data-bact="del" data-i="${i}" aria-label="${k} 빼기">빼기</button></div>`;
    const on = `data-k="${i}" class="blk${b.t === 'img' ? ' bimg' : ''}${i === d.sel ? ' on' : ''}"`; // 누른 칸(on)에만 버튼이 보임. 버튼은 내용 뒤(읽는 차례)
    if (b.t === 'img') return `<figure ${on} tabindex="0" aria-label="${k}: 사진 ${++pn}"><img src="${esc(bigPhoto(b.id))}" alt="사진 ${pn}" loading="lazy">${tools}</figure>`;
    if (b.t === 'h') return `<div ${on}><input class="bh" type="text" data-b="${i}" value="${esc(b.v)}" maxlength="60" placeholder="소제목" aria-label="${k}: 소제목">${tools}</div>`;
    return `<div ${on}><textarea data-b="${i}" rows="1" maxlength="20000" placeholder="${esc(b.ph || (i ? '이어서 적어 주세요' : '내용을 적어 주세요'))}" aria-label="${k}: 글">${esc(b.v)}</textarea>${tools}</div>`;
  };
  return `<div class="top"><div><h1>${d.id ? '글 고치기' : '새 글 쓰기'}</h1><p class="hint">${esc(siteName(d.site))} 사이트의 '소식'에 올라가요. 저장하면 하루 안에 사이트에 반영돼요.</p></div><div class="row"><button class="btn" type="button" id="postcancel">목록으로</button></div></div>
  <section class="panel" id="postedit">
  ${d.saved ? `<div class="ok row" style="margin-bottom:14px">이 기기에 저장하지 않고 남은 글이 있어요(${esc(when)}).<button class="btn sm" type="button" data-draft="load">이어 쓰기</button><button class="btn sm" type="button" data-draft="drop">버리기</button></div>` : ''}
  ${tpls.length ? `<div class="row" style="margin-bottom:14px"><span class="muted">틀로 시작하기</span>${tpls.map((t, j) => `<button class="btn" type="button" data-tpl="${j}">${esc(t[0])}</button>`).join('')}</div>` : ''}
  <label class="f">제목<input class="ptitle" type="text" data-p="title" value="${esc(d.title)}" maxlength="100" placeholder="${esc(d.tph || '제목')}" required></label>
  <div class="row pmeta"><label class="f">날짜 (사이트에 보이는 날)<input type="date" data-p="date" value="${esc(d.date)}" required></label><label class="row"><input type="checkbox" data-p="show" ${d.show ? 'checked' : ''}> 공개 (사이트에 보이기)</label></div>
  <div class="ped" role="group" aria-label="본문">${d.blocks.map(blk).join('')}</div>
  <p class="hint">칸을 누르면 옮기기(↑↓)·빼기 버튼이 나와요. 글 칸에서 빈 줄을 넣으면 문단이 나뉘어요. 사진·소제목은 아래 버튼으로 쓰던 자리 뒤에 들어가요. 첫 사진이 소식 카드 사진이 돼요. 사진은 한 글에 ${POST_PHOTOS}장까지, 업체가 쓸 권리가 있는 사진만 올려 주세요.</p>
  <div class="ptb"><p class="err" id="posterr" role="alert"></p><label class="btn">+ 사진 <small class="muted">${n}/${POST_PHOTOS}</small><input class="sr" type="file" accept="image/*" multiple data-pup ${n >= POST_PHOTOS ? 'disabled' : ''}></label><button class="btn" type="button" data-add="p">+ 글</button><button class="btn" type="button" data-add="h">+ 소제목</button><button class="btn pri" type="button" id="postsave">저장</button><span class="muted" role="status" id="poststate"></span></div></section>`;
}
function bindPosts() {
  const site = storeSite(), err = t => { const m = $('#posterr'); if (m) m.textContent = t; };
  $$('[data-pact]').forEach(b => b.addEventListener('click', async () => {
    const p = postsOf(site).find(x => x.id === b.dataset.id), del = b.dataset.pact === 'del';
    if (!p || (del && !confirm(`'${p.title}' 글을 지울까요? 되돌릴 수 없고, 사이트에서도 하루 안에 사라져요.`))) return;
    b.disabled = true;
    try {
      if (del) { await API.delPost(site, p.id); S.data.posts = S.data.posts.filter(x => x !== p); toast('지웠어요', '사이트에서는 하루 안에 사라져요.'); }
      else { const show = !p.show; await API.savePost(site, { id: p.id, title: p.title, date: p.date, body: p.body, photos: p.photos, show }); p.show = show; toast(show ? '공개했어요' : '숨겼어요', '사이트에는 하루 안에 반영돼요.'); }
      render(); refresh();
    } catch (er) { b.disabled = false; err(errMsg(er)); }
  }));
  const d = S.postDraft, box = $('#postedit');
  if (!box || !d) return;
  const key = draftKey(d.site, d.key), state = $('#poststate');
  // 창이 닫히거나 휴대폰이 화면을 새로 읽어도 이어 쓰게 이 기기에 둔다(남은 글을 고르기 전엔 덮어쓰지 않음)
  const keep = () => { if (!d.saved) LS.set(key, JSON.stringify({ title: d.title, date: d.date, show: d.show, blocks: d.blocks.map(({ t, v, id }) => ({ t, v, id })), at: Date.now() })); };
  const mark = () => { d.dirty = true; keep(); }; // 쓰던 글은 이 기기에 남으니 '저장 안 함' 문구는 띄우지 않는다(버튼 줄을 한 줄로)
  const grow = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
  const redo = (f, msg) => { // 다시 그린 뒤 안내·포커스를 돌려 둔다
    render(); err(msg || '');
    const el = f == null ? null : $(`[data-b="${f}"]`);
    if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center' }); }
  };
  // 넣을 자리: 마지막으로 쓰던 칸 뒤(글 칸 중간이면 그 자리에서 둘로 나눔), 쓰던 칸이 없으면 맨 끝
  const add = items => {
    const c = d.cur, b = c && d.blocks[c.i];
    let i = d.blocks.length;
    if (b) {
      i = c.i + 1;
      if (b.t === 'p' && c.pos > 0 && c.pos < b.v.length) { d.blocks.splice(i, 0, { t: 'p', v: b.v.slice(c.pos).replace(/^\s*\n/, '') }); b.v = b.v.slice(0, c.pos).replace(/\n\s*$/, ''); }
    }
    d.blocks.splice(i, 0, ...items);
    const end = i + items.length;
    if (items[0].t !== 'p' && (d.blocks[end] || {}).t !== 'p') d.blocks.splice(end, 0, { t: 'p', v: '' }); // 사진·소제목 뒤엔 이어 쓸 글 칸
    const f = items[0].t === 'img' ? end : i; // 사진은 그 아래 글 칸으로, 글·소제목은 새 칸으로
    d.cur = { i: f, pos: 0 }; d.sel = f; mark();
    return f;
  };
  $$('textarea[data-b]', box).forEach(grow);
  const at = e => { const i = e.target.dataset.b; if (i != null) d.cur = { i: +i, pos: e.target.selectionStart || 0 }; };
  ['click', 'keyup', 'focusin'].forEach(t => box.addEventListener(t, at));
  // 누른 칸 고르기: 다른 칸을 누를 때까지 버튼을 남겨 둔다(아이폰은 버튼을 누르는 순간 글 칸 포커스가 먼저 빠져서 포커스로 숨기면 못 누름)
  const sel = e => { const k = e.target.closest('[data-k]'); if (!k) return; d.sel = +k.dataset.k; $$('.blk', box).forEach(x => x.classList.toggle('on', x === k)); };
  ['focusin', 'click'].forEach(t => box.addEventListener(t, sel));
  box.addEventListener('input', e => {
    const t = e.target, f = t.dataset.p, i = t.dataset.b;
    if (i != null) { d.blocks[+i].v = t.value; if (t.tagName === 'TEXTAREA') grow(t); at(e); mark(); }
    else if (f && f !== 'show') { d[f] = t.value; mark(); }
  });
  box.addEventListener('keydown', e => { // 소제목에서 엔터 = 다음 칸으로(한글 조합 중엔 그대로)
    if (e.key !== 'Enter' || e.isComposing || !e.target.matches('.bh')) return;
    e.preventDefault(); const nx = $(`[data-b="${+e.target.dataset.b + 1}"]`); if (nx) nx.focus();
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || d.busy) return;
    if (b.dataset.add) { redo(add([{ t: b.dataset.add, v: '' }])); return; }
    if (b.dataset.bact) {
      const i = +b.dataset.i, x = d.blocks[i], act = b.dataset.bact, j = act === 'up' ? i - 1 : act === 'down' ? i + 1 : Math.min(i, d.blocks.length - 2);
      if (act === 'del') { if (x.t !== 'img' && x.v.trim() && !confirm('이 칸의 글을 지울까요?')) return; d.blocks.splice(i, 1); if (!d.blocks.length) d.blocks.push({ t: 'p', v: '' }); }
      else if (d.blocks[j]) [d.blocks[i], d.blocks[j]] = [d.blocks[j], d.blocks[i]];
      const k = act === 'del' ? Math.min(i, d.blocks.length - 1) : d.blocks[j] ? j : i;
      d.cur = null; d.sel = k; mark(); render();
      const again = act !== 'del' && $(`[data-bact="${act}"][data-i="${k}"]`); // 키보드로 계속 옮길 수 있게 같은 버튼에, 지웠으면 다음 칸에 포커스
      (again && !again.disabled ? again : $(`[data-k="${k}"] [data-b], figure[data-k="${k}"]`) || $('[data-add="p"]')).focus();
      return;
    }
    if (b.dataset.tpl != null) {
      const t = (POST_TPL[d.site] || [])[+b.dataset.tpl]; if (!t) return;
      d.blocks = t[2].map(([k, s]) => (k === 'h' ? { t: 'h', v: s } : { t: 'p', v: '', ph: s })); d.tph = t[1]; d.cur = null; mark();
      redo(null); $('[data-p=title]').focus();
      return;
    }
    if (b.dataset.draft) {
      const s = d.saved; d.saved = null;
      if (b.dataset.draft === 'load') { Object.assign(d, { title: String(s.title || ''), date: /^\d{4}-\d{2}-\d{2}$/.test(String(s.date)) ? s.date : d.date, show: s.show !== false, blocks: cleanBlocks(s.blocks), cur: null }); d.dirty = true; }
      else LS.del(key);
      redo(null); (d.dirty ? $('[data-p=title]') : $('[data-b]')).focus();
    }
  });
  box.addEventListener('change', async e => {
    const t = e.target;
    if (t.dataset.p === 'show') { d.show = t.checked; mark(); return; }
    if (!t.matches('[data-pup]') || !t.files.length) return;
    const room = POST_PHOTOS - photoN(d), files = [...t.files].slice(0, room), ids = [], c = d.cur;
    let fail = t.files.length > room ? `사진은 한 글에 ${POST_PHOTOS}장까지라 ${room}장만 넣었어요.` : '';
    d.busy = true; $$('#postsave, [data-add], [data-pup]', box).forEach(x => { x.disabled = true; }); // 올리는 동안 칸 순서가 바뀌지 않게
    for (let i = 0; i < files.length; i++) {
      state.textContent = `사진을 줄여서 올리는 중… (${i + 1}/${files.length})`;
      try { ids.push(await API.uploadPhoto(d.site, (await shrink(files[i])).data)); }
      catch (er) { fail = `${i + 1}번째로 고른 사진: ${errMsg(er)}`; break; }
    }
    d.cur = c; d.busy = false;
    const f = ids.length ? add(ids.map(id => ({ t: 'img', id }))) : null;
    if (ids.length && !fail) toast('사진을 넣었어요', "'저장' 단추를 눌러야 사이트에 반영돼요.");
    redo(f, fail);
  });
  $('#postsave').addEventListener('click', async e => {
    const btn = e.currentTarget, { body, photos } = fromBlocks(d.blocks);
    if (!d.title.trim()) { err(ERR.title); $('[data-p=title]').focus(); return; }
    if (!body) { err('본문을 적거나 사진을 넣어 주세요.'); $('[data-b]').focus(); return; }
    const post = { id: d.id, title: d.title.trim(), date: d.date, body, photos, show: d.show };
    err('');
    try {
      const id = await saving(btn, () => API.savePost(d.site, post));
      LS.del(key);
      S.data.posts = (S.data.posts || []).filter(x => !(x.site === d.site && x.id === id)).concat([{ site: d.site, ...post, id }]).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      S.postDraft = null; toast('저장했어요', '사이트에는 하루 안에 올라가요.'); go('posts', { site: d.site }); refresh();
    } catch (er) {
      err(errMsg(er));
      const f = { title: 'title', date: 'date' }[er.message]; if (f) $(`[data-p=${f}]`).focus();
    }
  });
  $('#postcancel').addEventListener('click', () => {
    if (d.dirty && !confirm('저장하지 않은 글은 지워져요. 목록으로 갈까요?')) return;
    if (!d.saved) LS.del(key);
    S.postDraft = null; go('posts', { site: d.site });
  });
}

/* ---------- 사이트 내용(업체가 직접 고치는 공지·포스터·내신 분석지·수업 글, 12-30 엠케이비젼학원) ---------- */
// 서버에는 한 번이라도 저장한 종류만 있다. 없는 종류는 그 사이트의 content.json(처음 내용)에서 시작한다. 칸을 바꾸면 Code.gs CLEAN·tools/mkvision-content.py 도 같이 고친다
// shortcut: 엠케이비젼 전용 화면, 이 기능을 쓰는 업체가 늘면 업체 설정 칸으로
const CONTENT = { mkvision: 'https://mkvision.brandrium.kr/' };
const contentSite = () => { const ids = allIds().filter(x => CONTENT[x]), q = qs().get('site'); return ids.includes(q) ? q : ids[0]; };
const SUBJ = ['영어', '수학'], STEP = ['초등', '중등', '고등'], LEVELS = ['하', '중하', '중', '중상', '상', '최상'];
const NEXT_DAY = '사이트에는 다음 날 새벽 5시쯤 반영돼요.';
const STAR_HELP = '굵게 보일 곳은 *별표*로 감싸 주세요.';

function loadBase(site) { // 처음 내용은 창을 열 때 한 번만 읽는다
  if (!S.base[site]) {
    S.base[site] = { wait: true };
    fetch(CONTENT[site] + 'content.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('base'); return r.json(); })
      .then(j => { S.base[site] = j; }, () => { S.base[site] = { err: true }; })
      .then(() => { if (location.hash.startsWith('#content') && S.data) render(); });
  }
  return S.base[site];
}
const savedC = (site, key) => (S.data.contents || []).find(c => c.site === site && c.key === key);
const contentVal = (site, key) => { const c = savedC(site, key); return c ? c.val : S.base[site][key]; };
const setContent = (site, key, val) => { S.data.contents = (S.data.contents || []).filter(c => !(c.site === site && c.key === key)).concat(val ? [{ site, key, val }] : []); };
async function saveContent(site, key, val) { const r = await API.saveContent(site, key, val); setContent(site, r.key, r.val); return r; }
// 분석지: 처음부터 있던 것 + 어드민에서 새로 쓴 것(own). 새 것 먼저
function sheetsOf(site) {
  const m = {}, base = S.base[site].sheets || {};
  Object.keys(base).forEach(id => { m[id] = base[id]; });
  (S.data.contents || []).forEach(c => { if (c.site === site && c.key.startsWith('sheet:')) m[c.key.slice(6)] = c.val; });
  return Object.keys(m).map(id => ({ id, v: m[id], own: !base[id] })).sort((a, b) => (a.v.date + a.id < b.v.date + b.id ? 1 : -1));
}
const sheetName = v => `${v.school} ${v.grade} ${v.term} ${v.subject}`;

/* 공지·포스터: 매장·메뉴와 같은 줄 편집 부품(LISTS)을 쓴다 */
const NOTICE_GO = [['', '없음 (글만 보이기)'], ['#special', '특강 안내'], ['#fee', '시간표·교습비'], ['#grades', '학년별 수업'], ['#archive', '내신 분석지'], ['#pop', '포스터 보기'], ['blog/', '소식'], ['url', '다른 주소 직접 넣기']];
const blankNotice = () => ({ k: rowKey(), name: '', go: '', url: '', from: '', to: '', show: true });
const blankPoster = () => ({ k: rowKey(), name: '', photo: '', w: 0, h: 0, to: '', show: true });
Object.assign(LISTS, { // src: 어디서 읽나, load: 저장된 모양 → 화면 칸
  notices: { unit: '공지', count: '개', max: 3, none: '지금 띄운 공지가 없어요.', photo: false, blank: blankNotice, fields: noticeFields, done: '사이트에 바로 보여요.',
    err: { name: ['내용을 적어 주세요.', 'name'], c_text: ['내용을 적어 주세요.', 'name'], c_link: ['주소는 https://로 시작해야 해요.', 'url'], c_to: ['끝나는 날이 시작하는 날보다 빨라요.', 'to'] },
    src: s => contentVal(s, 'notices'), load: ({ text, link, from, to, show }) => { const own = link && !NOTICE_GO.some(g => g[0] === link); return { name: text, go: own ? 'url' : link, url: own ? link : '', from, to, show }; },
    pick: ({ name, go: to_, url, from, to, show }) => ({ text: name.trim(), link: to_ === 'url' ? url.trim() : to_, from, to, show }),
    sum: x => [period(x), x.go && '누르면 ' + (x.go === 'url' ? x.url : NOTICE_GO.find(g => g[0] === x.go)[1])].filter(Boolean).join(' · '),
    save: (s, l) => saveContent(s, 'notices', l) },
  posters: { unit: '포스터', count: '장', max: 6, none: '지금 띄운 포스터가 없어요.', blank: blankPoster, fields: posterFields, shrink: shrinkPoster, done: '사이트에 바로 보여요.',
    err: { name: ['이름을 적어 주세요.', 'name'], c_title: ['이름을 적어 주세요.', 'name'], c_photo: ['사진을 올려 주세요.', 'up'] },
    src: s => contentVal(s, 'posters'), load: ({ title, photo, w, h, to, show }) => ({ name: title, photo, w, h, to, show }),
    pick: ({ name, photo, w, h, to, show }) => ({ title: name.trim(), photo, w, h, to, show }),
    sum: x => period(x),
    save: (s, l) => saveContent(s, 'posters', l) }
});
function noticeFields(x) {
  return `<label class="f">공지 내용<input type="text" data-f="name" value="${esc(x.name)}" maxlength="60" placeholder="예: 3월 신입생 모집 상담 중" required></label>
    <label class="f">누르면 갈 곳<select data-f="go">${NOTICE_GO.map(([v, t]) => `<option value="${v}" ${x.go === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="f" data-urlbox ${x.go === 'url' ? '' : 'hidden'}>주소<input type="url" data-f="url" value="${esc(x.url)}" maxlength="300" placeholder="https://…"></label>
    <label class="f">시작하는 날 (비우면 바로)<input type="date" data-f="from" value="${esc(x.from)}"></label>
    <label class="f">끝나는 날 (비우면 계속)<input type="date" data-f="to" value="${esc(x.to)}"></label>`;
}
function posterFields(x) {
  return `<label class="f">포스터 이름<input type="text" data-f="name" value="${esc(x.name)}" maxlength="30" placeholder="예: 2027 봄 특강" required></label>
    <label class="f">끝나는 날 (비우면 계속)<input type="date" data-f="to" value="${esc(x.to)}"></label>`;
}
// 포스터는 작은 글씨가 읽혀야 해서 크게 두고, 서버 제한(1.5MB)에 들 때까지만 줄인다
async function shrinkPoster(file) {
  let r;
  for (const max of [2000, 1600, 1280]) { r = await shrink(file, max); if (r.data.length * 0.75 < 1.45e6) break; }
  return r;
}
const period = x => (x.to && x.to < today() ? '기간 끝남' : x.from && x.from > today() ? `${md(x.from)}부터` : x.to ? `${md(x.to)}까지` : '');

/* 분석지: 화면에서는 모든 칸이 글자다. 목록은 한 줄에 하나, 문항 수는 '이름 숫자', 단계는 '이름: 설명' */
const linesOf = t => t.split('\n').map(x => x.trim()).filter(Boolean);
const pairOf = l => { const m = /^(.*?\S)[\s:]+(\d+)\s*(?:문항|개)?$/.exec(l); return m && { name: m[1].replace(/:$/, '').trim(), n: +m[2] }; };
const stepOf = l => { const i = l.indexOf(':'); return i < 0 ? { a: l, b: '' } : { a: l.slice(0, i).trim(), b: l.slice(i + 1).trim() }; };
const sumOf = t => linesOf(t).reduce((n, l) => n + (pairOf(l) || { n: 0 }).n, 0);
console.assert(sumOf('*본문 + 어휘* 3\n대화문: 4문항\n3월 모의고사 5') === 12 && !pairOf('본문') && stepOf('1주차: 본문: 읽기').b === '본문: 읽기', 'sheet');
const SHEET_ONE = ['subject', 'school', 'grade', 'term', 'exam', 'level', 'review', 'brief', 'headline', 'date'];
const SHEET_LINES = { range: ['출제 범위', 10, 80], grammar: ['출제된 주요 개념', 10, 80], types: ['주목할 만한 유형', 12, 80], skills: ['필요했던 실력', 12, 80], order: ['풀이순서', 12, 120], mistakes: ['자주 하는 실수', 12, 120] };
const SHEET_PAIRS = { source: ['출처별 문항 수', 4], area: ['영역별 문항 수', 12] };
const SHEET_GROUPS = { // 여러 개 넣는 칸: [이름, 최대, 빈 것]
  items: ['대표 문항', 10, () => ({ no: '', pt: '', title: '', about: '', answer: '', note: '' })],
  solutions: ['솔루션', 4, () => ({ q: '', steps: '', text: '' })],
  program: ['커리큘럼·학습법', 4, () => ({ title: '', lines: '' })]
};
const sheetForm = v => Object.assign(Object.fromEntries(SHEET_ONE.map(k => [k, v[k] || ''])), { total: v.total ? String(v.total) : '', essay0: (v.essay || [])[0] || '', essay1: (v.essay || [])[1] || '', show: v.show !== false },
  Object.fromEntries(Object.keys(SHEET_LINES).map(k => [k, (v[k] || []).join('\n')])), Object.fromEntries(Object.keys(SHEET_PAIRS).map(k => [k, (v[k] || []).map(x => `${x.name} ${x.n}`).join('\n')])),
  { items: (v.items || []).map(x => ({ ...x })), solutions: (v.solutions || []).map(x => ({ q: x.q, steps: x.steps.map(s => (s.b ? `${s.a}: ${s.b}` : s.a)).join('\n'), text: x.text })), program: (v.program || []).map(x => ({ title: x.title, lines: x.lines.join('\n') })) });
const sheetVal = f => Object.assign(Object.fromEntries(SHEET_ONE.map(k => [k, f[k]])), { total: +f.total || 0, essay: [f.essay0, f.essay1], show: f.show },
  Object.fromEntries(Object.keys(SHEET_LINES).map(k => [k, linesOf(f[k])])), Object.fromEntries(Object.keys(SHEET_PAIRS).map(k => [k, linesOf(f[k]).map(pairOf)])),
  { items: f.items, solutions: f.solutions.map(x => ({ q: x.q, steps: linesOf(x.steps).map(stepOf), text: x.text })), program: f.program.map(x => ({ title: x.title, lines: linesOf(x.lines) })) });
// 이 기기에 남은 임시 글은 모양이 달라졌을 수 있어 칸마다 글자로 맞춰 쓴다
function cleanForm(s) {
  const f = sheetForm({}), str = v => (typeof v === 'string' ? v : '');
  Object.keys(f).forEach(k => { if (SHEET_GROUPS[k]) f[k] = (Array.isArray(s[k]) ? s[k] : []).slice(0, SHEET_GROUPS[k][1]).map(x => { const b = SHEET_GROUPS[k][2](); Object.keys(b).forEach(n => { b[n] = str((x || {})[n]); }); return b; }); else f[k] = k === 'show' ? s.show !== false : str(s[k]); });
  return f;
}
// 저장 전에 화면에서 먼저 보는 것: [안내, 칸]. 나머지는 서버가 본다
function sheetCheck(f) {
  for (const k of Object.keys(SHEET_LINES)) {
    const [t, max, n] = SHEET_LINES[k], a = linesOf(f[k]), i = a.findIndex(x => x.length > n);
    if (i >= 0) return [`${t} ${i + 1}번째 줄이 길어요(${n}자까지).`, k];
    if (a.length > max) return [`${t}: ${max}줄까지 적을 수 있어요.`, k];
  }
  for (const k of Object.keys(SHEET_PAIRS)) {
    const [t, max] = SHEET_PAIRS[k], a = linesOf(f[k]), bad = a.find(l => !pairOf(l) || pairOf(l).name.length > 20);
    if (bad) return [`${t}: '${bad.slice(0, 30)}' 줄을 '이름 숫자'로 적어 주세요(이름은 20자까지).`, k];
    if (a.length > max) return [`${t}: ${max}줄까지 적을 수 있어요.`, k];
    if (sumOf(f[k]) !== +f.total) return [`${t}를 더하면 ${sumOf(f[k])}인데 총 문항은 ${+f.total || 0}이에요. 둘이 같아야 해요.`, k];
  }
  return null;
}
const SHEET_ERR = { school: ["학교 이름을 '대평중', '수원여고'처럼 줄여서 적어 주세요.", 'school'], exam: ['시험 이름을 적어 주세요.', 'exam'], review: ['한줄평을 적어 주세요.', 'review'], range: ['출제 범위를 적어 주세요.', 'range'], grammar: ['출제된 주요 개념을 적어 주세요.', 'grammar'],
  source: ['출처별 문항 수를 확인해 주세요.', 'source'], area: ['영역별 문항 수를 확인해 주세요.', 'area'], types: ['주목할 만한 유형을 적어 주세요.', 'types'], skills: ['필요했던 실력을 적어 주세요.', 'skills'],
  items: ['대표 문항의 빈칸을 채우거나, 쓰지 않으면 빼 주세요.', 'items', 'no'], solutions: ['솔루션의 빈칸을 채우거나, 쓰지 않으면 빼 주세요.', 'solutions', 'q'], program: ['커리큘럼의 빈칸을 채우거나, 쓰지 않으면 빼 주세요.', 'program', 'title'] };

const contentHref = p => '#content?' + new URLSearchParams(p);
function vContent() {
  const site = contentSite(), b = loadBase(site);
  if (b.wait || b.err) return `<div class="top"><div><h1>사이트 내용</h1></div></div><section class="panel">${b.wait ? '<p class="muted" role="status">사이트에 있는 내용을 불러오는 중…</p>' : '<p class="err" role="alert">사이트에 있는 내용을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.</p><button class="btn pri" type="button" id="basere">다시 시도</button>'}</section>`;
  const tab = ['sheets', 'lessons'].includes(qs().get('tab')) ? qs().get('tab') : '';
  const d = tab === 'sheets' && qs().get('edit') && sheetDraft(site);
  if (d) return vSheetEdit(d);
  const dirty = { '': ['notices', 'posters'], sheets: ['schools'], lessons: ['lessons'] };
  const tabs = [['', '공지·포스터'], ['sheets', '내신 분석지'], ['lessons', '학년별 수업']].map(([k, t]) => `<a href="${esc(contentHref(k ? { site, tab: k } : { site }))}" ${k === tab ? 'aria-current="true"' : ''}>${t}${dirty[k].some(x => (S.drafts[x + ':' + site] || {}).dirty) ? '<span class="tag">저장 안 함</span>' : ''}</a>`).join('');
  return `<div class="top"><div><h1>사이트 내용</h1><p class="hint">${esc(siteName(site))} 홈페이지에서 자주 바뀌는 내용을 직접 고치는 곳이에요. 교습비와 시간표는 등록 서류와 맞춰야 해서 여기서 고치지 않아요. 바뀌면 브랜드리움에 알려 주세요.</p></div></div>
  <nav class="seg" aria-label="고칠 내용">${tabs}</nav>
  ${tab === 'sheets' ? vSheets(site) : tab === 'lessons' ? vLessons(site) : `<section class="panel" id="notices"><h2>맨 위 공지</h2><p class="hint" style="margin:-6px 0 12px">홈페이지 맨 위에 한 줄로 보여요. 저장하면 바로 바뀌어요.</p>${listBody('notices', site)}</section>
  <section class="panel" id="posters"><h2>특강 포스터</h2><p class="hint" id="photohelp" style="margin:-6px 0 12px">홈페이지를 열면 뜨는 포스터예요. 저장하면 바로 바뀌어요. 사진은 세로로 긴 포스터가 잘 보이고, 학원이 쓸 권리가 있는 것만 올려 주세요.</p>${listBody('posters', site)}</section>`}`;
}

/* 학교 목록·수업 글: 글 칸만 있는 화면. 고치는 중인 글은 S.drafts 에 둔다 */
function textDraft(key, site) {
  const id = key + ':' + site, d = S.drafts[id], src = contentVal(site, key);
  if (d && (d.dirty || d.src === src)) return d;
  return (S.drafts[id] = { dirty: false, src, v: key === 'schools' ? Object.fromEntries(SUBJ.map(s => [s, src[s].join('\n')])) : JSON.parse(JSON.stringify(src)) });
}
const saveBar = (d, t) => `<div class="ptb"><p class="err" data-err role="alert"></p><span data-state role="status" class="${d.dirty ? 'dirty' : 'muted'}">${d.dirty ? '저장하지 않은 변경이 있어요' : ''}</span><button class="btn pri" type="button" data-save>${t}</button></div>`;
function vSheets(site) {
  const list = sheetsOf(site), d = textDraft('schools', site), sr = x => `<span class="sr"> (${esc(sheetName(x.v))})</span>`;
  return `<section class="panel" id="sheets"><h2>내신 분석지</h2><p class="hint" style="margin:-6px 0 12px">${NEXT_DAY} 시험 문제나 교과서 지문은 그대로 옮기지 말고, 분석한 내용만 적어 주세요.</p>
    <div class="row" style="margin-bottom:12px"><a class="btn pri" href="${esc(contentHref({ site, tab: 'sheets', edit: 'new' }))}">새 분석지 쓰기</a><span class="muted" role="status">분석지 ${list.length}개</span></div>
    <ul class="plist">${list.map(x => `<li><span class="muted nw">${esc(x.v.date)}</span><span class="pt">${esc(sheetName(x.v))}<br><small class="muted">${esc(x.v.exam)}</small></span>${x.v.show ? '' : '<span class="pill">숨김</span>'}
      <span class="row"><a class="btn sm" href="${esc(contentHref({ site, tab: 'sheets', edit: x.id }))}">고치기${sr(x)}</a><a class="btn sm" href="${esc(contentHref({ site, tab: 'sheets', edit: 'new', copy: x.id }))}">복사해서 새로 쓰기${sr(x)}</a><button class="btn sm" type="button" data-sact="show" data-id="${esc(x.id)}">${x.v.show ? '숨기기' : '보이기'}${sr(x)}</button>${x.own ? `<button class="btn sm" type="button" data-sact="del" data-id="${esc(x.id)}">지우기${sr(x)}</button>` : ''}</span></li>`).join('')}</ul>
    <p class="err" id="sheeterr" role="alert"></p></section>
  <section class="panel" id="schools"><h2>학교 목록</h2><p class="hint" id="schhelp" style="margin:-6px 0 12px">한 줄에 한 학교씩, '대평중'·'수원여고'처럼 줄여서 적어 주세요. 적은 차례대로 보이고, 중학교와 고등학교는 저절로 나뉘어요. 분석지가 있는 학교는 목록에서 빼도 계속 보여요. ${NEXT_DAY}</p>
    <div class="form">${SUBJ.map(s => `<label class="f">${s}<textarea data-v="${s}" rows="12" aria-describedby="schhelp">${esc(d.v[s])}</textarea></label>`).join('')}</div>
    ${saveBar(d, '학교 목록 저장')}</section>`;
}
function vLessons(site) {
  const d = textDraft('lessons', site), F = [['goal', '학습 목표', 300, 3], ['book', '교재 구성', 400, 5], ['way', '수업 및 관리 방식', 800, 7]];
  return `<section class="panel" id="lessons"><h2>학년별 수업</h2><p class="hint" style="margin:-6px 0 12px">${STAR_HELP} 줄을 바꾸면 사이트에서도 바뀌어요. ${NEXT_DAY}</p>
    ${SUBJ.map(s => STEP.map((t, i) => `<details class="fd" data-d="${s}${i}" ${S.openD[s + i] ? 'open' : ''}><summary>${t} ${s}</summary><div class="form1">${F.map(([k, n, max, rows]) => `<label class="f">${n}<textarea data-v="${s}.${i}.${k}" rows="${rows}" maxlength="${max}">${esc(d.v[s][i][k])}</textarea></label>`).join('')}</div></details>`).join('')).join('')}
    ${saveBar(d, '저장하기')}</section>`;
}

function sheetDraft(site) {
  const id = qs().get('edit'), copy = qs().get('copy') || '', key = id + (copy ? ':' + copy : ''), d = S.sheetDraft;
  if (d && d.site === site && d.key === key) return d;
  const src = sheetsOf(site).find(x => x.id === (copy || id));
  if (!src && (id !== 'new' || copy)) return null;
  const f = sheetForm(src ? src.v : { subject: '영어', grade: '1학년', term: +today().slice(5, 7) > 2 && +today().slice(5, 7) < 9 ? '1학기' : '2학기', level: '중' });
  if (id === 'new') { f.date = today(); f.show = true; }
  let saved = null;
  try { saved = JSON.parse(LS.get(draftKey(site, 'sheet:' + key)) || 'null'); } catch (_) { /* 깨진 임시 글은 무시 */ }
  return (S.sheetDraft = { site, key, id: id === 'new' ? '' : id, f, dirty: false, saved: saved && saved.f ? saved : null });
}
function vSheetEdit(d) {
  const f = d.f, val = p => esc(p.split('.').reduce((a, k) => a[k], f));
  const inp = (p, t, max, ph = '', more = '') => `<label class="f">${t}<input type="text" data-v="${p}" value="${val(p)}" maxlength="${max}" placeholder="${esc(ph)}" ${more}></label>`;
  const area = (p, t, rows, ph = '', max = 2000) => `<label class="f">${t}<textarea data-v="${p}" rows="${rows}" maxlength="${max}" placeholder="${esc(ph)}">${val(p)}</textarea></label>`;
  const pick = (p, t, all) => `<label class="f">${t}<select data-v="${p}">${all.map(x => `<option ${f[p] === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`;
  const when = d.saved && new Date(d.saved.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const group = (k, help, body) => { const [t, max] = SHEET_GROUPS[k], n = f[k].length; return `<details class="fd" data-d="${k}" ${S.openD[k] ? 'open' : ''}><summary>${t} <span class="muted">${n ? n + '개' : '없음'}</span></summary><p class="hint" style="margin:0 0 10px">${help}</p>
    ${f[k].map((_, i) => `<fieldset class="store"><legend>${i + 1}번째 ${t}</legend><div class="form1">${body(`${k}.${i}.`)}</div><div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn sm" type="button" data-gdel="${k}.${i}" aria-label="${i + 1}번째 ${t} 빼기">빼기</button></div></fieldset>`).join('')}
    <button class="btn" type="button" data-gadd="${k}" ${n >= max ? 'disabled' : ''}>+ ${t} 추가</button></details>`; };
  return `<div class="top"><div><h1>${d.id ? '분석지 고치기' : '새 분석지 쓰기'}</h1><p class="hint">목록 칸은 한 줄에 하나씩 적어 주세요. ${STAR_HELP} 시험 문제나 교과서 지문은 그대로 옮기지 말고, 분석한 내용만 적어 주세요.</p></div><div class="row"><button class="btn" type="button" id="sheetcancel">목록으로</button></div></div>
  <section class="panel" id="sheetedit">
  ${d.saved ? `<div class="ok row" style="margin-bottom:14px">이 기기에 저장하지 않고 남은 글이 있어요(${esc(when)}).<button class="btn sm" type="button" data-draft="load">이어 쓰기</button><button class="btn sm" type="button" data-draft="drop">버리기</button></div>` : ''}
  <h2>기본 정보</h2>
  <div class="form">${pick('subject', '과목', SUBJ)}${inp('school', '학교 (줄인 이름)', 12, '예: 대평중', 'list="schs"')}${pick('grade', '학년', ['1학년', '2학년', '3학년'])}${pick('term', '학기', ['1학기', '2학기'])}${inp('exam', '시험 이름', 40, '예: 2026학년도 2학기 정기시험')}${pick('level', '난이도', LEVELS)}
    <label class="f">총 문항<input type="number" data-v="total" value="${val('total')}" min="1" max="200" inputmode="numeric"></label>${inp('essay0', '서논술형 (없으면 비우기)', 20, '예: 2문항 20점')}${inp('essay1', '서논술형 덧붙이는 말', 20, '예: 소문항까지 5문항')}</div>
  <datalist id="schs">${[...new Set(SUBJ.flatMap(s => contentVal(d.site, 'schools')[s]))].map(n => `<option value="${esc(n)}">`).join('')}</datalist>
  <div class="form1" style="margin-top:12px">${area('review', '담당 강사의 한줄평', 4, '', 600)}${area('brief', '학교 찾기 칸에 보일 짧은 소개 (비우면 한줄평)', 2, '', 300)}</div>
  <h2 style="margin-top:24px">문항 구성</h2><p class="hint" style="margin:-6px 0 10px">한 줄에 '이름 숫자'로 적어 주세요. 두 칸 모두 더한 수가 총 문항과 같아야 해요.</p>
  <div class="form">${['source', 'area'].map(k => `<div class="form1" style="align-content:start">${area(k, SHEET_PAIRS[k][0], 6, k === 'source' ? '교과서 18\n부록 학습지 4' : '*본문* 9\n대화문 3\n어법 2')}<small data-sum="${k}" role="status"></small></div>`).join('')}</div>
  <div class="form1" style="margin-top:12px">${inp('headline', "문항 구성 제목 (비우면 '22문항 중 9문항이 본문에서 나왔습니다'처럼 저절로)", 60)}</div>
  <h2 style="margin-top:24px">출제 내용</h2>
  <div class="form">${['range', 'grammar', 'types', 'skills'].map(k => area(k, SHEET_LINES[k][0], 5)).join('')}</div>
  <h2 style="margin-top:24px">더 넣을 내용 <span class="muted" style="font-size:14px;font-weight:500">비워 두면 사이트에서 그 칸이 빠져요</span></h2>
  <details class="fd" data-d="order" ${S.openD.order ? 'open' : ''}><summary>풀이순서·자주 하는 실수 <span class="muted">${f.order.trim() || f.mistakes.trim() ? '있음' : '없음'}</span></summary><div class="form">${['order', 'mistakes'].map(k => area(k, SHEET_LINES[k][0], 5)).join('')}</div></details>
  ${group('items', '시험 문제는 그대로 옮기지 말고 어떤 문제였는지 설명해 주세요.', p => `<div class="form">${inp(p + 'no', '문항 번호', 12, '예: 10번')}${inp(p + 'pt', '배점 (비워도 됨)', 12, '예: 5점')}</div>${inp(p + 'title', '제목', 60, '예: 본문 내용과 맞는 문장을 모두 고르기')}${area(p + 'about', '어떤 문제였나', 3, '', 400)}${area(p + 'answer', '해설', 4, '', 1000)}${area(p + 'note', '강사의 코멘트', 4, '', 1000)}`)}
  ${group('solutions', "질문 하나에 단계와 설명을 적어요. 단계는 한 줄에 '이름: 설명'으로 적어 주세요.", p => `${inp(p + 'q', '질문', 60)}${area(p + 'steps', '단계', 4, '본문 익히기: 해석과 어휘 정리', 800)}${area(p + 'text', '설명 (줄을 바꾸면 문단이 나뉘어요)', 5, '', 1500)}`)}
  ${group('program', '다음 시험 준비 안내에 나오는 칸이에요.', p => `${inp(p + 'title', '제목', 40)}${area(p + 'lines', '내용 (한 줄에 하나씩)', 4)}`)}
  <div class="ptb"><p class="err" data-err role="alert"></p><label class="row"><input type="checkbox" data-v="show" ${f.show ? 'checked' : ''}> 사이트에 보이기</label><span class="muted" data-state role="status"></span><button class="btn pri" type="button" data-save>저장하기</button></div></section>`;
}

function bindContent() {
  const site = contentSite(), re = $('#basere');
  if (re) { re.addEventListener('click', () => { delete S.base[site]; render(); }); return; }
  ['notices', 'posters'].forEach(bindList);
  $$('details[data-d]').forEach(x => x.addEventListener('toggle', () => { S.openD[x.dataset.d] = x.open; })); // 다시 그려도 펼친 칸은 그대로
  bindText('schools', site, v => {
    const out = Object.fromEntries(SUBJ.map(s => [s, linesOf(v[s])]));
    for (const s of SUBJ) {
      const a = out[s], bad = a.find((n, i) => !/^[가-힣0-9]{1,11}[중고]$/.test(n) || a.indexOf(n) !== i);
      if (!a.length || a.length > 40) return { bad: s, msg: `${s} 학교를 1곳에서 40곳 사이로 적어 주세요.` };
      if (bad) return { bad: s, msg: a.indexOf(bad) !== a.lastIndexOf(bad) ? `${s}에 '${bad}'가 두 번 있어요.` : `${s}의 '${bad}'를 '대평중', '수원여고'처럼 중이나 고로 끝나게 적어 주세요.` };
    }
    return { val: out };
  });
  bindText('lessons', site, v => {
    for (const s of SUBJ) for (let i = 0; i < 3; i++) for (const k of ['goal', 'book', 'way']) if (!v[s][i][k].trim()) return { bad: `${s}.${i}.${k}`, msg: `${STEP[i]} ${s}의 빈칸을 채워 주세요.` };
    return { val: v };
  });
  bindSheetList(site);
  bindSheetEdit(site);
}
const putAt = (o, path, v) => { const k = path.split('.'), last = k.pop(); k.reduce((a, x) => a[x], o)[last] = v; };
const openTo = el => { if (!el) return; const x = el.closest('details'); if (x) x.open = true; el.focus(); };
function bindText(key, site, make) {
  const sec = $('#' + key); if (!sec) return;
  const d = S.drafts[key + ':' + site], err = t => { $('[data-err]', sec).textContent = t; };
  sec.addEventListener('input', e => {
    if (!e.target.dataset.v) return;
    putAt(d.v, e.target.dataset.v, e.target.value); d.dirty = true;
    const s = $('[data-state]', sec); s.textContent = '저장하지 않은 변경이 있어요'; s.className = 'dirty';
  });
  $('[data-save]', sec).addEventListener('click', async e => {
    const r = make(d.v);
    err(r.msg || '');
    if (r.msg) { openTo($(`[data-v="${r.bad}"]`, sec)); return; }
    try { await saving(e.currentTarget, () => saveContent(site, key, r.val)); d.dirty = false; toast('저장했어요', NEXT_DAY); render(); refresh(); }
    catch (er) { err(errMsg(er)); }
  });
}
function bindSheetList(site) {
  $$('[data-sact]').forEach(b => b.addEventListener('click', async () => {
    const x = sheetsOf(site).find(s => s.id === b.dataset.id), del = b.dataset.sact === 'del';
    if (!x || (del && !confirm(`'${sheetName(x.v)}' 분석지를 지울까요? 되돌릴 수 없고, 사이트에서도 다음 날 사라져요.`))) return;
    b.disabled = true;
    try {
      if (del) { await API.delContent(site, 'sheet:' + x.id); setContent(site, 'sheet:' + x.id); toast('지웠어요', NEXT_DAY); }
      else { await saveContent(site, 'sheet:' + x.id, { ...x.v, show: !x.v.show }); toast(x.v.show ? '숨겼어요' : '보이게 했어요', NEXT_DAY); }
      render(); refresh();
    } catch (er) { b.disabled = false; $('#sheeterr').textContent = errMsg(er); }
  }));
}
function bindSheetEdit(site) {
  const box = $('#sheetedit'), d = S.sheetDraft; if (!box || !d) return;
  const key = draftKey(site, 'sheet:' + d.key), err = t => { const m = $('#sheetedit [data-err]'); if (m) m.textContent = t; };
  const sums = () => ['source', 'area'].forEach(k => { const n = sumOf(d.f[k]), t = +d.f.total || 0, s = $(`[data-sum="${k}"]`, box); s.textContent = n ? `더하면 ${n}문항${t ? (n === t ? ' · 총 문항과 같아요' : ` · 총 문항 ${t}과 달라요`) : ''}` : ''; s.className = n && t && n !== t ? 'dirty' : 'muted'; });
  const mark = () => { d.dirty = true; if (!d.saved) LS.set(key, JSON.stringify({ f: d.f, at: Date.now() })); }; // 창이 닫혀도 이어 쓰게 이 기기에 둔다(남은 글을 고르기 전엔 덮어쓰지 않음)
  const leave = () => { S.sheetDraft = null; go('content', { site, tab: 'sheets' }); };
  sums();
  box.addEventListener('input', e => { const t = e.target; if (!t.dataset.v) return; putAt(d.f, t.dataset.v, t.type === 'checkbox' ? t.checked : t.value); mark(); sums(); });
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.gadd) { const k = b.dataset.gadd; d.f[k].push(SHEET_GROUPS[k][2]()); S.openD[k] = true; mark(); render(); $(`[data-v^="${k}.${d.f[k].length - 1}."]`).focus(); }
    else if (b.dataset.gdel) {
      const [k, i] = b.dataset.gdel.split('.');
      if (Object.values(d.f[k][i]).some(v => v.trim()) && !confirm(`${+i + 1}번째 ${SHEET_GROUPS[k][0]}을 뺄까요?`)) return;
      d.f[k].splice(+i, 1); mark(); render(); $(`[data-gadd="${k}"]`).focus();
    } else if (b.dataset.draft) {
      if (b.dataset.draft === 'load') { d.f = cleanForm(d.saved.f); d.dirty = true; } else LS.del(key);
      d.saved = null; render(); $('#sheetedit [data-v=school]').focus();
    }
  });
  const fail = (msg, path) => { err(msg); openTo($(`#sheetedit [data-v="${path}"]`) || $(`#sheetedit [data-gadd="${path.split('.')[0]}"]`)); };
  $('[data-save]', box).addEventListener('click', async e => {
    const bad = sheetCheck(d.f);
    if (bad) { fail(...bad); return; }
    err('');
    try {
      await saving(e.currentTarget, () => saveContent(site, 'sheet:' + (d.id || 'new'), sheetVal(d.f)));
      LS.del(key); toast('저장했어요', NEXT_DAY); leave(); refresh();
    } catch (er) {
      const x = SHEET_ERR[String(er.message).replace(/^c_/, '')];
      if (x) fail((x[2] ? `${er.i == null ? '' : er.i + 1 + '번째 '}` : '') + x[0], x[2] ? `${x[1]}.${er.i || 0}.${x[2]}` : x[1]); else err(errMsg(er));
    }
  });
  $('#sheetcancel').addEventListener('click', () => {
    if (d.dirty && !confirm('저장하지 않은 글은 지워져요. 목록으로 갈까요?')) return;
    if (!d.saved) LS.del(key);
    leave();
  });
}

/* ---------- 월간 리포트 ---------- */
function vReport() {
  const q = qs(), site = q.get('site') || (allIds().length === 1 ? allIds()[0] : S.site), t = today();
  if (!allIds().includes(site)) return vPick('report', '월간 리포트');
  const months = [...Array(6)].map((_, i) => addDays(t.slice(0, 8) + '01', -i * 28).slice(0, 7)).filter((m, i, a) => a.indexOf(m) === i);
  const m = q.get('m') || months[0], r = range(m), st = stats([site], r);
  const s = sites().find(x => x.id === site) || {}, fr = s.kind !== 'site';
  const src = {}; st.daily.forEach(x => Object.entries(x.src || {}).forEach(([k, v]) => { src[k] = (src[k] || 0) + v; }));
  const kw = {}; st.ads.forEach(a => { const o = kw[a.kw] || (kw[a.kw] = { kw: a.kw, clk: 0, cost: 0 }); o.clk += +a.clk || 0; o.cost += +a.cost || 0; });
  const top = Object.values(kw).map(o => ({ ...o, leads: st.list.filter(l => l.src === 'ad' && l.kw === o.kw).length })).sort((a, b) => b.cost - a.cost).slice(0, 5);
  const hrs = st.list.filter(l => l.contactedAt).map(l => (l.contactedAt - l.ts) / 36e5).sort((a, b) => a - b);
  const med = hrs.length ? hrs[Math.floor(hrs.length / 2)] : null, in24 = hrs.filter(h => h <= 24).length;
  const noteKey = `yj_note_${site}_${m}`;
  return `<div class="top no-print"><div><h1>월간 리포트</h1><p class="hint">한 달 기록을 한 장으로 모았어요. 개인정보는 들어 있지 않아요. 인쇄 창에서 'PDF로 저장'을 고르면 파일이 돼요.</p></div>
    <div class="row">${siteSelect('site', site, false)}<select name="m" aria-label="월">${months.map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${x.replace('-', '년 ')}월</option>`).join('')}</select><button class="btn pri" type="button" onclick="print()">인쇄 · PDF</button></div></div>
  <article class="report"><section class="panel">
    <p class="hint">${esc(s.industry || '')} ${fr ? '가맹 모집' : '홈페이지'} · ${r.from} ~ ${r.to}${r.to === t ? ' (오늘까지)' : ''}</p>
    <h1>${esc(s.name || site)} ${+m.slice(5)}월 ${fr ? '가맹 모집' : '홈페이지'} 리포트</h1>
    <div class="big">${(fr ? [['광고비', wonS(st.cost)], ['방문자', fmt(st.uv) + '명'], ['문의', st.leads + '건'], ['상담', st.talk + '건'], ['계약', st.contract + '건'], ['오픈', st.open + '건']] : [['방문자', fmt(st.uv) + '명'], ['페이지 조회', fmt(st.view) + '번'], ['문의', st.leads + '건'], ['전화 누름', fmt(st.call) + '번'], ['카톡 누름', fmt(st.kakao) + '번'], ['휴대폰 비율', pct(st.mobile, st.view)]]).map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>
    ${fr || st.list.length ? `<p>${st.cost ? `문의 1건당 광고비 <b>${st.adLeads ? won(st.cost / st.adLeads) : '-'}</b>, ` : ''}방문자 중 문의 비율 <b>${pct(st.leads, st.uv)}</b>, ${hrs.length ? `문의에 처음 연락하기까지 <b>${med.toFixed(1)}시간</b>(가운데 값), 24시간 안 연락 <b>${in24}/${hrs.length}건</b>.` : '연락한 기록은 아직 없어요.'}</p>` : ''}
  </section>
  <section class="panel"><h2>하루 방문자</h2>${chart('line', r.days, perDay(st, r, 'uv'), '방문자', '명')}</section>
  <div class="${top.length ? 'grid2' : ''}">
    <section class="panel"><h2>어디서 왔나</h2>${hbars(Object.keys(SRC).filter(k => src[k]).sort((a, b) => src[b] - src[a]).map(k => ({ label: SRC[k], v: src[k], note: `문의 ${st.list.filter(l => l.src === k).length}건` })))}</section>
    ${!top.length ? '' : `<section class="panel"><h2>광고비가 많이 든 키워드</h2><table><thead><tr><th>키워드</th><th class="n">클릭</th><th class="n">광고비</th><th class="n">문의</th></tr></thead><tbody>${top.map(o => `<tr><td>${esc(o.kw)}</td><td class="n">${fmt(o.clk)}</td><td class="n">${won(o.cost)}</td><td class="n">${o.leads}</td></tr>`).join('')}</tbody></table></section>`}
  </div>
  <section class="panel"><h2>다음 달 계획과 확인 요청</h2><div class="note-edit" role="textbox" aria-multiline="true" contenteditable="true" data-note="${esc(noteKey)}" data-ph="${fr ? '여기를 눌러 적으세요. 예: 문의 없는 키워드 2개 중지, 블로그 글 4편' : '여기를 눌러 적으세요. 예: 소식 글 4편, 메뉴 사진 교체, 영업시간 확인'}" aria-label="다음 달 계획 적기">${esc(LS.get(noteKey) || '')}</div>
  <p class="hint">${fr ? '숫자는 사이트 방문 기록, 네이버 광고 보고서, 본사가 알려 준 상담 결과를 합친 것입니다. 계약 수는 이 달에 들어온 문의 기준입니다.' : '숫자는 사이트 방문 기록으로 셌습니다. 같은 사람이 하루에 여러 번 와도 방문자 1명입니다.'}</p></section></article>`;
}
function bindReport() {
  $$('.top select').forEach(sel => sel.addEventListener('change', () => setQ({ [sel.name]: sel.value })));
  const n = $('[data-note]'); if (n) n.addEventListener('input', () => LS.set(n.dataset.note, n.innerText.slice(0, 2000)));
}

/* ---------- 설정 ---------- */
// 처리방침에 12-21 알리고 7일 뒤(12-28)부터 알림 메일 칸을 보인다
const mailOn = () => Date.now() >= Date.parse('2026-12-28T00:00:00+09:00');
const MAIL_RE = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;
function vSettings() {
  const me = API.me() || {}, perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const live = API.isLive(), own = me.role === 'owner';
  return `<div class="top"><div><h1>내 설정</h1>${live ? `<p class="hint">${esc(me.name)} · 아이디 ${esc(me.id)} · ${own ? '최고 관리자' : esc(me.sites.map(siteName).join(', ') || '볼 업체 없음')}</p>` : ''}</div>${live ? '<button class="btn" type="button" id="slogout">로그아웃</button>' : ''}</div>
  ${live ? '' : `<section class="panel"><h2>예시 화면</h2><p class="hint" style="margin:-6px 0 12px">가상 업체로 만든 예시예요. 실제 문의는 로그인해야 보여요.</p><button class="btn pri" type="button" id="todemo">로그인 화면으로</button></section>`}
  <section class="panel"><h2>새 문의 알림</h2>
    ${live && !own && mailOn() ? `<form id="mailf" style="margin:0 0 18px"><label class="f" for="mailto">알림 받을 메일</label><div class="row" style="margin-top:4px"><input type="email" id="mailto" name="email" autocomplete="email" maxlength="100" value="${esc(me.email || '')}"><button class="btn pri">저장하기</button></div><p class="hint">새 문의가 오면 이 주소로 메일을 보내요. 비우면 보내지 않아요.</p><p class="err" id="mailerr" role="alert"></p></form>` : ''}
    <div class="row"><button class="btn" type="button" id="perm" ${perm !== 'default' ? 'disabled' : ''}>${perm === 'granted' ? '화면 알림 켜짐' : perm === 'denied' ? '화면 알림이 막혀 있어요 (브라우저 설정에서 허용)' : perm === 'unsupported' ? '이 브라우저는 화면 알림을 쓸 수 없어요' : '화면 알림 켜기'}</button>
    <label class="row"><input type="checkbox" id="sound" ${LS.get('yj_sound') === '1' ? 'checked' : ''}> 알림 소리</label><button class="btn" type="button" id="testnoti">알림 시험</button></div><p class="hint">화면 알림은 이 화면을 열어 둔 동안만 떠요. ${own || !live ? '메일 알림은 화면을 닫아도 와요.' : ''}</p></section>
  ${live ? `<section class="panel"><h2>비밀번호</h2><details class="more" style="margin:0" ${S.openD.pw ? 'open' : ''} data-keep="pw"><summary class="btn sm">비밀번호 바꾸기</summary><form id="pwf" style="margin-top:14px;max-width:420px">${pwFields('지금 비밀번호')}<button class="btn pri">저장하기</button></form>
    ${own ? '<p class="hint" style="margin-top:14px">대표 비밀번호를 잊으면 어드민 주소 끝에 <b>#boot</b>를 붙여 열고, ADMIN_KEY로 다시 정해요.</p>' : ''}</details></section>` : ''}
  <section class="panel"><h2>개인정보 보관</h2><p style="margin:0">문의는 <b>${S.data ? S.data.retention : 365}일</b> 동안 보관하고, 지나면 이름·연락처·메모를 자동으로 지워요. 계약한 문의는 더 오래 남아요.</p></section>
  ${live ? '' : `<section class="panel"><h2>예시 데이터</h2><p class="hint" style="margin:-6px 0 12px">가상 업체 7곳의 기록이에요. 시안 페이지에서 남긴 문의도 여기에 들어와요.</p><button class="btn" type="button" id="reseed">예시 데이터 다시 만들기</button></section>`}`;
}
function bindSettings() {
  const pf = $('#pwf'); if (pf) bindPw(pf, () => toast('비밀번호를 바꿨어요', '다음 로그인부터 새 비밀번호를 쓰세요.'));
  const mf = $('#mailf'); if (mf) mf.addEventListener('submit', async e => {
    e.preventDefault();
    const v = mf.email.value.trim(), er = $('#mailerr');
    if (v && !MAIL_RE.test(v)) { er.textContent = ERR.email; return; }
    try { await API.setEmail(v); er.textContent = ''; toast('알림 메일을 저장했어요', v || '메일 알림을 받지 않아요'); } catch (x) { er.textContent = errMsg(x); }
  });
  const so = $('#slogout'); if (so) so.addEventListener('click', logout);
  const td = $('#todemo'); if (td) td.addEventListener('click', async () => { API.setDemo(false); await refresh(true); });
  const p = $('#perm'); if (p) p.addEventListener('click', () => Notification.requestPermission().then(render));
  $('#sound').addEventListener('change', e => LS.set('yj_sound', e.target.checked ? '1' : '0'));
  $('#testnoti').addEventListener('click', () => notify({ id: 'test', site: allIds()[0] || '', name: '홍길동', src: 'ad', kw: '시험 알림' }));
  const rs = $('#reseed'); if (rs) rs.addEventListener('click', async () => { if (!confirm('예시 데이터를 지우고 새로 만들까요? 시안에서 남긴 시험 문의도 지워집니다.')) return; API.resetDemo(); LS.set(seenKey(), '[]'); await refresh(true); toast('예시 데이터를 새로 만들었어요', ''); });
}

/* ---------- 로그인·가입 신청·최고 관리자 설정 ---------- */
const PW_HINT = '<small class="muted">8자 이상, 영문과 숫자를 함께</small>';
const uidField = auto => `<label class="f">아이디<input type="text" name="uid" autocomplete="username" required maxlength="20" autocapitalize="none" spellcheck="false">${auto ? '<small class="muted">영문 소문자·숫자·_ 로 4~20자</small>' : ''}</label>`;
const newPwFields = label => `<label class="f">${label}<input type="password" name="pw" autocomplete="new-password" required minlength="8" maxlength="64">${PW_HINT}</label>
  <label class="f">${label} 확인<input type="password" name="pw2" autocomplete="new-password" required></label>`;
const pwFields = oldLabel => `<div class="form1"><label class="f">${oldLabel}<input type="password" name="old" autocomplete="current-password" required></label>${newPwFields('새 비밀번호')}</div><p class="err" role="alert"></p>`;
function bindPw(f, done) {
  f.addEventListener('submit', async e => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(f)), err = $('.err', f);
    if (!pwValid(d.pw, (API.me() || {}).id)) { err.textContent = ERR.pw; return; }
    if (d.pw !== d.pw2) { err.textContent = '새 비밀번호 확인이 달라요.'; return; }
    if (d.pw === d.old) { err.textContent = '지금 비밀번호와 다른 비밀번호를 정해 주세요.'; return; }
    try { await API.changePw(d.old, d.pw); f.reset(); err.textContent = ''; done(); } catch (x) { err.textContent = errMsg(x); }
  });
}
async function logout() { await API.logout(); S.data = null; S.drafts = {}; S.gate = 'login'; S.gateOk = ''; S.err = ''; render(); }

function vGate(msg) {
  const m = S.gate, tab = k => `<button class="btn sm" type="button" data-gate="${k}" aria-pressed="${m === k}">${k === 'login' ? '로그인' : '가입 신청'}</button>`;
  const body = m === 'signup' ? `<h1>가입 신청</h1><p class="hint">업체 대표님용이에요. 신청하면 담당자가 확인하고 승인해 드려요. 승인 전에는 로그인할 수 없어요.</p>
    <div class="form1">${uidField(true)}${newPwFields('비밀번호')}
    <label class="f">이름<input type="text" name="name" autocomplete="name" required maxlength="30"></label>
    <label class="f">연락처<input type="tel" name="phone" autocomplete="tel" required placeholder="010-0000-0000"></label>
    ${mailOn() ? '<label class="f">알림 받을 메일<input type="email" name="email" autocomplete="email" required maxlength="100" placeholder="새 문의 알림을 받을 주소"></label>' : ''}
    <label class="f">업체 이름<input type="text" name="brand" autocomplete="organization" required maxlength="40"></label>
    <input type="text" name="hp" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true"></div>`
    : m === 'boot' ? `<h1>최고 관리자 설정</h1><p class="hint">처음 한 번 대표 계정을 만들 때, 또는 대표 비밀번호를 잊었을 때 다시 정하는 곳이에요. ADMIN_KEY는 구글 앱스 스크립트의 프로젝트 설정 → 스크립트 속성에 있어요.</p>
    <div class="form1"><label class="f">ADMIN_KEY<input type="password" name="key" autocomplete="off" required></label>${uidField(true)}${newPwFields('새 비밀번호')}
    <label class="f">이름<input type="text" name="name" maxlength="30" placeholder="대표"></label></div>`
    : `<h1>로그인</h1>
    <div class="form1">${uidField(false)}<label class="f">비밀번호<input type="password" name="pw" autocomplete="current-password" required maxlength="64"></label><label class="row"><input type="checkbox" name="keep"> 이 기기에서 로그인 유지</label><p class="hint" style="margin:-6px 0 0">내 휴대폰이나 컴퓨터에서만 켜세요. 6시간 동안 쓰지 않으면 풀려요.</p></div>`;
  const btn = { login: '로그인', signup: '가입 신청 보내기', boot: '저장하기' }[m];
  return `<div class="gate"><form class="panel" id="gatef" data-mode="${m}">${m === 'boot' ? '' : `<div class="row" role="group" aria-label="로그인 또는 가입 신청" style="margin-bottom:16px">${tab('login')}${tab('signup')}</div>`}${body}
    <p class="err" role="alert">${esc(msg || '')}</p>${S.gateOk ? `<p class="ok" role="status">${esc(S.gateOk)}</p>` : ''}
    <div class="row"><button class="btn pri">${btn}</button>${m === 'login' ? '<button class="btn" type="button" id="gdemo">예시 화면 보기</button>' : '<button class="btn" type="button" data-gate="login">로그인으로 돌아가기</button>'}</div></form></div>`;
}
function bindGate() {
  const f = $('#gatef'), err = $('.err', f), m = f.dataset.mode;
  const unboot = () => { if (location.hash === '#boot') history.replaceState(null, '', location.pathname + location.search); };
  $$('[data-gate]').forEach(b => b.addEventListener('click', () => { S.gate = b.dataset.gate; if (S.gate !== 'boot') unboot(); S.err = ''; S.gateOk = ''; render(); }));
  const dm = $('#gdemo'); if (dm) dm.addEventListener('click', async () => { API.setDemo(true); S.err = ''; S.gateOk = ''; await refresh(true); });
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f)), btn = $('button.pri', f);
    d.uid = String(d.uid || '').trim().toLowerCase();
    if (m !== 'login') {
      if (!/^[a-z0-9_]{4,20}$/.test(d.uid)) { err.textContent = ERR.uid; return; }
      if (!pwValid(d.pw, d.uid)) { err.textContent = ERR.pw; return; }
      if (d.pw !== d.pw2) { err.textContent = '비밀번호 확인이 달라요.'; return; }
    }
    if (m === 'signup' && !/^0\d{8,10}$/.test(d.phone.replace(/\D/g, ''))) { err.textContent = '연락처를 확인해 주세요.'; return; }
    if (m === 'signup' && mailOn() && !MAIL_RE.test(String(d.email || '').trim())) { err.textContent = ERR.email; return; }
    btn.disabled = true; err.textContent = '';
    try {
      if (m === 'login') { btn.textContent = '로그인하는 중…'; await API.login(d.uid, d.pw, !!d.keep); if (S.who && S.who !== (API.me() || {}).id) Object.assign(S, { drafts: {}, memoDraft: {}, memoFail: {}, reply: {}, postDraft: null, sheetDraft: null, classDraft: null }); S.err = ''; S.gateOk = ''; await refresh(true); return; }
      if (m === 'signup') await API.signup({ uid: d.uid, pw: d.pw, name: d.name, phone: d.phone, brand: d.brand, email: String(d.email || '').trim(), hp: d.hp });
      else await API.bootstrap({ key: d.key, uid: d.uid, pw: d.pw, name: d.name });
      S.gate = 'login'; unboot(); S.gateOk = m === 'signup' ? '가입 신청을 보냈어요. 승인되면 로그인할 수 있어요.' : '저장했어요. 방금 정한 아이디로 로그인하세요.'; render();
    } catch (x) { err.textContent = errMsg(x); btn.disabled = false; if (m === 'login') btn.textContent = '로그인'; }
  });
}
// 임시 비밀번호로 들어왔을 때: 새 비밀번호를 정해야 다른 화면이 열린다
function vTemp() {
  return `<div class="gate"><form class="panel" id="tempf"><h1>새 비밀번호 정하기</h1><p class="hint">임시 비밀번호로 로그인했어요. 앞으로 쓸 비밀번호를 정해 주세요.</p>
  ${pwFields('임시 비밀번호')}<div class="row"><button class="btn pri">저장하고 시작하기</button><button class="btn" type="button" id="tlogout">로그아웃</button></div></form></div>`;
}
function bindTemp() {
  bindPw($('#tempf'), () => { toast('새 비밀번호를 저장했어요', ''); refresh(true); });
  $('#tlogout').addEventListener('click', logout);
}

/* ---------- 계정 (최고 관리자만) ---------- */
const USER_ST = { pending: '승인 대기', active: '사용 중', blocked: '정지' };
function vUsers() {
  const U = S.data.users || [], id = qs().get('id'), u = U.find(x => x.id === id), order = { pending: 0, active: 1, blocked: 2 };
  const list = U.slice().sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3) || b.created - a.created);
  if (u) return `<p class="back"><a href="#users">← 계정 목록</a></p>${userForm(u)}`;
  return `<div class="top"><div><h1>업체 계정</h1><p class="hint">업체 대표님이 로그인 화면에서 가입 신청을 하면 여기에 '승인 대기'로 들어와요. 눌러서 볼 업체를 고르고 승인하세요.</p></div></div>
  <section class="panel"><div class="tw"><table><thead><tr><th>상태</th><th>아이디</th><th>이름</th><th>업체 이름</th><th>연락처</th><th>볼 업체</th><th>가입일</th><th>최근 로그인</th></tr></thead><tbody>
  ${list.map(x => `<tr class="click ${x.id === id ? 'sel' : ''}" data-href="#users?id=${esc(x.id)}" tabindex="0"><td><span class="pill ${x.status === 'pending' ? 'new' : ''}">${USER_ST[x.status] || esc(x.status)}</span></td><td><b>${esc(x.id)}</b>${x.role === 'owner' ? ' <span class="pill">최고 관리자</span>' : ''}</td><td>${esc(x.name)}</td><td>${esc(x.brand || '-')}</td><td>${esc(telFmt(x.phone) || '-')}</td><td>${x.role === 'owner' ? '전체' : esc(x.sites.map(siteName).join(', ') || '-')}</td><td class="muted">${x.created ? md(kday(x.created)) : '-'}</td><td class="muted">${x.lastLogin ? when(x.lastLogin) : '-'}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">아직 계정이 없어요.</td></tr>'}
  </tbody></table></div></section>`;
}
function userForm(u) {
  const mine = u.id === (API.me() || {}).id, pend = u.status === 'pending';
  return `<form class="panel" id="userf"><h1>${esc(u.name)} <span class="muted">${esc(u.id)}</span></h1>
  <p class="hint" style="margin:4px 0 16px">연락처 ${esc(telFmt(u.phone) || '-')} · 업체 이름 ${esc(u.brand || '-')} · 가입 ${u.created ? esc(fullTime(u.created)) : '-'}${u.temp ? ' · 임시 비밀번호 상태' : ''}</p>
  <div class="form">
    <label class="f">상태<select name="status" ${mine ? 'disabled' : ''}>${Object.entries(USER_ST).map(([k, v]) => `<option value="${k}" ${u.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="f">권한<select name="role" ${mine ? 'disabled' : ''}><option value="client" ${u.role === 'client' ? 'selected' : ''}>업체 계정 (고른 업체만)</option><option value="owner" ${u.role === 'owner' ? 'selected' : ''}>최고 관리자 (전체)</option></select></label>
    <label class="f">메모<input type="text" name="memo" maxlength="500" value="${esc(u.memo)}"></label>
    ${u.role !== 'owner' && (mailOn() || u.email) ? `<label class="f">알림 메일<input type="email" name="email" maxlength="100" value="${esc(u.email || '')}"></label>` : ''}
  </div>
  ${u.role === 'owner' ? '' : `<fieldset class="sites"><legend>볼 업체</legend>${sites().slice().sort(byName).map(s => `<label class="row"><input type="checkbox" name="sites" value="${esc(s.id)}" ${u.sites.includes(s.id) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('') || '<p class="muted">먼저 업체 메뉴에서 업체를 등록하세요.</p>'}</fieldset>`}
  <p class="err" id="usererr" role="alert"></p>
  ${S.tempPw && S.tempPw.id === u.id ? `<p class="ok" role="status">임시 비밀번호: <b>${esc(S.tempPw.t)}</b><br>이 메뉴를 떠나면 다시 볼 수 없어요. 업체 대표님께 전해 주세요. 로그인하면 새 비밀번호를 정하게 돼요.</p>` : ''}
  <div class="row">${pend ? '<button class="btn pri" name="approve" value="1">승인하기</button><button class="btn">저장만</button>' : '<button class="btn pri">저장하기</button>'}${mine ? '' : '<button class="btn" type="button" id="resetpw">임시 비밀번호 만들기</button>'}</div></form>`;
}
function bindUsers() {
  const f = $('#userf'); if (!f) return;
  const id = qs().get('id');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const d = new FormData(f), approve = !!(e.submitter && e.submitter.name === 'approve');
    const user = { id, sites: d.getAll('sites'), memo: d.get('memo') };
    if (d.has('status')) user.status = approve ? 'active' : d.get('status'); // 내 계정은 칸이 잠겨 있어 보내지 않는다
    if (d.has('role')) user.role = d.get('role');
    if (d.has('email')) { user.email = String(d.get('email')).trim(); if (user.email && !MAIL_RE.test(user.email)) { $('#usererr').textContent = ERR.email; return; } }
    if (user.role === 'client' && user.status === 'active' && !user.sites.length) { $('#usererr').textContent = '업체 계정은 볼 업체를 하나 이상 골라 주세요.'; return; }
    try {
      await API.setUser(user); toast(approve ? '승인했어요' : '저장했어요', id);
      const u = S.data.users.find(x => x.id === id);
      if (u) { Object.assign(u, user); if (u.status === 'active' && !u.approvedAt) u.approvedAt = Date.now(); }
      render(); refresh();
    } catch (x) { $('#usererr').textContent = errMsg(x); }
  });
  const rp = $('#resetpw');
  if (rp) rp.addEventListener('click', async () => {
    if (!confirm('임시 비밀번호를 새로 만들까요? 지금 쓰는 비밀번호는 바로 못 쓰게 돼요.')) return;
    try { S.tempPw = { id, t: await API.resetPw(id) }; const u = S.data.users.find(x => x.id === id); if (u) u.temp = true; render(); refresh(); } catch (x) { $('#usererr').textContent = errMsg(x); }
  });
}

/* ---------- 강의 (신청자 · 과제와 작품 · 강의 정보) ---------- */
const works = () => (S.data && S.data.works) || [];
const WORK_ST = { new: '확인 전', ok: '확인함', hide: '숨김' };
function vClass() { const t = qs().get('tab'); return t === 'works' ? vWorks() : t === 'info' ? vClassInfo() : vLeads('_class'); }
function bindClass() { const t = qs().get('tab'); return t === 'works' ? bindWorks() : t === 'info' ? bindClassInfo() : bindLeads('_class'); }
function vWorks() {
  const cur = qs().get('st') || 'all', list = works().filter(w => cur === 'all' || w.status === cur);
  const tabs = [['all', '전체'], ['new', '확인 전'], ['ok', '확인함'], ['hide', '숨김']].map(([k, t]) => `<a href="#class?tab=works&amp;st=${k}" ${k === cur ? 'aria-current="true"' : ''}>${t} <b>${k === 'all' ? works().length : works().filter(w => w.status === k).length}</b></a>`).join('');
  return `<div class="top"><div><h1>과제와 작품</h1><p class="hint">수강생이 올린 과제와 작품이에요. 공개에 동의한 것만, '확인함'으로 바꾸면 게시판에 보여요.</p></div></div>
  <nav class="seg" aria-label="확인 상태">${tabs}</nav><p class="err" id="workerr" role="alert"></p>
  ${list.map(w => `<article class="panel work" data-w="${esc(w.id)}"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(w.title)}</h2><span class="pill ${w.status === 'new' ? 'new' : w.status === 'ok' ? 'open' : ''}">${WORK_ST[w.status] || ''}</span></div>
    <p class="hint">${esc([w.kind, w.nick, w.biz].filter(Boolean).join(' · '))} · ${esc(fullTime(w.ts))} · ${w.open ? '공개 동의함' : '<b>강사만 보기</b>'}</p>
    ${w.photo ? `<a href="${esc(bigPhoto(w.photo))}" target="_blank" rel="noopener"><img src="${esc(photoUrl(w.photo))}" alt="${esc(w.title)} 화면" loading="lazy" style="display:block;max-width:min(100%,320px);margin:12px 0;border:1px solid var(--line);border-radius:8px"></a>` : ''}
    ${w.url ? `<p style="overflow-wrap:anywhere"><a href="${esc(w.url)}" target="_blank" rel="noopener nofollow">${esc(w.url)}</a></p>` : ''}
    ${w.body ? `<p style="white-space:pre-wrap">${esc(w.body)}</p>` : ''}
    <label class="f">강사 답글 <span class="muted" style="font-weight:500">올린 사람에게만 보여요</span><textarea data-reply maxlength="1000">${esc((S.reply || {})[w.id] ?? w.reply)}</textarea></label>
    <div class="row" style="margin-top:10px"><button class="btn pri" type="button" data-wact="reply">${w.status === 'new' ? '확인하고 답글 저장' : '답글 저장'}</button>${w.status === 'new' ? '' : `<button class="btn" type="button" data-wact="${w.status === 'ok' ? 'hide' : 'ok'}">${w.status === 'ok' ? '숨기기' : '다시 보이기'}</button>`}<button class="btn" type="button" data-wact="del">지우기</button></div></article>`).join('') || '<section class="panel muted">아직 올라온 과제가 없어요. 수강생에게 수강 코드와 게시판 주소를 보내 주세요.</section>'}`;
}
function bindWorks() {
  S.reply = S.reply || {};
  $$('[data-w]').forEach(box => {
    const w = works().find(x => x.id === box.dataset.w), ta = $('[data-reply]', box);
    ta.addEventListener('input', () => { S.reply[w.id] = ta.value; });
    $$('[data-wact]', box).forEach(b => b.addEventListener('click', async () => {
      const a = b.dataset.wact;
      if (a === 'del' && !confirm(`'${w.title}'을(를) 지울까요? 사진까지 지워지고 되돌릴 수 없어요.`)) return;
      try {
        await saving(b, async () => {
          if (a === 'del') { await API.dropWork(w.id); S.data.works = works().filter(x => x !== w); }
          else { const patch = a === 'reply' ? { reply: ta.value, ...(w.status === 'new' ? { status: 'ok' } : {}) } : { status: a }; await API.setWork(w.id, patch); Object.assign(w, patch); if (a === 'reply') delete S.reply[w.id]; }
        });
        pullNo++; toast(a === 'del' ? '지웠어요' : '저장했어요', a === 'reply' && w.open ? '게시판에는 5분 안에 보여요.' : ''); render();
      } catch (e) { $('#workerr').textContent = errMsg(e); }
    }));
  });
}
const classInfo = () => Object.assign({ state: 'ready', rounds: [], price: '', priceNote: '', by: '', note: '', refund: '', code: '', tasks: [] }, ((S.data.contents || []).find(c => c.site === '_class' && c.key === 'class') || {}).val);
function vClassInfo() {
  const d = S.classDraft = S.classDraft || JSON.parse(JSON.stringify(classInfo()));
  const f = (k, t, ph, hint = '') => `<label class="f">${t}<input type="text" name="${k}" value="${esc(d[k])}" placeholder="${esc(ph)}" maxlength="120">${hint ? `<small class="muted">${hint}</small>` : ''}</label>`;
  return `<div class="top"><div><h1>강의 정보</h1><p class="hint">저장하면 강의 소개와 신청 쪽에 5분 안에 보여요. 비워 둔 칸은 사이트에 '정해지면 안내'로 나와요.</p></div></div>
  <form class="panel" id="classform" novalidate>
    <label class="f">모집 상태<select name="state">${[['ready', '준비 중 (개강 안내 신청만)'], ['open', '모집 중'], ['closed', '마감 (다음 기수 안내 신청만)']].map(([k, t]) => `<option value="${k}" ${k === d.state ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <h2 style="margin:20px 0 8px">회차</h2>
    ${d.rounds.map((r, i) => `<fieldset class="row" data-r="${i}" style="border:1px solid var(--line);border-radius:10px;padding:12px;margin:0 0 10px;align-items:flex-end"><legend class="sr">${i + 1}번째 회차</legend>
      ${[['name', '이름', '1기', 30], ['when', '일정', '예: 1월 23일(토) 오후 2시~6시', 80], ['place', '장소', '예: 천안 불당동', 60], ['seats', '정원', '8', 4]].map(([k, t, ph, n]) => `<label class="f" style="flex:1 1 ${k === 'when' ? 240 : 110}px">${t}<input type="text" data-rf="${k}" value="${esc(r[k] || '')}" placeholder="${ph}" maxlength="${n}"></label>`).join('')}
      <label class="row"><input type="checkbox" data-rf="full" ${r.full ? 'checked' : ''}> 마감</label><button class="btn sm" type="button" data-rdel="${i}">빼기</button></fieldset>`).join('')}
    ${d.rounds.length < 6 ? '<button class="btn" type="button" id="radd">+ 회차 더하기</button>' : ''}
    <div class="grid2" style="margin-top:20px">${f('price', '수강료', '예: 330,000원 (부가세 포함)')}<label class="f">신청 마감일<input type="date" name="by" value="${esc(d.by)}"></label></div>
    <div style="margin-top:14px">${f('code', '수강 코드', '영문·숫자 6자 이상', '등록한 수강생에게만 알려 주세요. 이 코드가 있어야 과제를 올릴 수 있어요.')}</div>
    <details class="more" style="margin-top:16px"><summary class="btn sm">환불 규정·과제 이름·안내 더 보기</summary><div style="display:grid;gap:14px;margin-top:12px">
      <label class="f">과제 이름 (한 줄에 하나)<textarea name="tasks" placeholder="1과제 가게 소개 정리&#10;2과제 첫 화면 만들기">${esc(d.tasks.join('\n'))}</textarea></label>
      ${f('priceNote', '수강료 아래 안내', '예: 교재와 음료 포함')}<label class="f">환불 규정<textarea name="refund" maxlength="800" placeholder="예: 수업 시작 전에 취소하면 전액을 돌려 드립니다.">${esc(d.refund)}</textarea><small class="muted">적어 두면 모집 중일 때 신청서에서 확인 표시를 받아요.</small></label><label class="f">강의 안내 한마디<textarea name="note" maxlength="300">${esc(d.note)}</textarea></label></div></details>
    <p class="err" id="classerr" role="alert"></p><button class="btn pri" type="submit">저장하기</button></form>`;
}
function bindClassInfo() {
  const fm = $('#classform'), d = S.classDraft;
  const read = () => {
    ['state', 'price', 'priceNote', 'by', 'note', 'refund', 'code'].forEach(k => { d[k] = fm.elements[k].value.trim(); });
    d.tasks = fm.elements.tasks.value.split('\n').map(x => x.trim()).filter(Boolean);
    $$('[data-r]', fm).forEach(b => $$('[data-rf]', b).forEach(i => { d.rounds[+b.dataset.r][i.dataset.rf] = i.type === 'checkbox' ? i.checked : i.value.trim(); }));
  };
  fm.addEventListener('input', read);
  const add = $('#radd'); if (add) add.addEventListener('click', () => { read(); d.rounds.push({ name: `${d.rounds.length + 1}기`, when: '', place: '', seats: '', full: false }); render(); $(`[data-r="${d.rounds.length - 1}"] [data-rf=when]`).focus(); });
  $$('[data-rdel]').forEach(b => b.addEventListener('click', () => { read(); d.rounds.splice(+b.dataset.rdel, 1); render(); }));
  fm.addEventListener('submit', async e => {
    e.preventDefault(); read();
    const err = $('#classerr');
    if (d.state === 'open' && !d.rounds.length) { err.textContent = '모집 중으로 바꾸려면 회차를 하나 이상 적어 주세요.'; return; }
    if (d.code && d.code.replace(/\s/g, '').length < 6) { err.textContent = '수강 코드는 6자 이상으로 정해 주세요.'; fm.elements.code.focus(); return; }
    try {
      const val = await saving($('button[type=submit]', fm), () => API.saveClass(d));
      S.data.contents = (S.data.contents || []).filter(c => !(c.site === '_class' && c.key === 'class')).concat({ site: '_class', key: 'class', val }); S.classDraft = null; pullNo++;
      toast('저장했어요', '사이트에는 5분 안에 보여요.'); render();
    } catch (er) { err.textContent = errMsg(er); }
  });
}

/* ---------- 시안 열람: 업체가 시안 링크를 열어 봤는지 ---------- */
const PV = '../preview/';
function vPreviews() {
  const all = S.data.previews || [], q = (qs().get('q') || '').trim().toLowerCase(), nm = S.pvName = S.pvName || {};
  const list = all.filter(p => !q || p.id.includes(q.replace(/^.*\/preview\/|\/.*$/g, '')) || (nm[p.id] || '').toLowerCase().includes(q));
  return `<div class="top"><div><h1>시안 열람</h1><p class="hint">업체가 시안 링크를 열면 여기 나와요. 어드민에 로그인한 기기로 연 것은 세지 않아요.</p></div></div>
  <form class="row no-print" id="pvf" role="search" style="margin-bottom:14px"><input type="text" name="q" value="${esc(qs().get('q') || '')}" placeholder="업체 이름 또는 시안 주소" aria-label="시안 찾기" style="flex:1 1 240px"><button class="btn" type="submit">찾기</button></form>
  <section class="panel">${list.length ? `<ul class="plist">${list.slice(0, 100).map(p => `<li><span class="pt"><b data-pv="${esc(p.id)}">${esc(nm[p.id] || p.id)}</b><br><span class="muted">마지막 ${esc(when(p.last))} · 처음 ${esc(fullTime(p.first))}</span></span><span class="pill ${Date.now() - p.last < D ? 'new' : ''}">${fmt(p.n)}번 열어 봄</span><span class="row"><a class="btn sm" href="${PV}${esc(p.id)}/" target="_blank" rel="noopener">시안 열기</a></span></li>`).join('')}</ul>` : `<p class="muted" style="margin:0">${q ? '아직 열어 보지 않은 시안이에요.' : '아직 열어 본 기록이 없어요. 시안 링크를 보낸 뒤 업체가 열면 여기 나와요.'}</p>`}</section>`;
}
function bindPreviews() {
  $('#pvf').addEventListener('submit', e => { e.preventDefault(); setQ({ q: new FormData(e.target).get('q') }); });
  namePreviews();
}
function namePreviews() {
  S.pvName = S.pvName || {};
  // 업체 이름은 시안 제목에서 읽는다(이름 목록을 공개 파일로 두지 않으려고). 글만 받아 오므로 열람으로 세지 않는다
  $$('[data-pv]').forEach(async el => {
    const id = el.dataset.pv; if (S.pvName[id]) return;
    try { const t = new DOMParser().parseFromString(await (await fetch(PV + id + '/')).text(), 'text/html').title; if (t) { S.pvName[id] = t.split(/\s[|·]\s/)[0]; el.textContent = S.pvName[id]; } } catch (_) { /* 이름을 못 읽으면 주소 이름 그대로 */ }
  });
}

/* ---------- 새 문의 알림 ---------- */
function toast(title, body, href) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `<div><b>${esc(title)}</b><span>${esc(body)}</span></div>${href ? `<a class="btn sm" href="${esc(href)}">보기</a>` : ''}`;
  const box = $('#toasts'); box.append(t);
  requestAnimationFrame(() => { // 화면을 내려 저장 줄이 위에 와 있으면 그 아래로 비킨다
    box.style.top = ''; const a = box.getBoundingClientRect(), b = $$('.ptb').map(x => x.getBoundingClientRect()).find(x => x.bottom > a.top && x.top < a.bottom);
    if (b) box.style.top = b.bottom + 8 + 'px';
  });
  setTimeout(() => t.remove(), href ? 12000 : 4000);
}
function beep() {
  if (LS.get('yj_sound') !== '1') return;
  try { const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.12, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.35); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.35); } catch (_) { /* 소리 못 내도 알림은 뜬다 */ }
}
function notify(l) {
  const title = l.site === '_class' ? '새 강의 신청' : l.site === '_agency' ? '새 브랜드리움 상담 신청' : `새 문의 · ${siteName(l.site)}`;
  const body = `${l.name} · ${SRC[l.src] || ''}${l.kw ? ` '${l.kw}'` : ''}`;
  toast(title, body, leadHref(l));
  beep();
  if ('Notification' in window && Notification.permission === 'granted' && document.hidden) { try { new Notification(title, { body, tag: l.id }); } catch (_) { /* 모바일 일부는 막힘 */ } }
}
const seenKey = () => 'yj_seen:' + (API.isLive() ? (API.me() || {}).id : 'demo'); // 계정·예시 화면마다 따로 센다(바꿔 들어갈 때 알림이 쏟아지지 않게)
function checkNew(first) {
  let seen;
  try { seen = new Set(JSON.parse(LS.get(seenKey()) || 'null') || []); } catch (_) { seen = new Set(); }
  const ids = S.data.leads.map(l => l.id);
  if (first && !seen.size) { LS.set(seenKey(), JSON.stringify(ids.slice(0, 3000))); return; }
  const fresh = S.data.leads.filter(l => !seen.has(l.id));
  fresh.slice(0, 3).forEach(notify);
  if (fresh.length > 3) toast(`새 문의 ${fresh.length - 3}건 더`, '문의함에서 확인하세요.', '#leads?status=new');
  if (fresh.length) LS.set(seenKey(), JSON.stringify([...fresh.map(l => l.id), ...seen].slice(0, 3000)));
}

/* ---------- 틀·이동 ---------- */
const ERR = { c_state: '모집 상태를 골라 주세요.', c_rounds: '회차마다 이름과 일정을 적어 주세요.', login: '아이디나 비밀번호가 맞지 않아요.', auth: '로그인이 풀렸어요. 다시 로그인해 주세요.', temp: '임시 비밀번호 상태예요. 다시 로그인해서 새 비밀번호를 정해 주세요.', locked: '여러 번 틀려 잠시 잠겼어요. 15분 뒤 다시 해 보세요.', pending: '아직 승인 전이에요. 승인되면 로그인할 수 있어요.', blocked: '사용이 멈춘 계정이에요. 담당자에게 문의해 주세요.', taken: '이미 있는 아이디예요. 다른 아이디를 써 주세요.', uid: '아이디는 영문 소문자·숫자·_ 로 4~20자예요.', pw: '비밀번호는 8자 이상, 영문과 숫자를 함께 써 주세요. 아이디와 같으면 안 돼요.', oldpw: '지금 비밀번호가 맞지 않아요.', key: 'ADMIN_KEY가 맞지 않아요.', owner: '이미 최고 관리자가 있어요. 그 아이디로만 비밀번호를 다시 정할 수 있어요.', perm: '이 기능은 최고 관리자만 쓸 수 있어요.', self: '내 계정은 정지하거나 업체 권한으로 바꿀 수 없어요.', rate: '잠시 후 다시 해 주세요.', invalid: '입력한 값을 확인해 주세요.', demo: '예시 화면에서는 할 수 없어요.', network: '서버에 닿지 않아요. 인터넷 연결을 확인하세요.', moved: '서버를 옮기고 있어요. 10분쯤 뒤에 이 화면을 새로 고침해 주세요.', id: '사이트 ID를 확인하세요.', site: '업체를 다시 골라 주세요.', stores: '매장은 60곳까지 넣을 수 있어요.', menus: '대표 메뉴는 30개까지 넣을 수 있어요.', name: '지점명을 적어 주세요.', place: '네이버 플레이스 링크는 네이버 지도 주소만 넣을 수 있어요.', kakao: '카카오맵 링크는 카카오맵 주소만 넣을 수 있어요.', photo: '사진을 다시 올려 주세요.', size: '사진이 너무 커요(1.5MB까지). 다른 사진을 골라 주세요.', type: 'JPG·PNG·WEBP 사진만 올릴 수 있어요.', img: '이 사진은 열 수 없어요. JPG나 PNG 사진을 골라 주세요.', server: '서버에서 오류가 났어요. 잠시 후 다시 해 보세요.', title: '제목을 1~100자로 적어 주세요.', date: '날짜를 다시 골라 주세요.', body: '본문은 20,000자까지 쓸 수 있어요.', none: '찾지 못했어요. 새로고침해 보세요.', email: '메일 주소를 확인해 주세요.', notices: '공지는 3개까지 띄울 수 있어요.', posters: '포스터는 6장까지 띄울 수 있어요.', c_long: '내용이 너무 길어요. 조금 줄여 주세요.' };
const errMsg = e => {
  if (e instanceof Error && API.needsLogin()) setTimeout(relogin, 0, e.message, true); // 어느 화면이든 저장 실패는 여기를 지난다. 로그인이 풀린 것이면 로그인 화면으로
  return ERR[e && e.message] || '처리하지 못했어요 (' + esc(e && e.message) + ')';
};
// 로그인이 풀렸을 때: 쓰던 글은 S.drafts 들에 남고, 그런 자리가 없는 폼은 칸 값을 적어 두었다가 다시 로그인하면 render 가 돌려놓는다
const FORMS = '#sitef,#mailf', edited = () => $$(FORMS).find(f => f.dataset.dirty);
document.addEventListener('input', e => { const f = e.target.closest(FORMS); if (f) f.dataset.dirty = 1; });
function relogin(why, now) { // now: 저장하다 알았을 때. 아니면 쓰는 중에는 기다린다
  if ($('#gatef') || (!now && typing())) return;
  const f = edited();
  if (f) S.form = { at: location.hash, who: S.who, vals: [...f.elements].map(e => e.value) };
  const kept = S.form || S.classDraft || Object.keys(S.memoDraft).length || [S.postDraft, S.sheetDraft, ...Object.values(S.drafts)].some(d => d && d.dirty);
  S.data = null; S.err = why; S.gate = 'login'; S.gateOk = kept ? '쓰던 글은 남아 있어요. 다시 로그인하면 이어서 할 수 있어요.' : ''; render();
  $('#main').focus({ preventScroll: true }); window.scrollTo(0, 0);
}
const ROUTES = { home: ['현황', vHome], leads: ['업체 문의', () => vLeads(false)], agency: ['브랜드리움 상담', () => vLeads('_agency')], sites: ['업체', vSites], content: ['사이트 내용', vContent], posts: ['소식', vPosts], stores: ['매장·메뉴', vStores], traffic: ['방문자', vTraffic], exposure: ['검색·광고', vExposure], report: ['월간 리포트', vReport], previews: ['시안 열람', vPreviews], class: ['강의', vClass], settings: ['내 설정', vSettings], users: ['업체 계정', vUsers] };
const CLIENT_ROUTES = ['home', 'leads', 'traffic', 'exposure', 'stores', 'posts', 'content', 'report', 'settings']; // 업체 계정이 보는 화면
// 업체 계정에는 쓸 수 있는 것만: 사이트에 없는 칸과 기록이 하나도 없는 검색·광고는 숨긴다
const canSee = k => (k !== 'users' || API.isLive()) && (k !== 'content' || !!contentSite()) && (isOwner() || (CLIENT_ROUTES.includes(k) && (!USES[k] || allIds().some(id => uses(k, id))) && (k !== 'exposure' || S.data.ads.length + S.data.ranks.length > 0)));
// 메뉴: [이름, 안에 든 화면(둘 이상이면 화면 위에 탭으로 나온다), 그림]. 모든 ROUTES가 한 번씩 들어 있어야 한다
const MENU = [
  ['현황', ['home'], 'M3 9.5 10 4l7 5.5V16a1 1 0 0 1-1 1h-3.5v-4.5h-5V17H4a1 1 0 0 1-1-1z'],
  ['문의함', ['leads', 'agency'], 'M3 11h4l1 2h4l1-2h4M4.5 4.5h11L17 11v5H3v-5z'],
  ['업체', ['sites'], 'M4 9v8h12V9M3 9l1.5-5h11L17 9zM8 17v-4h4v4'],
  ['성과', ['traffic', 'exposure', 'report'], 'M4 16V10M8 16V5M12 16V8M16 16v-4'],
  ['사이트 관리', ['posts', 'stores', 'content'], 'M4 13.5V16h2.5L15.5 7 13 4.5zM11.5 6l2.500 2.5'],
  ['시안 열람', ['previews'], 'M2.500 10S5 5 10 5s7.500 5 7.500 5-2.500 5-7.500 5-7.500-5-7.500-5zM10 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
  ['강의', ['class'], 'M2.500 8 10 4.500 17.500 8 10 11.500zM5.500 9.500V14c2.500 2 6.500 2 9 0V9.500'],
  ['설정', ['settings', 'users'], 'M4 6h7M15 6h1M4 14h1M9 14h7M13 4v4M7 12v4']
];
console.assert(MENU.flatMap(g => g[1]).sort().join() === Object.keys(ROUTES).sort().join(), 'MENU');
const ic = d => `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${d}"/></svg>`;
// 화면 위 탭. 보고 있던 업체는 옆 탭으로 가도 그대로 이어진다
function topTabs(route, badge) {
  const ks = MENU.find(g => g[1].includes(route))[1].filter(canSee), t = qs().get('tab') || '';
  const keep = S.site && ['content', 'posts', 'stores', 'traffic', 'exposure', 'report'].includes(route) ? '?site=' + encodeURIComponent(S.site) : '';
  const list = route === 'class' ? [['', '신청자'], ['works', '과제와 작품'], ['info', '강의 정보']].map(([k, n]) => [`#class${k ? '?tab=' + k : ''}`, n, k === t, '']) : ks.length < 2 ? [] : ks.map(k => [`#${k}${k === 'content' && !CONTENT[S.site] ? '' : keep}`, ROUTES[k][0], k === route, badge(k)]);
  return list.length ? `<nav class="tabs no-print" aria-label="화면 고르기">${list.map(([h, n, on, b]) => `<a href="${h}" ${on ? 'aria-current="page"' : ''}>${n}${b}</a>`).join('')}</nav>` : '';
}
const BIND = { home: bindHome, leads: () => bindLeads(false), agency: () => bindLeads('_agency'), previews: bindPreviews, class: bindClass, exposure: bindExposure, sites: bindSites, stores: bindStores, posts: bindPosts, content: bindContent, report: bindReport, users: bindUsers, settings: bindSettings };

function render() {
  const main = $('#main'), me = API.me();
  $('#demo').hidden = API.isLive();
  $('#mode').innerHTML = API.needsLogin() ? '<b>로그인 필요</b>아이디로 로그인하면 실제 문의가 보여요'
    : API.isLive() ? `<b>${esc(me ? me.name : '')}</b>${me && me.role === 'owner' ? '최고 관리자' : '업체 계정'} · <button class="linkbtn" type="button" id="logout">로그아웃</button>`
    : '<b>예시 데이터</b>가상 업체 7곳 기록이에요';
  const lo = $('#logout'); if (lo) lo.addEventListener('click', logout);
  $('#tabbar').innerHTML = '';
  if (API.needsLogin()) { $('#nav').innerHTML = ''; main.innerHTML = vGate(S.err ? errMsg({ message: S.err }) : ''); bindGate(); return; }
  if (me && me.temp) { $('#nav').innerHTML = ''; main.innerHTML = vTemp(); bindTemp(); return; }
  if (!S.data) { $('#nav').innerHTML = ''; main.innerHTML = `<div class="gate"><section class="panel"><h1>불러오지 못했어요</h1><p class="err" role="alert">${errMsg({ message: S.err })}</p><button class="btn pri" type="button" id="retry">다시 시도</button></section></div>`; $('#retry').addEventListener('click', () => refresh(true)); return; }
  let route = location.hash.slice(1).split('?')[0] || 'home';
  if (!ROUTES[route] || !canSee(route)) route = 'home';
  const [title, view] = ROUTES[route];
  const cnt = { leads: S.data.leads.filter(l => !ours(l) && l.status === 'new').length, class: S.data.leads.filter(l => l.site === '_class' && l.status === 'new').length + works().filter(w => w.status === 'new').length, agency: S.data.leads.filter(l => l.site === '_agency' && l.status === 'new').length, users: (S.data.users || []).filter(u => u.status === 'pending').length };
  const badge = k => (cnt[k] ? `<span class="cnt" aria-label="${k === 'users' ? '승인 대기' : '새 문의'} ${cnt[k]}건">${cnt[k]}</span>` : '');
  const here = qs().get('site'); if (allIds().includes(here)) S.site = here; else if (here === 'all') S.site = '';
  const menu = MENU.map(([n, ks, d]) => ({ n, d, ks: ks.filter(canSee) })).filter(m => m.ks.length), open = document.body.classList.contains('navopen');
  const sum = ks => { const n = ks.reduce((a, k) => a + (cnt[k] || 0), 0); return n ? `<span class="cnt" aria-label="새 일 ${n}개">${n}</span>` : ''; };
  const item = m => `<a href="#${m.ks[0]}" ${m.ks.includes(route) ? 'aria-current="page"' : ''}>${ic(m.d)}<span>${m.n}</span>${sum(m.ks)}</a>`;
  $('#nav').innerHTML = menu.map(item).join('');
  // 휴대폰 아래 막대: 다섯 개까지는 그대로, 더 많으면 앞의 넷과 '전체 메뉴'
  const bar = menu.length > 5 ? menu.slice(0, 4) : menu, rest = menu.slice(bar.length);
  $('#tabbar').innerHTML = bar.map(item).join('') + (rest.length ? `<button type="button" id="navbtn" aria-expanded="${open}" aria-controls="nav" class="${rest.some(m => m.ks.includes(route)) ? 'on' : ''}">${ic('M4 6h12M4 10h12M4 14h12')}<span>전체 메뉴</span>${sum(rest.flatMap(m => m.ks))}</button>` : '');
  if (rest.length) $('#navbtn').addEventListener('click', () => { const o = document.body.classList.toggle('navopen'); $('#navbtn').setAttribute('aria-expanded', o); if (o) { const a = $('#nav a[aria-current]') || $('#nav a'); if (a) a.focus(); } });
  pending.length = 0;
  main.innerHTML = topTabs(route, badge) + view();
  pending.forEach(f => f());
  document.title = `${cnt.leads + cnt.agency + cnt.class ? `(${cnt.leads + cnt.agency + cnt.class}) ` : ''}${title} · 브랜드리움 어드민`;
  $$('[data-period]').forEach(b => b.addEventListener('click', () => setQ({ p: b.dataset.period })));
  $$('.top select[name=site]').forEach(sel => sel.addEventListener('change', () => setQ({ site: sel.value })));
  $$('[data-copy]').forEach(b => b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('복사했어요', b.dataset.copy); } catch (_) { toast('복사하지 못했어요', b.dataset.copy); } }));
  $$('details[data-keep]').forEach(d => d.addEventListener('toggle', () => { S.openD[d.dataset.keep] = d.open; })); // 30초마다 다시 그려도 펼친 칸이 접히지 않게
  /* 줄 안 링크(업체 주소)는 링크만 연다 */
  $$('[data-href]').forEach(tr => { const open = e => { if (e.target.closest('a,button')) return; location.hash = tr.dataset.href; }; tr.addEventListener('click', open); tr.addEventListener('keydown', e => { if (e.key === 'Enter') open(e); }); });
  (BIND[route] || (() => {}))();
  const k = S.form, f = k && k.at === location.hash && k.who === (me || {}).id && $(FORMS);
  if (f) { k.vals.forEach((v, i) => { f.elements[i].value = v; }); if (f.elements.kind) f.elements.kind.dispatchEvent(new Event('change')); f.dataset.dirty = 1; }
  S.form = null; S.who = (me || {}).id;
}

const typing = () => { const a = document.activeElement; return !!a && (/INPUT|TEXTAREA|SELECT/.test(a.tagName) || a.isContentEditable); };
let pullNo = 0, firstWait = false;
async function refresh(first) {
  if (API.needsLogin() || (API.me() || {}).temp) { S.data = null; render(); return; } // 로그인 전·임시 비밀번호 상태에서는 서버에 묻지 않는다
  if (first && !S.data && !$('#main').children.length) $('#main').innerHTML = '<p class="gate muted" role="status">불러오는 중…</p>';
  const last = first && !S.data && API.last(); // 새로 고침: 이 탭에서 마지막으로 본 내용을 먼저 보여 주고 뒤에서 새로 받는다
  if (last) { S.data = last; render(); }
  const no = ++pullNo; first = firstWait = first || firstWait; // 처음 받기가 버려지면 다음 받기가 처음 몫(꼭 그리기)을 한다
  try { const d = await API.pull(); if (no !== pullNo) return; firstWait = false; S.data = d; S.err = ''; checkNew(first); } // 저장 전에 출발해 늦게 온 답(옛 값)은 버린다
  catch (e) { if (no !== pullNo) return; firstWait = false; S.err = e.message; if (!S.data || ['auth', 'temp'].includes(e.message)) S.data = null; }
  if (API.needsLogin() && !(first && $('#gatef'))) { relogin(S.err); return; }
  const route = location.hash.slice(1).split('?')[0], hold = ['settings', 'stores', 'content'].includes(route) || (route === 'posts' && qs().get('edit')) || (route === 'class' && qs().get('tab') === 'info');
  if ((first && !last) || (!typing() && !edited() && !hold)) render(); // 설정 화면은 입력 중이던 서버 주소가, 매장·메뉴·글쓰기 화면은 키보드로 쓰던 자리가 지워지지 않게 다시 그리지 않는다
}

let lastRoute = '';
window.addEventListener('hashchange', () => {
  const r = location.hash.slice(1).split('?')[0];
  if (r !== lastRoute) S.tempPw = null; // 임시 비밀번호는 메뉴를 떠나면 지운다
  if (r === 'boot' && API.needsLogin()) S.gate = 'boot';
  document.body.classList.remove('navopen'); // 휴대폰 전체 메뉴는 메뉴를 고르면 닫는다
  render();
  if (r !== lastRoute) { lastRoute = r; $('#main').focus({ preventScroll: true }); window.scrollTo(0, 0); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('navopen')) { document.body.classList.remove('navopen'); const b = $('#navbtn'); if (b) { b.setAttribute('aria-expanded', 'false'); b.focus(); } } });
// 저장 줄의 단추를 눌러도 쓰던 칸에서 커서를 빼지 않는다. 휴대폰에서는 커서가 빠지는 순간 아래 막대가 나오며 저장 줄이 60px 밀려 첫 누름이 사라졌다
document.addEventListener('mousedown', e => { if (e.target.closest('.ptb button,.ptb label')) e.preventDefault(); });
let rt;
window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (API.needsLogin()) relogin('auth'); else if (!typing() && !edited()) render(); }, 200); });
(function tick() { setTimeout(() => { if (API.needsLogin()) relogin('auth'); else if (!document.hidden) refresh(); tick(); }, API.isLive() ? 30000 : 8000); })(); // 간격을 매번 정한다: 예시 화면으로 열고 로그인해도 30초
lastRoute = location.hash.slice(1).split('?')[0];
$('#exitdemo').addEventListener('click', e => { e.preventDefault(); API.setDemo(false); refresh(true); });
refresh(true);
})();
