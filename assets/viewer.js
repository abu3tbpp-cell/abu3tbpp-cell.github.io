(() => {
  'use strict';
  if (!window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal) return;
  const ar = document.documentElement.dir === 'rtl';
  const dialog = document.createElement('dialog');
  dialog.className = 'focus-view';
  dialog.setAttribute('aria-label', ar ? 'عرض الصورة' : 'Image viewer');
  dialog.innerHTML = '<div class="view-bar"><button type="button" class="dismiss" autofocus></button><span dir="ltr" class="pixels" role="status"></span><a class="save" download></a></div><div class="stage" dir="ltr" tabindex="0"><img alt=""></div>';
  const close = dialog.querySelector('button');
  const save = dialog.querySelector('a');
  const pixels = dialog.querySelector('.pixels');
  const stage = dialog.querySelector('.stage');
  const frame = dialog.querySelector('img');
  close.textContent = ar ? 'إغلاق' : 'Close';
  save.textContent = ar ? 'حفظ الصورة' : 'Download';
  stage.setAttribute('aria-label',ar ? 'انقر أو اضغط مفتاح الإدخال لتغيير التكبير' : 'Click or press Enter to zoom');
  document.body.append(dialog);
  let trigger;
  const fit = () => {stage.classList.remove('zoom');stage.scrollTo(0,0)};
  const toggle = (x,y) => {
    if(!frame.naturalWidth) return;
    if(stage.classList.contains('zoom')) return fit();
    const box = frame.getBoundingClientRect();
    const px = x===undefined ? .5 : (x-box.left)/box.width;
    const py = y===undefined ? .5 : (y-box.top)/box.height;
    stage.classList.add('zoom');
    stage.scrollLeft=frame.offsetWidth*px-stage.clientWidth/2;
    stage.scrollTop=frame.offsetHeight*py-stage.clientHeight/2;
  };
  document.querySelectorAll('a.artwork').forEach(link => {
    link.addEventListener('click',event => {
      if(event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.button!==0) return;
      event.preventDefault();
      trigger = link;
      const preview = link.querySelector('img');
      save.href = link.href;
      save.download = link.pathname.split('/').pop();
      frame.alt=preview.alt;
      pixels.textContent=ar?'جارٍ التحميل…':'Loading…';
      frame.onload=()=>{pixels.textContent=frame.naturalWidth+' × '+frame.naturalHeight};
      frame.onerror=()=>{
        frame.onerror=null;frame.onload=null;
        frame.src=preview.currentSrc||preview.src;
        pixels.textContent=ar?'معاينة':'Preview';
        save.href=frame.src;save.download='';
      };
      frame.src=link.href;
      dialog.showModal();
      document.documentElement.classList.add('has-view');
    });
  });
  stage.addEventListener('click',e=>{if(e.target===frame)toggle(e.clientX,e.clientY);else dialog.close()});
  stage.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle()}});
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{
    fit();document.documentElement.classList.remove('has-view');
    frame.onload=null;frame.onerror=null;frame.removeAttribute('src');
    if(trigger)trigger.focus({preventScroll:true});
  });
})();
