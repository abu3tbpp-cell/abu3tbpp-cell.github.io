const path=require('node:path'),fs=require('node:fs'),{chromium}=require('playwright-core');
const root=path.resolve(__dirname,'..');
const pages={home:'/',cv:'/cv/',en:'/cv/en/',poems:'/poems/'};
const widths=(process.env.WIDTHS||'320,375,390,414,761,820,1024,1170,1280,1440').split(',').map(Number);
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
   const height=width===390?930:width===320?710:width===768?1024:1310;
   await p.setViewportSize({width,height});
   await p.goto('https://bl3os.com'+pages[key],{waitUntil:'load'});
   await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(i=>i.loading!=='lazy').map(i=>i.decode().catch(()=>{})));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
   const data=await p.evaluate(({key,width})=>{
    const all=sel=>[...document.querySelectorAll(sel)], rect=e=>e.getBoundingClientRect(),visible=e=>rect(e).height>0&&rect(e).width>0&&getComputedStyle(e).visibility!=='hidden',label=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:e.className&&typeof e.className==='string'?'.'+e.className.trim().replaceAll(' ','.'):'')+':'+(e.textContent||'').trim().slice(0,30);
    const textRows=e=>{let r=document.createRange();r.selectNodeContents(e);return [...new Set([...r.getClientRects()].filter(r=>r.width>1).map(r=>Math.round(r.y+r.height/2)).sort((a,b)=>a-b).filter((y,i,a)=>!i||y-a[i-1]>7))].length};
    const bylines=all('p.poet'),issues=[];
    if(bylines.length!==({home:1,cv:0,en:0,poems:3}[key])||bylines.some(e=>!visible(e)||e.textContent.trim()!=='الشاعر محمد ناهض آل بلعوس'))issues.push("wrong or hidden poet");
    if(![...document.fonts].some(f=>f.family.includes('Alexandria')&&f.status==='loaded'))issues.push('missing Alexandria');
    if(!all('header .brand img')[0].naturalWidth)issues.push('missing mark');
    const  warnings=[],nav=all('header nav a'),live=nav.filter(visible),names=live.map(e=>e.innerText);
    if(document.querySelectorAll('header').length!==1||document.querySelectorAll('header .brand').length!==1)issues.push("repeated masthead");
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
    if(key==='home'&&verse.length!==8)issues.push('verse spans '+verse.length);
    const courses=all('ul.course-list > li').length;
    if(['cv','en'].includes(key)){
      if(courses!==31)issues.push('courses '+courses);
      const dest=key==='cv'?'/cv/en/':'/cv/';
      if(!live.some(a=>a.pathname===dest))issues.push('missing language switch');
    }
    if(!document.documentElement.lang.startsWith(key==='en'?'en':'ar')||doc.dir!==(key==='en'?'ltr':'rtl'))issues.push('lang/dir');
    for(const a of all('a[href]'))if(a.origin===location.origin&&a.pathname===location.pathname&&a.hash&&!document.getElementById(decodeURIComponent(a.hash.slice(1))))issues.push('missing '+a.hash);
    if(key==='poems')for(const id of ['khatwa','janah','baloot']){
      if(!document.querySelector('article#'+id)||!all('a[href="#'+id+'"]').some(visible))issues.push('poem target '+id);
    }
    for(const img of all('img').filter(visible))if(!img.naturalWidth&&img.loading!=='lazy')issues.push('img '+img.getAttribute('src'));
    const fonts=[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family);
    const brand=document.querySelector('header a');
    return {key,width,flow,nav:names,rows,verse,courses,issues,warnings,fonts,headerH:Math.round(rect(document.querySelector('header')).height),brandFont:getComputedStyle(brand).fontFamily};
   },{key,width});
   if(width===390||width===1280)await p.screenshot({path:path.join(out,key+'-'+width+'.png'),animations:'disabled'});
   if(width===390&&key==='home'){
    const h=await p.locator('h1').evaluate(e=>Math.ceil(e.getBoundingClientRect().bottom)+80);
    await p.setViewportSize({width,height:Math.max(h,1350)});
    await p.evaluate(()=>document.fonts.ready);
    await p.screenshot({path:path.join(out,'home-390-tall.png'),animations:'disabled'});
   }
   if(key==='poems') {
    const overflow=await p.evaluate(()=>{for(let d of document.querySelectorAll('details'))d.open=true; return document.documentElement.scrollWidth>innerWidth+1});
    if(overflow)data.issues.push('open readings overflow');
   }
   data.issues.push(...network);network.clear();
   if(data.issues.length)bad++;
   results.push(data);console.log(key,width,'head:'+data.headerH,'nav:'+data.nav.length, data.issues.length?'FAIL '+data.issues.join(', '):'PASS',data.warnings.join(' | '));
  }
  if(key==='home') {
    await p.setViewportSize({width:1280,height:900});
    await p.evaluate(()=>document.fonts.ready);
    await p.goto("https://bl3os.com/");
    await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})));});
    console.log("Header check",await p.evaluate(()=>[document.querySelectorAll("header").length,document.querySelector("#vision").nextElementSibling.id,document.elementFromPoint(innerWidth/2,850).closest("section")?.id]));
    const cdp=await ctx.newCDPSession(p);
    await cdp.send("Emulation.setDeviceMetricsOverride",{mobile:false,width:1440,height:1180,deviceScaleFactor:4});
    await p.evaluate(()=>document.fonts.ready);
    const b=await p.locator('header .brand').boundingBox();
    const buffer=await p.screenshot({clip:{x:Math.floor(b.x-31),y:1,width:Math.ceil(b.width+62),height:108}});
    fs.writeFileSync(path.join(out,'wordmark.png'),buffer);
    console.log('Wordmark rendered:',buffer.length,'bytes');
  }
  await p.close();
 }
 await Promise.all(Object.keys(pages).map(test));
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
 console.log(results.length+' checks; '+bad+' failed; '+out);if(bad)process.exitCode=1;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=2});
