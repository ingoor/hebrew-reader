/* Checks the sync of recent texts and files with simulated devices, a simulated sheet and a simulated Google Drive that run the real Code.gs.
   Needs Node.js, Playwright, and jszip@3.10.1 and @mozilla/readability@0.5.0 from npm (NODE_PATH may point to them).
   Run: node google-sheet/test/texts.test.js <path to hebrew-reader.html>. Nothing is sent to Google. */
const path=require('path'),fs=require('fs'),http=require('http'),OUT=fs.mkdtempSync(path.join(require('os').tmpdir(),'texts-test-'));
const APP=path.resolve(process.argv[2]||path.join(__dirname,'../../../ingoor.github.io/hebrew-reader.html'));
const {chromium}=require('playwright'),JSZip=require('jszip');
const zipLib=fs.readFileSync(require.resolve('jszip/dist/jszip.min.js')),readLib=fs.readFileSync(require.resolve('@mozilla/readability/Readability.js'));
const G=require('./fake-google-sheet')(),ID='AKfycbTESTTESTTESTTESTTEST',KEY=G.props.KEY,URL0='http://localhost:8124/hebrew-reader.html';
let n=0,offline=false,oldScript=false,log=[],version=1;const ok=(c,m)=>{n++;console.log((c?'ok   ':'FAIL ')+m);if(!c)process.exitCode=1};
const live=()=>G.texts().filter(r=>!r.del),row=t=>G.texts().find(r=>r.title===t),stored=()=>Object.values(G.files).filter(f=>f.data&&!f.trashed);
const para=(w,n=60)=>Array.from({length:n},(_,i)=>'<p>'+w+' '+i+' '+'ילד הולך לבית הספר ואומר שלום לכולם. '.repeat(4)+'</p>').join('');
(async()=>{
 const srv=http.createServer((q,r)=>{r.setHeader('content-type','text/html;charset=utf-8');r.end(fs.readFileSync(APP))}).listen(8124);
 const b=await chromium.launch();
 const zip=new JSZip();zip.file('META-INF/container.xml','<container><rootfiles><rootfile full-path="c.opf"/></rootfiles></container>');
 zip.file('c.opf','<package><manifest>'+[0,1,2,3].map(i=>`<item id="s${i}" href="s${i}.xhtml" media-type="application/xhtml+xml"/>`).join('')+'</manifest><spine>'+[0,1,2,3].map(i=>`<itemref idref="s${i}"/>`).join('')+'</spine></package>');
 for(const i of [0,1,2,3])zip.file(`s${i}.xhtml`,'<html><body><h1>פרק '+(i+1)+'</h1>'+para('ספר')+'</body></html>');
 zip.file('big.bin',require('crypto').randomBytes(9e6));const book=await zip.generateAsync({type:'nodebuffer'});
 const device=async(opt={},init=()=>{})=>{const c=await b.newContext({viewport:{width:1000,height:700},...opt});await c.addInitScript(init);await c.addInitScript(()=>{if(location.protocol==='http:'&&!localStorage.getItem('hv'))localStorage.setItem('hv',JSON.stringify([{id:1,word:'שלום',k:'שלום',tr:'hello',added:1766600000000,archived:false}]))});
  await c.route(u=>!u.href.startsWith('http://localhost'),async r=>{const q=r.request(),u=q.url();
   if(u.includes('jszip'))return r.fulfill({contentType:'text/javascript',body:zipLib});
   if(u.includes('Readability'))return r.fulfill({contentType:'text/javascript',body:readLib});
   if(offline)return r.abort();
   if(u.includes('r.jina.ai'))return p.noWeb?r.abort():r.fulfill({headers:{'access-control-allow-origin':'*'},contentType:'text/html;charset=utf-8',body:u.endsWith('/front')||/co\.il\/$/.test(u)?'<title>חדשות</title>'+Array.from({length:30},(_,i)=>'<a href="/a'+i+'">כותרת ארוכה מאוד על נושא חשוב מספר '+i+'</a>').join(''):'<html><head><title>כתבה</title><meta property="og:type" content="article"></head><body><article><h1>כתבה</h1>'+para('גרסה'+version)+'</article></body></html>'});
   if(u.includes('script.google.com')){const sent=JSON.parse(q.postData());if(oldScript)delete sent.texts;const a=JSON.parse(G.post(JSON.stringify(sent)));log.push({p,q:sent,a});if(p.slow)await new Promise(r=>setTimeout(r,p.slow));
    return r.fulfill({headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:JSON.stringify(a)}).catch(()=>{})}
   return r.abort()});
  const p=await c.newPage();p.setDefaultTimeout(4000);p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('console',m=>{if(m.type()==='warning'&&/^(Sync|Text)/.test(m.text())&&!/fetch|broken/.test(m.text()))p.errs.push(m.text())});p.on('dialog',d=>d.accept());
  p.start=async()=>{await p.goto('about:blank');await p.goto(URL0);await p.idle()};
  p.idle=async()=>{await p.waitForTimeout(150);await p.waitForFunction(()=>document.querySelector('#synBtn').dataset.sync!=='busy',null,{timeout:15000}).catch(()=>{});await p.waitForTimeout(100)};
  p.l=()=>p.evaluate(()=>recents());p.e=async t=>(await p.l()).find(e=>e.title===t);
  p.z=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('hsy')));
  p.sync=async()=>{await p.evaluate(()=>{sync.kick(0)});await p.idle()};
  p.connect=async()=>{await p.goto('about:blank');await p.goto(URL0+'#sync='+ID+'.'+KEY);await p.waitForSelector('#syn[open]');await p.click('#synB button.p');await p.waitForTimeout(300);await p.idle();await p.click('#synX')};
  p.paste=async(t,w)=>{await p.evaluate(([t,h])=>openPasted(h,'paste-'+Date.now(),false,t),[t,para(w)]);await p.waitForTimeout(100)};
  p.read=async(y=1500)=>{await p.mouse.move(500,400);await p.mouse.wheel(0,y);await p.waitForTimeout(650)};
  p.at=()=>p.evaluate(()=>cur());p.text=()=>p.evaluate(()=>document.querySelector('#reader').textContent);
  p.told=re=>p.waitForFunction(s=>{const t=document.querySelector('#toast');return t.style.display==='block'&&t.textContent.includes(s)},re,{timeout:3000}).then(()=>true,()=>false);
  p.toast=()=>p.evaluate(()=>{const t=document.querySelector('#toast');return t.style.display==='block'?t.textContent:''});
  p.hide=h=>p.evaluate(h=>{Object.defineProperty(document,'hidden',{value:h,configurable:true});document.dispatchEvent(new Event('visibilitychange'))},h);
  await p.goto(URL0);await p.waitForTimeout(200);return p};
 const near=(a,b)=>a&&b&&a.i===b.i&&Math.abs(a.f-b.f)<.02;

 const A=await device(),B=await device();
 await A.paste('סיפור א','אחד');await A.read();
 await A.setInputFiles('#fileIn',{name:'ספר גדול.epub',mimeType:'application/epub+zip',buffer:book});await A.waitForTimeout(700);await A.evaluate(()=>goto(2,.3));await A.read(600);
 await B.paste('סיפור ב','שתיים');
 await A.connect();ok(live().length===2&&stored().length===2,'first device: list in the sheet, both texts in Drive');
 const f=stored().find(f=>/epub/.test(f.name));ok(f&&f.data.equals(book)&&f.name==='ספר גדול.epub','a book of 9 MB arrives in parts and unchanged, with its name');
 ok(stored().find(f=>f.name==='סיפור א.html')?.data.toString().startsWith('<!doctype html>'),'a pasted text is a readable file');
 ok(G.files[G.props.FOLDER].name==='Hebrew Reader texts'&&stored().every(f=>f.parents[0]===G.props.FOLDER),'all files are in one folder');
 await B.connect();ok((await B.l()).length===3&&(await B.l()).every(e=>!e.away),'second device: joined list, contents loaded');
 ok(/ספר גדול/.test(await B.toast())||(await B.toast()).startsWith('Connected'),'second device is told');
 await A.sync();ok((await A.e('סיפור ב'))&&!(await A.e('סיפור ב')).away,'and back');
 await B.evaluate(()=>goRecent(recents().find(e=>e.kind==='epub').id));await B.waitForTimeout(600);ok(near(await B.at(),await A.at())&&(await B.at()).i>=2,'the book opens at the place where the other device stopped');
 await B.sync();await A.sync();await B.sync();const c0=log.length;await A.sync();await B.sync();ok(log.length===c0+2&&log.slice(c0).every(l=>!l.a.texts.items),'quiet when nothing changed');

 // position goes on by itself when the text is open on both
 await A.evaluate(()=>goRecent(recents().find(e=>e.kind==='epub').id));await A.waitForTimeout(400);await A.evaluate(()=>{acted=true;return goto(3,.1)});await A.read(300);await A.sync();
 await B.hide(true);await B.hide(false);await B.sync();ok(near(await B.at(),await A.at())&&/Continued/.test(await B.toast()),'open on both, untouched: moves to the new place');
 // reading on both before syncing
 await A.evaluate(()=>{acted=true;return goto(1,.2)});await A.read(200);await A.sync();const a1=await A.at();await B.evaluate(()=>goto(0,.5));await B.read(300);const b1=await B.at();await B.sync();
 ok(near(await B.at(),b1)&&/another device/.test(await B.toast()),'reading here is not interrupted; the other place is offered');
 ok(row('ספר גדול.epub').i===b1.i,'the most recent reading counts');
 await B.click('#toast button');await B.waitForTimeout(500);ok(near(await B.at(),a1),'and can be taken with a tap');
 // read on here while the answer is on its way
 await B.sync();await A.sync();await A.evaluate(()=>{acted=true;return goto(3,.4)});await A.read(200);await A.sync();const a2=await A.at();
 await B.evaluate(()=>{document.querySelector('#toast').style.display='none';acted=true});B.slow=1500;await B.evaluate(()=>{sync.kick(0)});await B.waitForTimeout(200);await B.read(900);const b2=await B.at();await B.waitForTimeout(1500);B.slow=0;await B.idle();
 ok(near(await B.at(),b2)&&/another device/.test(await B.toast()),'read on during a slow answer: the other place is still offered');

 // starting the app does not make its text the newest
 await B.sync();await A.sync();await A.paste('סיפור ג','שלוש');await A.sync();const was=await B.e('ספר גדול.epub');await B.start();
 ok((await B.e('ספר גדול.epub')).at===was.at,'starting the app does not count as reading');
 ok(await B.told('סיפור ג'),'the newer text is offered at the start');await B.click('#toast button');await B.waitForTimeout(400);ok(/שלוש/.test(await B.text()),'and opens with a tap');
 // app goes to the background
 await B.read(2000);await B.hide(true);await B.waitForTimeout(400);ok(row('סיפור ג').pu>0&&row('סיפור ג').f>0,'the place is sent when the app is left');await B.hide(false);

 // web pages
 await A.evaluate(()=>openUrl('https://news.co.il/item'));await A.waitForTimeout(400);await A.evaluate(()=>openUrl('https://news.co.il/'));await A.waitForTimeout(400);await A.sync();
 ok(row('חדשות').front&&!row('חדשות').file&&row('כתבה').file,'an article is stored, a front page is not');
 B.noWeb=true;await B.sync();await B.evaluate(()=>goRecent('u:https://news.co.il/item'));await B.waitForTimeout(400);ok(/גרסה1/.test(await B.text()),'an article opens on the other device without the web');B.noWeb=false;
 await B.evaluate(()=>goRecent('u:https://news.co.il/'));await B.waitForTimeout(500);ok(/כותרת/.test(await B.text()),'a front page is fetched fresh there');
 version=2;await A.evaluate(()=>openUrl('https://news.co.il/item'));await A.waitForTimeout(400);await A.sync();await B.sync();await B.evaluate(()=>goRecent('u:https://news.co.il/item'));await B.waitForTimeout(400);
 ok(/גרסה2/.test(await B.text())&&stored().filter(f=>f.name==='כתבה.html').length===1,'an article fetched again replaces the old copy');

 // removing
 await B.evaluate(()=>{showRecents()});await B.click('#recL li:has-text("סיפור א") .q');await B.click('#recX');await B.sync();await A.sync();
 ok(!(await A.e('סיפור א'))&&row('סיפור א').del&&G.sheets.Texts.c.find(r=>r[0]==='סיפור א')[7]==='removed'&&!stored().some(f=>f.name==='סיפור א.html'),'removed everywhere, file in the bin');
 ok(await A.evaluate(()=>idb(false,'r:x').then(()=>true)),'browser storage works');
 await A.paste('סיפור א','אחד');await A.sync();await B.sync();ok(!!(await B.e('סיפור א'))&&!(await B.e('סיפור א')).away,'opened again after removal: back everywhere');
 offline=true;await A.evaluate(()=>{const e=recents().find(e=>e.title==='סיפור ב');forget(e.id)});await B.waitForTimeout(30);await B.evaluate(()=>goRecent(recents().find(e=>e.title==='סיפור ב').id));await B.waitForTimeout(300);await B.read();offline=false;
 await A.sync();await B.sync();await A.sync();ok(!!(await A.e('סיפור ב')),'read on one device after it was removed on another: stays');

 // file deleted in Drive, folder deleted in Drive
 Object.values(G.files).find(f=>f.name==='סיפור ג.html'&&!f.trashed).trashed=true;const C=await device();await C.connect();ok((await C.e('סיפור ג')).away,'a file deleted in Drive is noticed');
 await C.evaluate(()=>{showRecents()});await C.screenshot({path:OUT+'/list.png'});await C.click('#recX');
 await A.sync();await C.sync();await C.evaluate(()=>goRecent(recents().find(e=>e.title==='סיפור ג').id));await C.waitForTimeout(600);ok(/שלוש/.test(await C.text()),'and sent again by a device that has it');
 delete G.files[G.props.FOLDER];await A.paste('סיפור ד','ארבע');await A.sync();ok(G.files[G.props.FOLDER]&&row('סיפור ד').file,'a missing folder is made again');

 // mobile data: books wait, but open on request
 const M=await device({viewport:{width:412,height:860},isMobile:true,hasTouch:true},()=>{Object.defineProperty(navigator,'connection',{value:{type:'cellular'}})});await M.connect();
 ok((await M.e('ספר גדול.epub')).away&&!(await M.e('סיפור ד')).away,'mobile data: texts load, books wait');
 await M.evaluate(()=>{showRecents()});await M.screenshot({path:OUT+'/phone.png'});await M.click('#recL li:has-text("ספר גדול") .go');await M.waitForTimeout(2500);ok(/פרק/.test(await M.text()),'the book loads when it is opened');
 await M.evaluate(()=>document.querySelector('#synBtn').click());await M.waitForTimeout(200);await M.screenshot({path:OUT+'/dialog.png'});await M.click('#synX');
 // offline and not here yet
 const D=await device({},()=>{Object.defineProperty(navigator,'connection',{value:{type:'cellular'}})});await D.connect();offline=true;await D.evaluate(()=>goRecent(recents().find(e=>e.kind==='epub').id));await D.waitForTimeout(500);
 ok(/no connection/.test(await D.text())&&!!(await D.e('ספר גדול.epub')),'without a connection: a clear message, and the item stays');offline=false;

 // more than 20
 await D.evaluate(async()=>{for(let i=0;i<18;i++)await openPasted('<p>שורה '+i+'</p>','paste-'+i,false,'קצר '+i)});await D.sync();await A.sync();
 ok(live().length===20&&(await A.l()).length===20&&stored().length<=20,'the 20 newest stay, older files leave Drive ('+live().length+', '+stored().length+')');
 const la=(await A.l()).map(e=>e.title).join(),ld=(await D.l()).map(e=>e.title).join();ok(la===ld,'same order on all devices');
 // row removed by hand
 G.sheets.Texts.c=G.sheets.Texts.c.filter(r=>r[0]!=='קצר 3');G.props.TREV=String(+G.props.TREV+1);await D.sync();await D.sync();ok(!!row('קצר 3'),'a row removed by hand comes back');

 // problem in Drive does not stop the vocabulary
 await A.evaluate(()=>{vocab.push({id:1,word:'שמש',k:'שמש',tr:'sun',added:Date.now(),archived:false});save()});const tab=G.sheets.Texts;G.sheets.Texts={getLastRow(){throw Error('broken')}};await A.sync();
 ok(G.row('שמש')&&/broken/.test((await A.z()).terr)&&await A.evaluate(()=>document.querySelector('#synBtn').dataset.sync)==='error','a problem with the texts is shown and does not stop the vocabulary');G.sheets.Texts=tab;await A.sync();ok(!(await A.z()).terr,'and goes away');
 // script not updated yet
 oldScript=true;const E=await device();await E.paste('סיפור ה','חמש');await E.connect();ok((await E.z()).told===1&&await E.evaluate(()=>document.querySelector('#synBtn').dataset.sync)==='on'&&(await E.evaluate(()=>vocab.length))>0,'old script: vocabulary syncs, texts wait');
 await E.click('#synBtn');ok(/has to be updated/.test(await E.textContent('#synB')),'old script: the window says so');oldScript=false;await E.click('#synB button.p');await E.waitForTimeout(300);await E.idle();await E.click('#synX');ok(!!row('סיפור ה'),'after the update, Sync now starts the texts');
 // disconnect
 await M.sync();await M.evaluate(()=>{const e=recents()[1];idb(true,'r:'+e.id);const l=recents();l[1].away=true;ls.set('hrec',JSON.stringify(l))});await M.evaluate(()=>document.querySelector('#synBtn').click());await M.click('#synB button:has-text("Disconnect")');ok((await M.l()).every(e=>!e.away||e.kind==='url'),'disconnected: only texts that are here stay in the list');
 // hostile content is cleaned
 const s=Object.values(G.files).find(f=>f.name==='סיפור ה.html');s.data=Buffer.from(s.data.toString().replace('<p>','<img src=x onerror="window.bad=1"><script>window.bad=1</script><p>'));const F=await device();await F.connect();await F.evaluate(()=>goRecent(recents().find(e=>e.title==='סיפור ה').id));await F.waitForTimeout(400);
 ok(/חמש/.test(await F.text())&&!(await F.evaluate(()=>window.bad)),'code in a stored text does not run');
 const errs=[A,B,C,D,E,F,M].flatMap(p=>p.errs).filter(e=>!/pdfjs/.test(e));ok(!errs.length,'no page errors '+errs.join('|'));
 await b.close();srv.close();console.log(n+' checks. Pictures: '+OUT);
})().catch(e=>{console.error(e);process.exit(1)});
