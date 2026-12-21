const path=require('node:path'),fs=require('node:fs'),{chromium}=require('playwright-core');
const root=path.resolve(__dirname,'..');
const pages={home:'/',cv:'/cv/',en:'/cv/en/',poems:'/poems/',homeen:'/en/',poemsen:'/poems/en/',ded:'/poems/crown-prince/',deden:'/poems/en/crown-prince/',press:'/press/',pressen:'/en/press/'};
const widths=(process.env.WIDTHS||'320,360,390,430,610,720,760,761,820,940,980,1001,1024,1280,1500,1920,3840,7680').split(',').map(Number);
const out=path.join(__dirname,process.env.SHOTS||'shots');
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage']});
 try {
 const ctx=await browser.newContext({locale:'ar-SA',serviceWorkers:'block',deviceScaleFactor:1,colorScheme:'dark'});
 await ctx.route('**/*',async route=>{
   const {origin,pathname}=new URL(route.request().url());
   if(origin!=='https://bl3os.com')return route.abort();
   const f=path.resolve(root,'.'+decodeURIComponent(pathname)+(pathname.endsWith('/')?'index.html':''));
   if(!f.startsWith(root+'/')||!fs.existsSync(f))return route.fulfill({status:404,body:'Missing'});
   return route.fulfill({path:f});
 });
 let bad=0; const results=[];
 async function test(key) {
  const p=await ctx.newPage();const network=new Set();
  p.on('pageerror',e=>network.add(e.message));
  p.on('response',r=>{if(r.status()>=400)network.add(r.status()+' '+r.url())});
  for(const width of widths){
   const height=width===390?844:width===320?700:width===768?1024:width>=1920?Math.round(width*9/16):900;
   await p.setViewportSize({width,height});
   await p.goto('https://bl3os.com'+pages[key],{waitUntil:'load'});
   await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(i=>i.loading!=='lazy').map(i=>i.decode().catch(()=>{})));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
   const data=await p.evaluate(({key,width})=>{
    const all=sel=>[...document.querySelectorAll(sel)], rect=e=>e.getBoundingClientRect(),visible=e=>rect(e).height>0&&rect(e).width>0&&getComputedStyle(e).visibility!=='hidden',label=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:e.className&&typeof e.className==='string'?'.'+e.className.trim().replaceAll(' ','.'):'')+':'+(e.textContent||'').trim().slice(0,30);
    const textRows=e=>{let r=document.createRange();r.selectNodeContents(e);return [...new Set([...r.getClientRects()].filter(r=>r.width>1).map(r=>Math.round(r.y+r.height/2)).sort((a,b)=>a-b).filter((y,i,a)=>!i||y-a[i-1]>7))].length};
    const bylines=all('p.poet'),issues=[];
    const english=['en','homeen','poemsen','deden','pressen'].includes(key);
    const namesByline=bylines.map(e=>e.textContent.trim());
    if(bylines.length!==({home:1,cv:0,en:0,poems:1,homeen:2,poemsen:1,ded:1,deden:2,press:0,pressen:0}[key])||bylines.length&&(!namesByline.includes('الشاعر محمد ناهض آل بلعوس')||!visible(bylines[0])))issues.push('wrong or hidden poet');
    if(key==='homeen'&&!namesByline.includes('Poet Mohammed Nahed Al Balous'))issues.push('wrong English byline');
    if(![...document.fonts].some(f=>f.family.includes('IBM Plex Sans Arabic')&&f.status==='loaded'))issues.push('missing local sans fallback');
    if(!all('header .brand img')[0].naturalWidth)issues.push('missing mark');
    const  warnings=[],nav=all('header nav a'),live=nav.filter(visible),names=live.map(e=>e.innerText);
    const doc=document.documentElement,flow=doc.scrollWidth-doc.clientWidth;
    if(flow>1)issues.push('page overflow '+flow);
    const over=all('body *').filter(e=>visible(e)&&!e.closest('.skip')&&(rect(e).left < -1 || rect(e).right>width+1 || (e.clientWidth>0 && e.scrollWidth-e.clientWidth>2 && getComputedStyle(e).display!=='inline'))).map(label);
    if(over.length)issues.push('overflow '+over.slice(0,6).join(' | '));
    if(!nav.length||live.length!==nav.length)issues.push('nav '+live.length+'/'+nav.length+' shown');
    const wr=live.filter(e=>textRows(e)>1).map(label);if(wr.length)issues.push('nav wrap '+wr.join(' | '));
    const navrows=new Set(live.map(e=>Math.round(rect(e).top/5))).size;
    if(navrows>1)warnings.push('nav across '+navrows+' rows');
    const links=all('header a').filter(visible);
    const overlaps=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
    for(const [i,a] of links.entries())for(const b of links.slice(i+1))if(overlaps(rect(a),rect(b)))issues.push('header collision '+label(a)+' '+label(b));
    for(const h of all('h1,h2,h3,header a'))if(visible(h)&&h.clientHeight>1&&h.scrollHeight>h.clientHeight+3&&getComputedStyle(h).overflowY==='hidden')issues.push('cropped '+label(h));
    let rows=all('h1,h2').filter(visible).map(e=>[label(e),textRows(e)]);
    let verse=all('.verse span').map(e=>textRows(e));if(verse.some(v=>v>1))warnings.push('verse wraps '+verse.join(','));
    if((key==='home'||key.startsWith('ded'))&&verse.length!==8)issues.push('verse spans '+verse.length);
    const courses=all('ul.course-list > li').length;
    if(['cv','en'].includes(key)){
      if(courses!==31)issues.push('courses '+courses);
      const dest=key==='cv'?'/cv/en/':'/cv/';
      if(!live.some(a=>a.pathname===dest))issues.push('missing language switch');
    }
    if(!document.documentElement.lang.startsWith(english?'en':'ar')||doc.dir!==(english?'ltr':'rtl'))issues.push('lang/dir');
    for(const a of all('a[href]'))if(a.origin===location.origin&&a.pathname===location.pathname&&a.hash&&!document.getElementById(decodeURIComponent(a.hash.slice(1))))issues.push('missing '+a.hash);
    const alt={home:'/en/',homeen:'/',poems:'/poems/en/',poemsen:'/poems/',ded:'/poems/en/crown-prince/',deden:'/poems/crown-prince/',press:'/en/press/',pressen:'/press/',cv:'/cv/en/',en:'/cv/'}[key];
    if(!live.some(e=>e.pathname===alt))issues.push('missing alternate');
    if(key.startsWith('poems')){
      if(all('article').length!==1||all('article#khatwa .poem p span').length!==10)issues.push('poetry corpus');
      if(/janah|baloot|البلوت|جناح/.test(document.documentElement.innerHTML))issues.push('retired text');
    }
    for(const img of all('img').filter(visible))if(!img.naturalWidth&&img.loading!=='lazy')issues.push('img '+img.getAttribute('src'));
    const fonts=[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family);
    if(!getComputedStyle(document.body).fontFamily.includes('-apple-system'))issues.push('platform preference '+getComputedStyle(document.body).fontFamily);
    if(visible(all('h1')[0])&&all('.poet a,.verse span,#khatwa .poem span,header .brand-copy span[lang=ar],h1,#tribute-title').some(e=>!getComputedStyle(e).fontFamily.includes('apple-system')))issues.push('inconsistent type');
    if(width<=760&&!english)for(const line of all('.verse span,#khatwa .poem p span')){
       if(getComputedStyle(line).textAlign!=='center')issues.push('alignment');
       if(textRows(line)>1)warnings.push('line wrapped '+line.textContent)
    }
    if(width<=760&&key==='home'&&textRows(all('#tribute-title')[0])>1)warnings.push('hero title wrap');
    if(width<=760&&all('.artwork img').some(i=>i.currentSrc.includes('-8k.')))issues.push('excess mobile size');
    const brand=document.querySelector('header a');
    return {key,width,flow,nav:names,rows,verse,courses,issues,warnings,fonts,headerH:Math.round(rect(document.querySelector('header')).height),brandFont:getComputedStyle(brand).fontFamily};
   },{key,width});
   if(width===390||width===1280||width===1920&&key==='home'||width===320&&!key.endsWith('en'))await p.screenshot({path:path.join(out,key+'-'+width+'.png'),animations:'disabled'});
   if([320,390,430].includes(width)&&key==='home'){
    const h=await p.locator('h1').evaluate(e=>Math.ceil(e.getBoundingClientRect().bottom)+80);
    await p.setViewportSize({width,height:Math.max(h,1350)});
    await p.evaluate(()=>document.fonts.ready);
    await p.screenshot({path:path.join(out,'home-'+width+'-tall.png'),animations:'disabled'});
   }
   if(key.startsWith('poems')||key==='homeen') {
    const overflow=await p.evaluate(()=>{for(let d of document.querySelectorAll('details'))d.open=true; return document.documentElement.scrollWidth>innerWidth+1});
    if(overflow)data.issues.push('open readings overflow');
   }
   if(width===390&&['poems','home','en'].includes(key)){
     const link=p.locator('a.artwork').first();
     await link.click({timeout:4500});
     await p.locator('.focus-view[open]').waitFor({timeout:4500});
     const view=await p.evaluate(async()=>{
       const img=document.querySelector('.stage img');await img.decode();
       return [img.naturalWidth,img.naturalHeight,document.querySelector('.save').href.endsWith('8k.webp')];
     });
     if(!view.includes(7680)||!view[2])data.issues.push('viewer size '+view.join());
     await p.locator('.stage img').click({timeout:2500});
     if(!await p.locator('.stage.zoom').count())data.issues.push('zoom');
     await p.keyboard.press('Escape');
     if(await p.locator('dialog[open]').count())data.issues.push('close');
     console.log('Viewer',key,view);
   }
   if(!await p.locator('footer a.imprint').isVisible())data.issues.push('rights link');
   if(width===390 && key.startsWith('press')){
     await p.locator('.copy-button').click({timeout:3000});
     await p.waitForFunction(()=>document.querySelector('#feedback').textContent.length>0,null,{timeout:4000});
     if(!await p.locator('#rights').isVisible())data.issues.push('missing permissions');
   }
   if(width===390 && /^(home|poems|ded)/.test(key)){
     await p.locator('.copy-cite').click({timeout:3000});
     await p.waitForFunction(()=>document.querySelector('.edition [role=status]').textContent.length>0,null,{timeout:4000});
     const waiting=p.waitForEvent('download',{timeout:12000});
     await p.locator('.save-card').click({timeout:3000});
     const d=await waiting;
     const f=path.join(out,'card-'+key+'.png');
     await d.saveAs(f);
     const b=fs.readFileSync(f);
     if(b.readUInt32BE(16)!==3072||b.readUInt32BE(20)!==3840||b.length<50000)data.issues.push('card export invalid');
     console.log('Card tested',key,b.length);
   }
   data.issues.push(...network);network.clear();
   if(data.issues.length)bad++;
   results.push(data);console.log(key,width,'head:'+data.headerH,'nav:'+data.nav.length, data.issues.length?'FAIL '+data.issues.join(', '):'PASS',data.warnings.join(' | '));
  }
  if(key==='home') {
    await p.setViewportSize({width:1280,height:900});
    await p.evaluate(()=>document.fonts.ready);
    const buffer=await p.locator('header .brand').screenshot();
    fs.writeFileSync(path.join(out,'wordmark.png'),buffer);
    console.log('Wordmark rendered:',buffer.length,'bytes');
  }
  await p.close();
 }
 for(const k of [['home','poems'],['cv','en'],['homeen','poemsen'],['ded','deden'],['press','pressen']])await Promise.all(k.map(test));
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
 console.log(results.length+' checks; '+bad+' failed; '+out);if(bad)process.exitCode=1;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=2});
