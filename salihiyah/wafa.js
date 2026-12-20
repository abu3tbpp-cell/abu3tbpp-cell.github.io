(() => {
  'use strict';
  if (location.pathname === '/index.html') {
    location.replace('/' + location.search + location.hash);
    return;
  }

  const button = document.querySelector('#share');
  const status = document.querySelector('#status');
  const url = document.querySelector('link[rel="canonical"]').href;
  let timer;
  function announce(text) {
    clearTimeout(timer);
    status.textContent = text;
    timer = setTimeout(() => { status.textContent = ''; }, 4600);
  }
  button.hidden = false;
  button.addEventListener('click', async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, url });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      announce('تم نسخ رابط الموقع');
    } catch {
      announce('للمشاركة انسخ الرابط من شريط العنوان');
    }
  });
})();

(() => {
  const modal = document.getElementById('photo');
  if (!modal || typeof modal.showModal !== 'function') return;
  const trigger = document.querySelector('.dira');
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    modal.showModal();
    document.documentElement.classList.add('zoomed');
  });
  modal.addEventListener('click', event => {
    if (event.target === modal || event.target.closest('button')) modal.close();
  });
  modal.addEventListener('close', () => {
    document.documentElement.classList.remove('zoomed');
    trigger.focus({preventScroll: true});
  });
})();
