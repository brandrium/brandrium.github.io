/* 강의 소개(class.html)와 수강생 작품(class-works.html)이 같이 쓰는 동작: 첫 화면 장면, 강의 정보 읽기, 수강 신청, 작품 올리기·보기.
   수강 신청은 t.js 의 YJ.lead(사이트 _class)로 보내고, 작품은 아래 EP 로 바로 보낸다. EP 는 t.js 와 같은 주소(build-company.sh 가 확인) */
(() => {
const EP = window.CLASS_EP || 'https://script.google.com/macros/s/AKfycbwMH25zxMPfCee-ihvxvfSJadl7ax9w0LQVM45x92gpTD-hn07Op95IHHl4w7Oa7Vh88Q/exec';
const OPEN = Date.parse('2027-01-09T00:00:00+09:00'); // 처리방침에 알린 시행일. 이날부터 신청과 작품을 받는다
const $ = (s, r = document) => r.querySelector(s), all = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const get = async a => { const r = await (await fetch(EP + '?a=' + a)).json(); if (!r.ok) throw new Error(r.error); return r; };
const post = async b => { try { return await (await fetch(EP, { method: 'POST', body: JSON.stringify(b) })).json(); } catch (_) { return { ok: false, error: 'network' }; } };
const isOpen = () => Date.now() >= OPEN;
const PHONE = '0503-7153-4492';

/* ---------- 첫 화면 장면: 말 한마디마다 홈페이지가 한 단계씩 바뀐다 ---------- */
const film = $('.film');
if (film) {
  const lines = all('.talk li', film), says = lines.map(l => $('.t', l).textContent), moving = ['.s-name', '.s-sub', '.s-price'].map(s => $(s, film));
  const addr = $('.addr', film), btn = $('#filmbtn'), calm = matchMedia('(prefers-reduced-motion:reduce)');
  const ADDR = ['새 홈페이지', '내 컴퓨터에서 미리보기', '내 컴퓨터에서 미리보기', '내 컴퓨터에서 미리보기', 'https://brandrium.kr/work/gopdan/'];
  let run = 0, paused = false;
  // 글자 자리가 바뀔 때 툭 끊기지 않고 옮겨 가게: 바뀌기 전 자리에서 바뀐 자리로 움직인다
  const step = (n, smooth) => {
    const was = moving.map(m => m.getBoundingClientRect());
    film.dataset.step = n; addr.textContent = ADDR[n];
    if (smooth && n > 1) moving.forEach((m, i) => { const a = was[i], b = m.getBoundingClientRect(); if (a.height && b.height) m.animate([{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top - b.top}px)`, opacity: .2 }, { transform: 'none', opacity: getComputedStyle(m).opacity }], { duration: 900, easing: 'cubic-bezier(.05,.7,.1,1)' }); });
  };
  const mark = n => lines.forEach((l, i) => { l.classList.toggle('on', i <= n); l.classList.toggle('now', i === n); });
  const end = () => { film.classList.remove('run'); says.forEach((t, i) => { $('.t', lines[i]).textContent = t; }); mark(says.length - 1); step(says.length); btn.textContent = '다시 보기'; btn.dataset.do = 'play'; };
  const wait = async (ms, me) => { for (let t = 0; t < ms; t += 40) { await new Promise(r => setTimeout(r, 40)); while (paused && me === run) await new Promise(r => setTimeout(r, 120)); if (me !== run) throw 0; } };
  const play = async () => {
    const me = ++run; paused = false; btn.textContent = '잠시 멈춤'; btn.dataset.do = 'pause';
    try {
      film.classList.add('run'); mark(-1); step(0); lines.forEach(l => { const t = $('.t', l); l.style.minHeight = l.offsetHeight + 'px'; t.textContent = ''; });
      await wait(500, me);
      for (let i = 0; i < says.length; i++) {
        mark(i); const t = $('.t', lines[i]);
        for (let k = 1; k <= says[i].length; k++) { t.textContent = says[i].slice(0, k); await wait(40, me); }
        await wait(350, me); step(i + 1, true); await wait(1900, me);
      }
      end();
    } catch (e) { if (e !== 0) throw e; } // 0 = 다시 보기를 눌러 앞의 재생이 멈춘 것
  };
  btn.addEventListener('click', () => {
    if (btn.dataset.do === 'play') return play();
    paused = !paused; btn.textContent = paused ? '이어 보기' : '잠시 멈춤';
  });
  end();
  if (!calm.matches && 'IntersectionObserver' in window) { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); play(); } }, { threshold: .35 }); io.observe($('.win', film)); }
}

/* ---------- 강의 정보: 어드민 '강의 정보'에서 저장한 값 ---------- */
const info = get('class').catch(() => null);
const sched = $('#sched');
if (sched) info.then(c => {
  if (!c) return;
  const put = (k, v, sub) => { const dd = $(`[data-k="${k}"]`, sched); if (!v) return; dd.replaceChildren(v); if (sub) dd.append(el('small', '', sub)); };
  const R = c.rounds || [], list = f => { const x = R.filter(f); if (!x.length) return ''; const box = el('span'); x.forEach(r => box.append(el('span', '', f(r)), document.createElement('br'))); return box; };
  put('when', list(r => r.when && `${r.name} · ${r.when}${r.full ? ' (마감)' : ''}`));
  put('place', [...new Set(R.map(r => r.place).filter(Boolean))].join(', '));
  put('seats', list(r => r.seats > 0 && `${r.name} · ${r.seats}명`));
  put('price', c.price, c.priceNote);
  put('by', c.by && c.by.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1년 $2월 $3일까지'));
  if (c.note) { const n = $('#cnote'); n.textContent = c.note; n.hidden = false; }
  $('#cstate').textContent = { ready: '일정을 준비하고 있습니다', open: '수강생을 모집하고 있습니다', closed: '이번 모집은 마감했습니다' }[c.state] || '';
});

/* ---------- 수강 신청 ---------- */
const af = $('#applyform');
if (af) {
  const err = $('.err', af), sendBtn = $('[type=submit]', af), say = t => { $('#applywait').textContent = t; $('#applywait').hidden = false; af.hidden = true; };
  if (!isOpen()) say('수강 신청은 2027년 1월 9일부터 이 자리에서 받습니다. 먼저 물어보실 내용은 아래 카카오톡 채널로 보내 주세요.');
  info.then(c => {
    if (!c) return;
    if (c.state === 'closed') { sendBtn.textContent = '다음 기수 안내 받기'; $('#applylead').textContent = '이번 모집은 마감했습니다. 연락처를 남기시면 다음 일정이 정해질 때 문자로 안내합니다.'; }
    if (c.state === 'open' && c.rounds.length) {
      $('#days').hidden = true; $('#applylead').textContent = '신청 내용을 확인한 뒤 준비물과 입금 방법을 문자로 안내합니다.';
      if (c.refund) { const b = $('#refundbox'); $('p', b).textContent = c.refund; b.hidden = false; }
      const fs = $('#rounds'); fs.hidden = false;
      c.rounds.forEach((r, i) => { const b = el('input'); Object.assign(b, { type: 'radio', name: 'round', id: 'rd' + i, value: r.name, disabled: r.full }); const l = el('label', '', `${r.name} · ${r.when}${r.full ? ' (마감)' : ''}`); l.htmlFor = b.id; $('.opts', fs).append(b, l); });
      sendBtn.textContent = '수강 신청하기';
    }
  });
  af.addEventListener('submit', async e => {
    e.preventDefault();
    const v = k => af.elements[k].value.trim(), round = $('[name=round]:checked', af), pc = $('[name=pc]:checked', af), days = all('[name=day]:checked', af).map(x => x.value).join(', ');
    const m = !v('nm') ? ['이름을 적어 주세요.', 'nm'] : !/^0\d{8,10}$/.test(v('tel').replace(/\D/g, '')) ? ['연락처를 숫자로 적어 주세요. 예: 010-1234-5678', 'tel'] : !$('#rounds').hidden && !round ? ['희망 회차를 골라 주세요.']
      : !$('#refundbox').hidden && !af.elements.rule.checked ? ['환불 규정을 읽고 표시해 주세요.', 'rule'] : !af.elements.ok.checked ? ['신청을 받으려면 개인정보 수집·이용 동의가 필요합니다.', 'ok'] : null;
    err.textContent = m ? m[0] : ''; if (m) { if (m[1]) af.elements[m[1]].focus(); return; }
    const t = sendBtn.textContent; sendBtn.disabled = true; sendBtn.textContent = '보내는 중';
    const r = window.YJ ? await window.YJ.lead({ name: v('nm'), phone: v('tel'), hp: v('website'), region: v('area'), 매장: v('shop'), '희망 회차': round ? round.value : '안내 요청', 노트북: pc ? pc.value : '', '가능한 요일': days, '만들고 싶은 것': v('ask'), '소식 수신': af.elements.news.checked ? '동의' : '안 함', ...($('#refundbox').hidden ? {} : { '환불 규정': '확인함' }) }, 'class-2027-01-09') : { ok: false };
    sendBtn.disabled = false; sendBtn.textContent = t;
    if (!r.ok) { err.textContent = `신청이 저장되지 않았습니다. 다시 눌러 주시거나 ${PHONE}로 전화 주세요.`; return; }
    const d = $('#applydone'); af.hidden = true; d.hidden = false; d.focus();
  });
}

/* ---------- 수강생 작품 보기 ---------- */
const pic = (id, w) => `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w${w}`;
const safeUrl = u => (/^https:\/\//.test(u) ? u : '');
function workCard(w) {
  const a = el('article', 'wk'), url = safeUrl(w.url), p = el(url ? 'a' : 'span', 'pic' + (w.photo ? '' : ' none'));
  if (url) { p.href = url; p.target = '_blank'; p.rel = 'noopener nofollow ugc'; p.setAttribute('aria-label', w.title + ' 사이트 열기'); }
  if (w.photo) { const i = el('img'); Object.assign(i, { src: pic(w.photo, 900), alt: w.title + ' 화면', loading: 'lazy' }); p.append(i); } else p.textContent = w.title;
  a.append(p, el('h3', '', w.title), el('div', 'small', [w.kind, w.nick, w.biz].filter(Boolean).join(' · ')));
  if (w.body) a.append(el('p', 'muted', w.body));
  a.append(el('p', 'small', `작품 번호 ${w.id}`));
  return a;
}
const grid = $('#works');
if (grid) get('works').then(({ works }) => {
  const max = +grid.dataset.max || 60;
  if (!works.length) return;
  const draw = k => grid.replaceChildren(...works.filter(w => !k || w.kind === k).slice(0, max).map(workCard));
  draw(''); const box = grid.closest('[data-works]'); if (box) box.hidden = false; const none = $('#nowork'); if (none) none.hidden = true;
  const sel = $('#kindpick'), kinds = [...new Set(works.map(w => w.kind))];
  if (sel && kinds.length > 1) { kinds.forEach(k => sel.append(new Option(k, k))); sel.closest('.fld').hidden = false; sel.addEventListener('change', () => draw(sel.value)); }
}).catch(() => {});

/* ---------- 작품 올리기 ---------- */
const MINE = 'br_class_works'; // 내가 올린 글의 번호와 열쇠. 이 브라우저에만 둔다(답글 보기·지우기에 씀)
const mine = { get() { try { return JSON.parse(localStorage.getItem(MINE)) || []; } catch (_) { return []; } }, set(v) { try { localStorage.setItem(MINE, JSON.stringify(v.slice(-30))); } catch (_) { /* 저장 공간이 막혀도 올리기는 된다 */ } } };
async function shrink(file) { // 긴 쪽 1600px JPEG. 위치 정보 같은 사진 속 기록도 이때 없어진다
  const img = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = el('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .82);
}
const ERR = { code: '수강 코드가 맞지 않습니다. 강의 안내 문자에서 확인해 주세요.', rate: '짧은 시간에 여러 번 올려 잠시 막혔습니다. 한 시간 뒤에 다시 올려 주세요.', kind: '과제를 다시 골라 주세요.', url: '주소는 https:// 로 시작해야 합니다.', empty: '주소, 설명, 화면 사진 가운데 하나는 넣어 주세요.', size: '사진이 너무 큽니다. 다른 사진으로 올려 주세요.', type: '사진은 JPG나 PNG로 올려 주세요.' };
const wf = $('#workform');
if (wf) {
  const err = $('.err', wf), btn = $('[type=submit]', wf);
  if (!isOpen()) { wf.hidden = true; $('#workwait').hidden = false; }
  info.then(c => { const t = c && c.tasks || []; if (t.length) $('#kind').prepend(...t.map(x => new Option(x, x))); $('#kind').selectedIndex = 0; });
  const list = async () => {
    const box = $('#mine'), my = mine.get(); $('#minebox').hidden = !my.length; if (!my.length) return;
    const got = await Promise.all(my.map(m => post({ a: 'myWork', id: m.id, key: m.key })));
    box.replaceChildren(...got.map((r, i) => {
      const li = el('li'), m = my[i], w = r.work;
      if (!w) { li.append(el('b', '', m.title), el('div', 'small', r.error === 'network' ? '상태를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.' : '지워진 글입니다.')); return li; }
      li.append(el('b', '', w.title), el('div', 'small', `${w.kind} · ${w.status === 'new' ? '강사 확인 전' : w.status === 'hide' ? '게시판에서 내림' : w.open ? '게시판에 공개됨' : '확인함(강사만 보기)'}`));
      if (w.reply) li.append(el('p', 'reply', w.reply));
      const o = el('button', '', w.open ? '공개 멈추기' : '게시판에 공개하기'); o.type = 'button'; o.style.marginRight = '18px'; o.addEventListener('click', async () => { if (!w.open && !confirm('제목, 닉네임, 업종, 화면 사진, 주소, 설명을 수강생 작품 게시판에 공개할까요?')) return; o.disabled = true; await post({ a: 'openWork', id: m.id, key: m.key, open: !w.open }); list(); });
      const b = el('button', '', '지우기'); b.type = 'button'; b.addEventListener('click', async () => { if (!confirm(`'${w.title}'을(를) 지울까요? 올린 사진까지 지워지고 되돌릴 수 없습니다.`)) return; b.disabled = true; const d = await post({ a: 'delWork', id: m.id, key: m.key }); if (d.ok || d.error === 'none') { mine.set(mine.get().filter(x => x.id !== m.id)); list(); } else { b.disabled = false; b.textContent = '지우지 못했습니다. 다시 누르기'; } });
      li.append(o, b); return li;
    }));
  };
  list();
  wf.addEventListener('submit', async e => {
    e.preventDefault();
    const v = k => wf.elements[k].value.trim(), file = wf.elements.photo.files[0];
    const m = !v('code') ? ['수강 코드를 적어 주세요.', 'code'] : !v('nick') ? ['닉네임을 적어 주세요.', 'nick'] : !v('title') ? ['제목을 적어 주세요.', 'title'] : v('url') && !/^https:\/\/\S+$/.test(v('url')) ? [ERR.url, 'url'] : !v('url') && !v('body') && !file ? [ERR.empty, 'url'] : !wf.elements.ok.checked ? ['올리려면 개인정보 수집·이용 동의가 필요합니다.', 'ok'] : null;
    err.textContent = m ? m[0] : ''; if (m) { wf.elements[m[1]].focus(); return; }
    btn.disabled = true; btn.textContent = '올리는 중';
    let photo = '', r;
    try { if (file) photo = await shrink(file); } catch (_) { r = { error: 'type' }; }
    let sid = ''; try { sid = sessionStorage.getItem('yj_sid') || ''; } catch (_) { /* 없어도 된다 */ }
    if (!r) r = await post({ a: 'work', sid, code: v('code'), kind: v('kind'), nick: v('nick'), biz: v('biz'), title: v('title'), url: v('url'), body: v('body'), photo, open: wf.elements.open.checked, hp: v('website'), consent: 'work-2027-01-09' });
    btn.disabled = false; btn.textContent = '올리기';
    if (!r.ok) { err.textContent = ERR[r.error] || '올리지 못했습니다. 잠시 뒤 다시 눌러 주세요.'; return; }
    if (r.id) mine.set([...mine.get(), { id: r.id, key: r.key, title: v('title') }]);
    const code = v('code'), nick = v('nick'), biz = v('biz'); wf.reset(); wf.elements.code.value = code; wf.elements.nick.value = nick; wf.elements.biz.value = biz;
    const d = $('#workdone'); d.hidden = false; d.focus(); list();
  });
}
})();
