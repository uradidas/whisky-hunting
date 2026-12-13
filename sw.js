// 위숙희 사냥🏹 서비스 워커: 오프라인 보기 + 아침 알림
const CACHE = 'wn-v5';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// 네트워크 먼저, 안 되면 저장해 둔 것 (지하철에서도 어제 목록은 보이게)
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('__watch__')) return;
  // 화면·앱 정보·가격은 HTTP 캐시를 건너뛰고 늘 새로 받음 (이름·가격이 바로 바뀌게)
  const fresh = e.request.mode === 'navigate' || /\.(webmanifest|json|html)$|\/$/.test(u.pathname);
  e.respondWith((fresh ? fetch(u.href, { cache: 'no-cache' }) : fetch(e.request)).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request)));
});

const won = v => Number(v).toLocaleString('ko-KR') + '원';

async function compose(p) {
  if (p.kind !== 'daily') return { title: p.title || '위숙희 사냥🏹', body: p.body || '' };
  const n = p.n || {}, lines = [];
  let title, hits = [];
  try {   // 관심목록(핸드폰에만 있음)과 오늘 가격을 맞춰 목표가 도달을 찾는다
    const wr = await caches.match('__watch__');
    const w = wr ? await wr.json() : {};
    if (Object.keys(w).length) {
      const d = await (await fetch('data.json', { cache: 'no-store' })).json();
      const seen = new Set();
      for (const i of d.items.sort((a, b) => a.price - b.price)) {
        const t = w[i.top];
        if (t && t.target && i.price <= t.target && !seen.has(i.top)) { seen.add(i.top); hits.push(i); }
      }
    }
  } catch (e) { /* 관심목록 확인 실패해도 요약 알림은 보냄 */ }
  if (hits.length) {
    title = `관심 목표가 도달 ${hits.length}개`;
    hits.slice(0, 3).forEach(i => lines.push(`${i.name} · ${i.shop.replace('캐스크앤뀌베 ', '')} ${won(i.price)}`));
  } else if ((p.buy || []).length) {
    title = `지금 사라 ${n.buy}개`;
    p.buy.forEach(b => lines.push(`${b.name} · ${b.shop} ${won(b.price)}`));
  } else if ((p.rec || []).length) {
    title = '오늘의 매장별 추천';
  } else title = '오늘은 꼭 살 술 없음';
  if (!hits.length) (p.rec || []).filter(b => !lines.some(l => l.includes(b.name))).forEach(b => lines.push(`${b.shop} 1위 · ${b.name} ${won(b.price)}`));
  lines.push(`신상품 ${n.new ?? 0} · 가격 변동 ${n.chg ?? 0} · 사도 좋음 ${n.good ?? 0}`);
  return { title, body: lines.join('\n') };
}

self.addEventListener('push', e => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (_) { p = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(compose(p).then(m => self.registration.showNotification(m.title, {
    body: m.body, icon: 'icon2-192.png', badge: 'badge-96.png', tag: 'whisky-' + Date.now(), renotify: true, requireInteraction: false, vibrate: [120, 60, 120],
    data: { url: p.url || './' },
  })));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) if ('focus' in c) { c.navigate(c.url); return c.focus(); }
    return self.clients.openWindow(e.notification.data.url || './');
  })());
});
