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
 const g={console,Date,JSON,SpreadsheetApp:{getActiveSpreadsheet:()=>book,flush(){},newDataValidation:()=>val,ProtectionType:{}},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null,setProperty:(k,v)=>{props[k]=v}})},
  LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},Utilities:{getUuid:()=>crypto.randomUUID(),formatDate:d=>d.toISOString().slice(0,10)},
  ContentService:{MimeType:{},createTextOutput:s=>({setMimeType:()=>s})}};
 vm.createContext(g);vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../Code.gs'),'utf8'),g);
 // Date objects made here must pass instanceof inside the context: share Date (done above)
 g.setup();
 return{props,sheets,post:b=>g.doPost({postData:{contents:b}}),setup:g.setup,
  rows:()=>sheets.Words.c.slice(1),row:w=>sheets.Words.c.find((r,i)=>i&&r[10]===w)};
};
