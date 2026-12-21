// Generate a text-only card on the reader's device, from the same verses as the page.
(() => {
  const panel = document.querySelector('.edition');
  const poem = document.querySelector('#khatwa .poem, #vision .poem');
  if (!panel || !poem) return;
  const {title, credit, url, work} = panel.dataset;
  const ar = document.documentElement.dir === 'rtl';
  const save = panel.querySelector('.save-card');
  const copy = panel.querySelector('.copy-cite');
  const feedback = panel.querySelector('[role=status]');
  const citation = ar ? credit + '، «' + title + '»\n' + url : credit + ', “' + title + '”\n' + url;
  const pairs = Array.from(poem.querySelectorAll('p'), p =>
    Array.from(p.querySelectorAll('span'), span => span.textContent.trim())
  ).filter(pair => pair.length === 2);
  if (pairs.length !== (work === 'poem' ? 5 : 4)) return;
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(citation);
      feedback.textContent = ar ? 'نُسخ اسم الشاعر والعنوان والرابط.' : 'Copied the poet’s name, title and link.';
    } catch {
      feedback.textContent = citation;
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.selectAllChildren(feedback);
    }
  });
  function render() {
    const canvas = document.createElement('canvas');
    canvas.width = 3072;
    canvas.height = 3840;
    const ctx = canvas.getContext('2d', {alpha:false});
    const family = getComputedStyle(poem.querySelector('span')).fontFamily;
    ctx.scale(3, 3);
    const paper = ctx.createLinearGradient(0,0,280,1280);
    paper.addColorStop(0, '#142e39');
    paper.addColorStop(0.48, '#0c1d27');
    paper.addColorStop(1, '#08151e');
    ctx.fillStyle = paper;
    ctx.fillRect(0,0,1024,1280);
    const accent = '#acd4d4', ink = '#faf8f1', rule = '#4f6d77';
    ctx.strokeStyle = rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(32,32,960,1216);
    ctx.textAlign = 'center';
    const font = (size, weight) => { ctx.font = weight + ' ' + size + 'px ' + family; };
    function fit(lines, max, width, weight = 400) {
      font(max,weight);
      const longest = Math.max(...lines.map(s => ctx.measureText(s).width));
      return Math.min(max, Math.floor(max * width / longest));
    }
    function line(text,y,size,color=ink,weight=400,rtl=ar) {
      ctx.direction = rtl ? 'rtl' : 'ltr';
      font(size,weight);
      ctx.fillStyle = color;
      ctx.fillText(text,512,y);
    }
    function divider(y) {
      ctx.fillStyle = rule;
      ctx.fillRect(134,y,350,1);
      ctx.fillRect(540,y,350,1);
      ctx.save();
      ctx.translate(512,y);
      ctx.rotate(Math.PI/4);
      ctx.strokeStyle = accent;
      ctx.strokeRect(-5,-5,10,10);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(480,71);
    ctx.fillStyle = accent;
    ctx.fill(new Path2D(save.querySelector('path').getAttribute('d')), 'evenodd');
    ctx.restore();
    let headings = [title];
    if (!ar && work === 'tribute') headings = ['A Tribute to Crown Prince','Mohammed bin Salman'];
    const headSize = fit(headings, ar ? 57 : 46, 850, 600);
    headings.forEach((s,i) => line(s,(headings.length === 2 ? 191 : 217)+i*53,headSize,ink,600));
    divider(287);
    const bodySize = fit(pairs.flat(), ar ? 41 : 34, 844);
    const stride = 718 / pairs.length;
    pairs.forEach(([first,second], i) => {
      const mid = 287 + stride * (i + 0.5);
      line(first,mid - 11,bodySize);
      line(second,mid + (ar ? 46 : 36),bodySize);
    });
    divider(1016);
    const poet = ar ? 'محمد ناهض آل بلعوس' : credit;
    line(poet,1092, ar ? 40 : 35,ink,600);
    line(ar ? '© 2026  ·  BL3OS.COM' : '© 2026  ·  BL3OS.COM  ·  ENGLISH RENDERING',1144,20,accent,600,false);
    line(url.replace(/^https:\/\//,''),1191,23,accent,400,false);
    return canvas;
  }
  save.hidden = false;
  save.addEventListener('click', async () => {
    if (save.disabled) return;
    save.disabled = true;
    try {
      await document.fonts.ready;
      const canvas = render();
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('PNG unavailable');
      const link = document.createElement('a');
      link.download = 'BL3OS-' + (work === 'poem' ? 'A-Step-in-the-Fog' : 'Crown-Prince') + (ar ? '-AR' : '-EN') + '.png';
      link.href = URL.createObjectURL(blob);
      link.textContent = ar ? 'فتح البطاقة' : 'Open card';
      feedback.replaceChildren(link);
      link.click();
      setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 180000);
    } catch {
      feedback.textContent = ar ? 'تعذّر حفظ البطاقة. يمكنك نسخ المرجع.' : 'Could not save this card. You can still copy the citation.';
    } finally { save.disabled = false; }
  });
})();
