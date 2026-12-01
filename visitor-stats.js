// Count page loads, not unique people. Both endpoints share the original count.
// POST increments; recovery uses GET only to avoid double-counting a slow POST.
(() => {
  const panel = document.getElementById('visitor-stats');
  const visitors = document.getElementById('visitor-count');
  const status = document.getElementById('visitor-status');
  if (!panel || !visitors || !status || panel.dataset.requested) return;
  panel.dataset.requested = 'true';

  const pageUrl = 'https://yu-husn.github.io/minghu-reading/';
  const published = location.origin === 'https://yu-husn.github.io'
    && /^\/minghu-reading\/(?:index\.html)?$/.test(location.pathname);
  // Current endpoint from the provider's https://busuanzi.9420.ltd/js loader.
  const endpoints = ['https://bsz.iirose.cn/api', 'https://busuanzi.9420.ltd/api'];
  const cacheKey = 'minghu-visitor-last-success-v1';
  const note = '自 2026/11/22 起統計；每次開啟或重新整理本頁，計為一次到訪。';
  let pending = false;
  let cached = false;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = '重新讀取統計';
  retry.hidden = true;
  panel.appendChild(retry);

  function display(count, state, message) {
    visitors.textContent = count.toLocaleString('zh-TW');
    panel.dataset.state = state;
    status.textContent = message;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(cacheKey) || 'null');
    if (saved && Number.isSafeInteger(saved.count) && saved.count >= 0) {
      cached = true;
      display(saved.count, 'cached', '顯示上次成功統計，正在更新…');
    }
  } catch {}

  async function request(endpoint, method) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(endpoint, {
        method,
        headers: { 'x-bsz-referer': pageUrl },
        signal: controller.signal,
        credentials: 'omit'
      });
      if (!response.ok) throw new Error('Statistics HTTP ' + response.status);
      const result = await response.json();
      const count = result.data?.page_pv;
      if (!result.success || !Number.isSafeInteger(count) || count < 0) {
        throw new Error('Invalid statistics response');
      }
      return count;
    } finally {
      clearTimeout(timer);
    }
  }

  async function update(increment = false) {
    if (pending) return;
    pending = true;
    retry.hidden = true;
    panel.setAttribute('aria-busy', 'true');
    try {
      let count;
      if (increment) {
        try { count = await request(endpoints[0], 'POST'); }
        catch (error) { console.warn('Minghu visit write failed; recovering by reading.', error); }
      }
      if (count === undefined) {
        for (const endpoint of endpoints) {
          try { count = await request(endpoint, 'GET'); break; }
          catch (error) { console.warn('Minghu statistics read failed.', error); }
        }
      }
      if (count === undefined) throw new Error('Statistics endpoints unavailable');
      cached = true;
      display(count, 'ready', note);
      try { localStorage.setItem(cacheKey, JSON.stringify({ count, at: Date.now() })); } catch {}
    } catch {
      panel.dataset.state = cached ? 'cached' : 'unavailable';
      status.textContent = cached
        ? '顯示上次成功統計；目前連線不穩，可稍後重新讀取。'
        : '統計連線暫時無法恢復，請稍後重新讀取。';
      retry.hidden = false;
    } finally {
      pending = false;
      panel.setAttribute('aria-busy', 'false');
    }
  }
  retry.addEventListener('click', event => { event.stopPropagation(); update(); });
  window.addEventListener('online', () => { if (panel.dataset.state !== 'ready') update(); });
  update(published);
})();
