const stop = new Set('a an the in on to of for from with or and is are do how why what does which by can as this that into it be when their at they we use using'.split(' '));
export function words(s){return (s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>w.length>1&&!stop.has(w))}
export function chunks(title,text,place){
 const out=[]; let part=[];
 for(const word of text.trim().split(/\s+/)){
   part.push(word);
   if(part.length>=115 || (part.length>=68 && /[.!?]$/.test(word))){out.push(part.join(' '));part=[]}
 }
 if(part.length)out.push(part.join(' '));
 return out.filter(Boolean).map(body=>({title,body,place}));
}
export function parseText(raw){
 let title='Opening', lines=[], out=[];
 function flush(){if(lines.length){out.push(...chunks(title,lines.join(' '),title));lines=[]}}
 for(const line of raw.replace(/\r/g,'').split('\n')){
   if(/^#{1,6}\s/.test(line)){flush();title=line.replace(/^#+\s+/,'').trim()}
   else if(!line.trim())flush();else lines.push(line.trim());
 }
 flush();return out;
}
export function index(rows){
 const terms=rows.map(r=>words(r.title+' '+r.body)),df=new Map();
 for(const list of terms)for(const w of new Set(list))df.set(w,(df.get(w)||0)+1);
 const idf=w=>Math.log(1+(rows.length-(df.get(w)||0)+.5)/((df.get(w)||0)+.5));
 const positions=new Map();
 const concepts=terms.map((list,i)=>{
  const count=new Map();for(const w of [...list,...words(rows[i].title)])count.set(w,(count.get(w)||0)+1);
  const keys=[...count].sort((a,b)=>b[1]*idf(b[0])-a[1]*idf(a[0])).slice(0,5).map(e=>e[0]);
  for(const k of keys){if(!positions.has(k))positions.set(k,[]);positions.get(k).push(i)}return keys;
 });
 function related(i){let votes=new Map();for(const k of concepts[i])for(const j of positions.get(k))if(i!==j)votes.set(j,(votes.get(j)||0)+idf(k));return [...votes].sort((a,b)=>b[1]-a[1]).slice(0,5).map(e=>e[0])}
 return {terms,idf,concepts,related,avg:terms.reduce((n,l)=>n+l.length,0)/Math.max(1,terms.length)};
}
export function rank(idx,query,vectors,qv,mode,current){
 const qt=[...new Set(words(query))],neighbors=new Set(idx.related(current));
 return idx.terms.map((list,i)=>{
 let lex=0;for(const w of qt){const tf=list.reduce((n,t)=>n+(t===w),0);lex+=idx.idf(w)*tf*2.2/(tf+1.2*(.25+.75*list.length/idx.avg)||1)}
 let sem=0;if(qv)for(let k=0;k<qv.length;k++)sem+=qv[k]*vectors[i][k];
 const score=mode==='keyword'?lex:mode==='semantic'?sem:.76*sem+.19*(1-Math.exp(-lex/3))+.05*Number(neighbors.has(i));
 return {i,score,lex,sem};
 }).filter(h=>mode==='keyword'?h.lex>0:h.sem>.17||mode==='guided'&&h.lex>0).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,8);
}

// Explore short, source-grounded routes. Sequence edges keep disconnected
// sections reachable; concept edges let readers skip across a long document.
export function readingPaths(idx,start,hits){
 if(!hits.length)return [];
 const goal=hits[0].i;
 if(start===goal)return [[start]];
 let frontier=[{path:[start],cost:0}],finished=[];
 const relevance=new Map(hits.map(h=>[h.i,Math.max(0,Math.min(1,h.score))]));
 for(let depth=0;depth<4&&frontier.length;depth++){
  const next=[];
  for(const state of frontier){
   const at=state.path.at(-1),shared=idx.related(at);
   const choices=new Set([...shared,at-1,at+1,goal]);
   for(const j of choices){
    if(!idx.terms[j]||state.path.includes(j))continue;
    const linked=shared.includes(j),adjacent=Math.abs(at-j)===1;
    const edge=linked?.38:adjacent?.6:1.65;
    const candidate={path:[...state.path,j],cost:state.cost+edge+.18*(1-(relevance.get(j)||0))};
    if(j===goal)finished.push(candidate);else next.push(candidate);
   }
  }
  frontier=next.sort((a,b)=>a.cost-b.cost).slice(0,12);
 }
 return finished.sort((a,b)=>a.cost-b.cost).slice(0,3).map(s=>s.path);
}
