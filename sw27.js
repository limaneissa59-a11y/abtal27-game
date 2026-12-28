const C='abtal27-v4';
self.addEventListener('install',e=>{ e.waitUntil(caches.open(C).then(c=>c.addAll(['./','app.json','logo192.png','logo512.png']))); self.skipWaiting(); });
self.addEventListener('activate',e=>{ e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==C).map(n=>caches.delete(n)))).then(()=>clients.claim())); });
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET'||!r.url.startsWith('http')) return;
  const u=new URL(r.url);
  // online play must always go to the server
  if(u.pathname.startsWith('/socket.io/')||u.pathname==='/health') return;
  if(u.origin!==location.origin&&!/^(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.hostname)) return;
  const save=res=>{ if(res.ok||res.type==='opaque'){ const copy=res.clone(); caches.open(C).then(c=>c.put(r,copy)); } return res; };
  const mine=new URL(r.url).origin===location.origin;
  e.respondWith(mine ? fetch(r).then(save).catch(()=>caches.match(r).then(m=>m||caches.match('./')))
                     : caches.match(r).then(m=>m||fetch(r).then(save)));
});
