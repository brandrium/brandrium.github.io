/* 업체가 시안 링크를 열어 봤는지 기록한다(어드민 '시안 열람'). build-company.sh 가 preview/<이름>/ 쪽에만 붙인다.
   이름·번호는 없고, 시안 주소와 탭마다 새로 만드는 임의 번호만 보낸다. 쿠키를 쓰지 않는다.
   어드민에 로그인한 적 있는 우리 기기(yj_staff)와 실제 주소가 아닌 곳에서는 세지 않는다. */
(() => {
  const START = '2027-01-09'; // 처리방침에 알린 시행일(알림 뒤 7일)부터 센다
  const EP = 'https://script.google.com/macros/s/AKfycbwMH25zxMPfCee-ihvxvfSJadl7ax9w0LQVM45x92gpTD-hn07Op95IHHl4w7Oa7Vh88Q/exec';
  if (location.hostname !== 'brandrium.kr' || navigator.webdriver || Date.now() < Date.parse(START + 'T00:00:00+09:00')) return;
  let sid = '';
  try {
    if (localStorage.getItem('yj_staff')) return;
    sid = sessionStorage.getItem('yj_sid') || Math.random().toString(36).slice(2, 12);
    sessionStorage.setItem('yj_sid', sid);
  } catch (_) { /* 저장 공간이 막힌 브라우저: 번호 없이 보낸다 */ }
  const body = JSON.stringify({ a: 'ev', t: 'view', s: '_pv', path: location.pathname, dev: matchMedia('(max-width: 767px)').matches ? 'm' : 'd', src: 'direct', sid });
  if (!(navigator.sendBeacon && navigator.sendBeacon(EP, body))) fetch(EP, { method: 'POST', body, keepalive: true }).catch(() => {});
})();
