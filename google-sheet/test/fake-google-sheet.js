// Mock of the parts of Apps Script that Code.gs uses; runs the real Code.gs
const fs=require('fs'),vm=require('vm'),crypto=require('crypto');
module.exports=function(){
 const conv=v=>{if(typeof v!=='string')return v;if(v[0]==="'")return v.slice(1);if(v[0]==='=')return{f:v};if(v!==''&&!isNaN(v))return Number(v);return v};
 class Sheet{constructor(n){this.name=n;this.c=[];this.max=1000}
  getLastRow(){for(let i=this.c.length;i>0;i--)if((this.c[i-1]||[]).some(x=>x!==''&&x!=null))return i;return 0}
  getMaxRows(){return this.max} insertRowsAfter(a,n){this.max+=n}
  getRange(r,c,h=1,w=1){const s=this;if(typeof r==='string'){const m=r.match(/^([A-Z])(\d+)(?::([A-Z])(\d+))?$/);c=m[1].charCodeAt(0)-64;h=m[4]?m[4]-m[2]+1:1;r=+m[2]}
   if(r+h-1>s.max)throw Error('out of grid');
   const o={getValues:()=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>s.c[r-1+i]?.[c-1+j]??'')),
    setValues:v=>{if(v.length!==h||v.some(x=>x.length!==w))throw Error('size');v.forEach((row,i)=>row.forEach((x,j)=>{(s.c[r-1+i]??=[])[c-1+j]=conv(x)}));return o},
    setValue:v=>{(s.c[r-1]??=[])[c-1]=conv(v);return o},setFormula:v=>o.setValue(v)};
   for(const f of ['setFontWeight','setNumberFormat','setHorizontalAlignment','setDataValidation','setWrap','setDescription','setWarningOnly','protect'])o[f]=()=>o;return o}
  setFrozenRows(){} setColumnWidth(){} hideColumns(){} getProtections(){return[]} protect(){const p={setDescription:()=>p,setWarningOnly:()=>p};return p}}
 const sheets={},props={},book={getSheetByName:n=>sheets[n]||null,insertSheet:n=>sheets[n]=new Sheet(n),getUrl:()=>'https://docs.google.com/spreadsheets/d/x/edit',getSpreadsheetTimeZone:()=>'UTC'};
 const val={requireValueInList:()=>val,build:()=>1};
 /* Google Drive: files, resumable upload, reading a range. The scope drive.file only shows what the script made itself. */
 const files={},ups={},cache={},calls=[];
 const reply=(code,body='',h={})=>({getResponseCode:()=>code,getAllHeaders:()=>h,getContentText:()=>Buffer.isBuffer(body)?body.toString():body,getContent:()=>[...body]});
 const fetch=(url,o={})=>{const u=new URL(url),m=(o.method||'get').toLowerCase();calls.push([m,u.pathname]);
  if(ups[u.searchParams.get('up')]){const x=ups[u.searchParams.get('up')],r=o.headers['Content-Range'].match(/^bytes (\d+)-(\d+)\/(\d+)$/),b=Buffer.from(o.payload);
   if(+r[1]!==x.data.length||+r[2]-+r[1]+1!==b.length||+r[3]!==x.size)return reply(400);x.data=Buffer.concat([x.data,b]);
   if(x.data.length<x.size)return b.length%262144?reply(400):reply(308);
   const id='file'+(Object.keys(files).length+1);files[id]={...x.meta,data:x.data};return reply(200,JSON.stringify({id}))}
  if(o.headers?.Authorization!=='Bearer TOKEN')return reply(401);
  if(u.pathname==='/upload/drive/v3/files'&&m==='post'){const k=crypto.randomUUID();ups[k]={meta:JSON.parse(o.payload),size:+o.headers['X-Upload-Content-Length'],data:Buffer.alloc(0)};return reply(200,'',{Location:'https://www.googleapis.com/upload?up='+k})}
  if(u.pathname==='/drive/v3/files'&&m==='post'){const id='folder'+(Object.keys(files).length+1);files[id]=JSON.parse(o.payload);return reply(200,JSON.stringify({id}))}
  const f=files[u.pathname.split('/').pop()];if(!f)return reply(404,'{"error":{"message":"File not found"}}');
  if(m==='patch'){Object.assign(f,JSON.parse(o.payload));return reply(200,'{}')}
  if(u.searchParams.get('alt')==='media'){const r=o.headers.Range.match(/^bytes=(\d+)-(\d+)$/),b=f.data.subarray(+r[1],+r[2]+1);return reply(206,b,{'Content-Range':'bytes '+r[1]+'-'+(+r[1]+b.length-1)+'/'+f.data.length})}
  return reply(200,JSON.stringify({trashed:!!f.trashed}))};
 const g={console,UrlFetchApp:{fetch},ScriptApp:{getOAuthToken:()=>'TOKEN'},CacheService:{getScriptCache:()=>({get:k=>cache[k]??null,put:(k,v)=>{cache[k]=v},remove:k=>{delete cache[k]}})},Date,JSON,SpreadsheetApp:{getActiveSpreadsheet:()=>book,flush(){},newDataValidation:()=>val,ProtectionType:{}},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null,setProperty:(k,v)=>{props[k]=v}})},
  LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},Utilities:{getUuid:()=>crypto.randomUUID(),base64Encode:b=>Buffer.from(b).toString('base64'),base64Decode:t=>[...Buffer.from(t,'base64')],formatDate:d=>d.toISOString().slice(0,10)},
  ContentService:{MimeType:{},createTextOutput:s=>({setMimeType:()=>s})}};
 vm.createContext(g);vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../Code.gs'),'utf8'),g);
 // Date objects made here must pass instanceof inside the context: share Date (done above)
 g.setup();
 return{props,sheets,files,calls,cache,texts:()=>(sheets.Texts?.c||[]).slice(1).filter(r=>r[9]).map(r=>JSON.parse(r[9])),post:b=>g.doPost({postData:{contents:b}}),setup:g.setup,
  rows:()=>sheets.Words.c.slice(1),row:w=>sheets.Words.c.find((r,i)=>i&&r[10]===w)};
};
