/* Checks the sync of the Hebrew Reader with simulated devices and a simulated sheet that runs the real Code.gs.
   Needs Node.js and Playwright. Run: node google-sheet/test/sync.test.js <path to hebrew-reader.html>
   Without a path, the app is expected in ../ingoor.github.io next to this repo. Nothing is sent to Google. */
const path=require('path'),OUT=require('fs').mkdtempSync(path.join(require('os').tmpdir(),'sync-test-'));
const APP=path.resolve(process.argv[2]||path.join(__dirname,'../../../ingoor.github.io/hebrew-reader.html'));
const {chromium}=require('playwright'),assert=require('assert'),http=require('http'),fs=require('fs');
const G=require('./fake-google-sheet')();const ID='AKfycbTESTTESTTESTTESTTEST',KEY=G.props.KEY;
let n=0,offline=false,log=[];const ok=(c,m)=>{n++;console.log((c?'ok   ':'FAIL ')+m);if(!c)process.exitCode=1};
const W=(word,tr,x={})=>({id:Math.random(),word,k:word.replace(/[\u0591-\u05C7]/g,''),tr,added:1766600000000,archived:false,...x});
const S=(n,i=5)=>({st:1,p:0,d:Date.now()+864e5,i,e:2.5,n,l:0,x:0});
(async()=>{
 const srv=http.createServer((q,r)=>{r.setHeader('content-type','text/html;charset=utf-8');r.end(fs.readFileSync(APP))}).listen(8123);
 const b=await chromium.launch();
 const device=async(vocab,hts,opt={})=>{const c=await b.newContext({viewport:{width:1200,height:800},...opt});
  await c.addInitScript(([v,h])=>{if(!localStorage.getItem('hv')){localStorage.setItem('hv',v);localStorage.setItem('hts',h)}},[JSON.stringify(vocab),JSON.stringify(hts||{})]);
  await c.route(u=>!u.href.startsWith('http://localhost'),async r=>{const u=r.request().url();
   if(u.includes('script.google.com')&&!offline){if(!u.includes(ID))return r.fulfill({status:200,body:'<html>'});const a=G.post(r.request().postData());log.push([JSON.parse(r.request().postData()),JSON.parse(a)]);
    return r.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:a})}
   return r.abort()});
  const p=await c.newPage();p.setDefaultTimeout(3000);p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));await p.goto('http://localhost:8123/hebrew-reader.html');
  p.v=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('hv')));p.w=async k=>(await p.v()).find(v=>v.k===k);
  p.z=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('hsy')));
  p.sync=async()=>{await p.evaluate(()=>{sync.kick(0)});await p.waitForTimeout(250)};
  p.connect=async()=>{await p.goto('http://localhost:8123/hebrew-reader.html#sync='+ID+'.'+KEY);await p.waitForSelector('#syn[open]');p.hash=await p.evaluate(()=>location.hash);
   p.before=log.length;await p.click('#synB button.p');await p.waitForTimeout(500);await p.click('#synX')};
  p.ed=(k,f)=>p.evaluate(([k,f])=>{const v=vocab.find(v=>v.k===k);Object.assign(v,f);for(const x in f)if(f[x]===null)delete v[x];save()},[k,f]);
  return p};
 const today=await (async()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})();
 const A=await device([W('שלום','hello',{s:S(3)}),W('בית','house',{note:'A note'}),W('=1','x'),W('ספר','=SUM(1,2)'),W('עץ','12')],{[today]:{n:4,ok:3,nw:2}});
 const B=await device([W('שָׁלוֹם','peace',{s:S(30),ctx:'שלום לך'}),W('בית','home',{archived:true}),W('ים','sea')],{[today]:{n:6,ok:6,nw:1}});
 await A.connect();ok(A.hash===''&&A.before===log.length-1,'link leaves the address bar; nothing sent before Connect');
 ok(G.rows().length===5,'A: 5 rows in sheet');ok(G.row('ספר')[1]==='=SUM(1,2)'&&G.row('עץ')[1]==='12','formula-like text and numbers stay text');
 await B.connect();await A.sync();
 let a=await A.v(),bb=await B.v();ok(a.length===6&&bb.length===6,'both have the union of 6 words ('+a.length+','+bb.length+')');
 let w=await A.w('שלום');ok(w.s.n===30&&w.tr==='hello'&&w.ctx==='שלום לך'&&w.word==='שָׁלוֹם','merge: more practised progress wins, gaps filled, vowels kept');
 w=await B.w('בית');ok(w.note==='A note'&&w.archived,'merge: note filled, archived kept');
 ok(await A.evaluate(()=>sync.others(Object.keys(JSON.parse(localStorage.hts))[0]).n)===6,'A sees 6 answers of B');
 await B.click('#trBtn').catch(()=>{});ok((await B.textContent('.ttiles')).includes('10 /'),'B trainer shows 10 answers today');await B.click('#trX');
 let c0=log.length;await A.sync();await B.sync();ok(log.slice(c0).every(l=>l[1].items.length===0&&l[1].days.length===0),'quiet when nothing changed');
 const rev=G.props.REV;await A.sync();ok(G.props.REV===rev,'revision stable');
 // edits
 await A.ed('ים',{tr:'ocean'});await A.sync();await B.sync();ok((await B.w('ים')).tr==='ocean','edit A -> B');
 await B.evaluate(()=>{vocab=vocab.filter(v=>v.k!=='עץ');save()});await B.sync();await A.sync();ok(!(await A.w('עץ'))&&G.row('עץ')[3]==='deleted','delete B -> A, row kept as deleted');
 // offline conflict: later wins, regardless of arrival order
 offline=true;await A.ed('ים',{tr:'older'});await A.waitForTimeout(30);await B.ed('ים',{tr:'newer'});await A.ed('ספר',{s:S(1)});await B.ed('ספר',{note:'n'});await A.sync();
 ok(/No connection/.test((await A.z()).err),'offline is reported');offline=false;
 await B.sync();await A.sync();await B.sync();ok((await A.w('ים')).tr==='newer'&&(await B.w('ים')).tr==='newer','later edit wins');
 w=await B.w('ספר');ok(w.s&&w.s.n===1&&w.note==='n'&&(await A.w('ספר')).note==='n','note and progress from different devices both survive');
 // edit vs delete
 offline=true;await A.evaluate(()=>{vocab=vocab.filter(v=>v.k!=='ספר');save()});await A.waitForTimeout(30);await B.ed('ספר',{tr:'book'});offline=false;
 await A.sync();await B.sync();await A.sync();ok((await A.w('ספר'))?.tr==='book','edit after a deletion brings the word back');
 // rename in the app
 await A.evaluate(()=>{const v=vocab.find(v=>v.k==='ספר');v.word=v.k='ספרים';save()});await A.sync();await B.sync();ok(!(await B.w('ספר'))&&(await B.w('ספרים')).tr==='book','rename moves over');
 // new word on both offline
 offline=true;await A.evaluate(()=>{vocab.push({id:1,word:'דג',k:'דג',tr:'fish',added:Date.now(),archived:false});save()});
 await B.evaluate(s=>{vocab.push({id:2,word:'דג',k:'דג',tr:'my fish',note:'swims',s,added:Date.now(),archived:false});save()},S(7));offline=false;
 await B.sync();await A.sync();await B.sync();w=await A.w('דג');ok(w.tr==='my fish'&&w.note==='swims'&&w.s.n===7&&(await B.w('דג')).s.n===7,'same new word on both: nothing lost');
 // by hand in the sheet
 G.row('ים')[1]='sea (hand)';G.row('דג')[3]='archived';G.sheets.Words.c.push(['חתול','cat']);G.row('ספרים')[0]='ספריה';G.sheets.Words.c.splice(1,G.rows().length,...G.rows().reverse());
 await A.sync();await B.sync();ok((await A.w('ים')).tr==='sea (hand)'&&(await B.w('דג')).archived&&(await B.w('חתול')).tr==='cat','hand edits in the sheet reach the devices, also after sorting');
 ok(!(await A.w('ספרים'))&&!!(await A.w('ספריה')),'word rewritten by hand');
 const r2=G.props.REV;await A.sync();await B.sync();ok(G.props.REV===r2,'hand edits are taken once');
 // row removed by hand returns with full sync
 G.sheets.Words.c=G.sheets.Words.c.filter(r=>r[10]!=='ים');await A.evaluate(()=>{document.querySelector('#synBtn').click();[...document.querySelectorAll('#synB button')].find(b=>b.textContent==='Sync now').click()});await A.waitForTimeout(300);await A.sync();ok(!!G.row('ים')&&!!(await A.w('ים')),'removed row is restored');
 await A.waitForTimeout(100);await A.screenshot({path:OUT+'/connected.png'});await A.click('#synX');
 // during a round
 await A.click('#trBtn');await A.evaluate(()=>{[...document.querySelectorAll('#trB button')].find(b=>/Start training|Extra/.test(b.textContent)).click()});await A.waitForTimeout(200);
 await B.ed('חתול',{tr:'tomcat'});await B.evaluate(()=>{vocab=vocab.filter(v=>v.k!=='ספריה');save()});await B.sync();await A.sync();
 ok((await A.w('חתול')).tr==='cat'&&!!(await A.w('ספריה')),'nothing changes under a running round');await A.click('#trX');await A.waitForTimeout(400);
 ok((await A.w('חתול')).tr==='tomcat'&&!(await A.w('ספריה')),'changes arrive after the round');
 // background flush
 await A.ed('חתול',{note:'bg'});await A.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});await A.waitForTimeout(300);ok(G.row('חתול')[2]==='bg','sent when the app goes to the background');
 // two windows of one browser
 const A2=await A.context().newPage();await A2.goto('http://localhost:8123/hebrew-reader.html');await A2.waitForTimeout(300);
 await A.evaluate(()=>{vocab.push({id:9,word:'שמש',k:'שמש',tr:'sun',added:Date.now(),archived:false});save()});await A2.waitForTimeout(150);
 await A2.evaluate(()=>{vocab.push({id:10,word:'ירח',k:'ירח',tr:'moon',added:Date.now(),archived:false});save()});await A2.waitForTimeout(150);await A.sync();await A2.waitForTimeout(200);
 ok(!!G.row('שמש')&&!!G.row('ירח')&&(await A.v()).some(v=>v.k==='שמש')&&(await A.v()).some(v=>v.k==='ירח'),'two windows do not overwrite each other');await A2.close();
 // reconnect does not double anything
 A.on('dialog',d=>d.accept());await A.evaluate(()=>{document.querySelector('#synBtn').click();[...document.querySelectorAll('#synB button')].find(b=>b.textContent==='Disconnect').click()});ok(!(await A.z()),'disconnected');
 const cnt=G.rows().length,dl=G.sheets.Days.c.length;await A.click('#synX');await A.connect();ok(G.rows().length===cnt&&G.sheets.Days.c.length===dl,'reconnect adds no duplicates');
 // wrong key
 const C=await device([W('א','a')]);await C.goto('http://localhost:8123/hebrew-reader.html#sync='+ID+'.'+'0'.repeat(40));await C.waitForSelector('#syn[open]');await C.screenshot({path:OUT+'/offer.png'});await C.click('#synB button.p');await C.waitForTimeout(300);
 ok(/refused/.test((await C.z()).err)&&(await C.v()).length===1&&!G.row('א'),'wrong key refused');
 // delete then add again starts fresh
 await B.sync();await B.evaluate(()=>{vocab=vocab.filter(v=>v.k!=='דג');save()});await B.sync();await B.evaluate(()=>{vocab.push({id:3,word:'דג',k:'דג',tr:'fish2',added:Date.now(),archived:false});save()});await B.sync();await A.sync();w=await A.w('דג');ok(w&&w.tr==='fish2'&&!w.s&&!w.archived,'deleted and saved again: fresh start');
 // large list
 const big=Array.from({length:3000},(_,i)=>W('מ'+String.fromCharCode(1488+i%27,1488+(i/27|0)%27,1488+(i/729|0)),'w'+i,{s:S(2),ctx:'משפט '.repeat(20)}));const D=await device(big);let t=Date.now();await D.connect();await D.waitForTimeout(1500);ok(G.rows().length>3000&&(await D.v()).length>3000,'3000 words connect');
 ok([A,B,C,D].every(p=>!p.errs.filter(e=>!/JSZip|pdfjs/.test(e)).length),'no page errors '+[A,B,C,D].map(p=>p.errs.join('|')));
 const P=await device([W('שלום','hello')],{}, {viewport:{width:412,height:860},isMobile:true,hasTouch:true});await P.click('#vb');await P.click('#synBtn');await P.waitForTimeout(200);await P.screenshot({path:OUT+'/phone.png'});
 await b.close();srv.close();console.log(n+' checks');
})().catch(e=>{console.error(e);process.exit(1)});
