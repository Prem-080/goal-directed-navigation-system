import {chunks,index,parseText,rank,readingPaths} from './engine.mjs';
import {sample} from './sample.mjs';
const $=s=>document.querySelector(s);
const el=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text||'';if(cls)e.className=cls;return e};
let db,doc,idx,current=0,history=[],cursor=0,hits=[],route=[],alternatives=[],job=0,worker,seq=0,objectURL;
const pending=new Map(), library=new Map();
function encode(texts,onprogress){
 if(!worker){worker=new Worker('./encode.mjs',{type:'module'});worker.onmessage=({data})=>{const p=pending.get(data.id);if(!p)return;if(data.progress){p.onprogress?.(data.progress);return}pending.delete(data.id);data.error?p.reject(Error(data.error)):p.resolve(data.vectors)};worker.onerror=()=>{for(const p of pending.values())p.reject(Error('Embedding worker could not start'));pending.clear();worker.terminate();worker=null}}
 const id=++seq;return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject,onprogress});worker.postMessage({id,texts})})
}
function database(){return new Promise((resolve,reject)=>{const r=indexedDB.open('folio-navigation-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('docs',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function save(d){if(!db)return Promise.resolve();return new Promise((resolve,reject)=>{const tx=db.transaction('docs','readwrite');tx.objectStore('docs').put(d);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
function locationKey(){return 'folio-trail-'+doc.id}
function trailSave(){try{localStorage.setItem(locationKey(),JSON.stringify({history,cursor}))}catch{}}
function btn(label,call,cls='item'){const b=el('button',label,cls);b.onclick=call;return b}
function selectDoc(d){
 ++job;doc=d;idx=index(d.rows);hits=[];route=[];history=[0];cursor=0;
 try{const state=JSON.parse(localStorage.getItem(locationKey()));if(state?.history?.length&&state.history.every(i=>Number.isInteger(i)&&d.rows[i])&&Number.isInteger(state.cursor)&&state.history[state.cursor]!==undefined){history=state.history;cursor=state.cursor}}catch{}
 current=history[cursor];if(objectURL)URL.revokeObjectURL(objectURL);objectURL=d.pdf?URL.createObjectURL(d.pdf):null;
 $('#docs').value=d.id;$('#status').textContent=db?'Ready to search.':'Session only · browser storage unavailable.';$('#hits').replaceChildren();$('#go').disabled=false;render();
}
function visit(i,append=true){if(append&&current!==i){history=history.slice(0,cursor+1);history.push(i);history=history.slice(-100);cursor=history.length-1}current=i;trailSave();render();renderHits();if(matchMedia('(max-width:650px)').matches)$('article').scrollIntoView({behavior:'smooth'})}
function render(){
 const r=doc.rows[current];$('#kind').textContent=doc.kind;$('#title').textContent=doc.name;$('#meta').textContent='Passage '+(current+1)+' of '+doc.rows.length+'  ·  '+r.place;
 const p=$('#passage');p.replaceChildren(el('h3',r.title),el('p',r.body,'focus'));
 const context=el('details',null,'context');context.append(el('summary','Surrounding text'));for(const j of [current-1,current+1])if(doc.rows[j])context.append(el('h3',doc.rows[j].title),el('p',doc.rows[j].body));if(doc.rows.length>1)p.append(context);
 $('#original').replaceChildren();if(objectURL){const a=el('a','Open original PDF · page '+r.page);a.href=objectURL+'#page='+r.page;a.target='_blank';a.rel='noopener';$('#original').append(a)}
 $('#back').disabled=cursor<=0;$('#forward').disabled=cursor>=history.length-1;
 const nav=$('#outline');nav.replaceChildren();let last='';doc.rows.forEach((s,i)=>{if(s.title!==last||i===current){nav.append(btn(s.title,()=>visit(i),'item'+(i===current?' active':'')));last=s.title}});
 const links=$('#related');links.replaceChildren();for(const j of idx.related(current).slice(0,3)){const shared=idx.concepts[current].filter(k=>idx.concepts[j].includes(k));const b=btn(doc.rows[j].title,()=>visit(j));b.append(el('span',' · '+shared.join(', '),'secondary'));links.append(b)}if(!links.childNodes.length)links.append(el('p','No shared concepts found.','secondary'));
 const h=$('#history');h.replaceChildren();history.map((v,i)=>({v,i})).slice(-6).reverse().forEach(({v,i})=>h.append(btn(doc.rows[v].title,()=>{cursor=i;visit(v,false)},'item'+(i===cursor?' active':''))));
}
function renderHits(){
 const list=$('#hits');list.replaceChildren();
 if(route.length){const box=el('div',null,'path');box.append(el('strong','Suggested reading path'));route.forEach((n,i)=>box.append(btn((i+1)+'. '+doc.rows[n].title,()=>visit(n),'item'+(n===current?' active':''))));if(alternatives.length>1){const switcher=document.createElement('select');switcher.setAttribute('aria-label','Reading path');alternatives.forEach((path,i)=>switcher.add(new Option((i===0?'Recommended':'Alternative '+i)+' · '+path.length+' stops',i)));switcher.value=alternatives.indexOf(route);switcher.onchange=()=>{route=alternatives[Number(switcher.value)];renderHits()};box.append(switcher)}list.append(box)}
 for(const h of hits){const b=btn(doc.rows[h.i].title,()=>visit(h.i),'item hit'+(h.i===current?' active':''));const detail=$('#mode').value==='keyword'?'Matching terms':('Cosine '+h.sem.toFixed(2));b.append(el('span',detail+' · Passage '+(h.i+1)));list.append(b)}
}
$('#back').onclick=()=>{if(cursor>0)visit(history[--cursor],false)};$('#forward').onclick=()=>{if(cursor<history.length-1)visit(history[++cursor],false)};
$('#mode').onchange=()=>{job++;hits=[];route=[];renderHits();$('#go').disabled=false;$('#status').textContent='Ready to search.'};
$('#search').onsubmit=async e=>{
 e.preventDefault();const q=$('#query').value.trim();if(!q)return;
 const id=++job,d=doc,mode=$('#mode').value,start=current;$('#go').disabled=true;hits=[];route=[];renderHits();
 try{
 let qv=null;if(mode!=='keyword'){
 if(!d.vectors){$('#status').textContent='Preparing the local sentence model…';const vectors=await encode(d.rows.map(r=>r.title+'. '+r.body),n=>{if(id===job)$('#status').textContent='Indexing passages · '+n+' / '+d.rows.length});d.vectors=vectors.map(v=>Float32Array.from(v));try{await save(d)}catch{}}
 if(id!==job)return;$('#status').textContent='Comparing passage meanings…';[qv]=await encode([q])
 }
 if(id!==job)return;hits=rank(idx,q,d.vectors,qv,mode,start);
 alternatives=mode==='guided'?readingPaths(idx,start,hits):[];route=alternatives[0]||[];
 $('#status').textContent=hits.length?hits.length+' matching passage'+(hits.length===1?'':'s'):'No strong matches. Try another question.';renderHits();
 }catch(err){if(id===job)$('#status').textContent='Semantic search could not finish. Retry or select Keyword search. '+err.message}finally{if(id===job)$('#go').disabled=false}
};
function htmlRows(source){
 // Parse in an inert template so resource URLs in imported pages never load.
 const t=document.createElement('template');t.innerHTML=source;t.content.querySelectorAll('script,style,iframe,noscript,nav,footer,template,svg').forEach(n=>n.remove());
 let title='Opening',out=[];
 for(const n of t.content.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,pre,blockquote,td,div,section,article,body')){
 if(/^H[1-6]$/.test(n.tagName)){title=n.textContent.trim()||title;continue}
 if(n.querySelector('p,li,pre,blockquote,td,div,section,h1,h2,h3,h4,h5,h6'))continue;
 out.push(...chunks(title,n.textContent,title))}
 return out.length?out:chunks(title,t.content.textContent,title);
}
async function pdfRows(file){
 const pdfjs=await import('./vendor/pdf.min.mjs');pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href;
 const pdf=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),cMapUrl:'./vendor/cmaps/',cMapPacked:true,standardFontDataUrl:'./vendor/standard_fonts/',useSystemFonts:true,isEvalSupported:false}).promise;const rows=[];
 try{for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i),content=await page.getTextContent();const parts=content.items.filter(x=>'str' in x&&x.str.trim());if(!parts.length)continue;
 const sizes=parts.map(x=>Math.abs(x.height)).sort((a,b)=>a-b),median=sizes[Math.floor(sizes.length/2)];let title='Page '+i,body=[];function flush(){rows.push(...chunks(title,body.join(' '),'Page '+i).map(r=>({...r,page:i})));body=[]}
 for(const item of parts){if(item.height>median*1.18&&item.str.length<110&&item.hasEOL){flush();title=item.str.trim()}else body.push(item.str)}flush();page.cleanup();$('#issue').textContent='Reading page '+i+' of '+pdf.numPages}}
 finally{await pdf.destroy()}return rows;
}
function option(d){library.set(d.id,d);$('#docs').add(new Option(d.name,d.id))}
$('#docs').onchange=e=>selectDoc(library.get(e.target.value));$('#import').onclick=()=>$('dialog').showModal();
$('#add').onclick=async()=>{
 const file=$('#file').files[0],raw=$('#paste').value;$('#add').disabled=true;
 try{const isPdf=/\.pdf$/i.test(file?.name||''),source=isPdf?'':file?await file.text():raw;const isHtml=/\.html?$/i.test(file?.name||'')||/<(?:html|body|p|h1|article|div)[\s>]/i.test(source);
 const rows=isPdf?await pdfRows(file):isHtml?htmlRows(source):parseText(source);
 if(!rows.length)throw Error(isPdf?'No selectable text found. This PDF may need OCR.':'Add a file or paste some source text first.');
 const d={id:crypto.randomUUID(),name:$('#name').value.trim()||file?.name||'Untitled document',kind:isPdf?'PDF document':isHtml?'Web page':'Text document',rows,pdf:isPdf?file:null};await save(d);option(d);selectDoc(d);$('dialog').close();$('#file').value=$('#name').value=$('#paste').value=$('#issue').textContent='';
 }catch(err){$('#issue').textContent=err.message}finally{$('#add').disabled=false}
};
async function init(){let stored=[];try{db=await database();stored=await new Promise((resolve,reject)=>{const r=db.transaction('docs').objectStore('docs').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}catch{db=null}
 const demo=stored.find(x=>x.id===sample.id)||{...sample,rows:parseText(sample.raw)};option(demo);for(const d of stored)if(d.id!==demo.id)option(d);selectDoc(demo)}
init();
