import test from 'node:test';
import assert from 'node:assert/strict';
import {parseText,index,rank,readingPaths} from '../dist/engine.mjs';
import {sample} from '../dist/sample.mjs';
const rows=parseText(sample.raw),idx=index(rows);
test('keyword, no match, and source-grounded routes',()=>{
 assert.equal(rows.length,6);
 const hits=rank(idx,'portable sensors',null,null,'keyword',0);
 assert.equal(hits[0].i,3);
 assert.deepEqual(rank(idx,'xyzzy',null,null,'keyword',0),[]);
 for(const path of readingPaths(idx,0,hits)){assert.equal(path[0],0);assert.equal(path.at(-1),3);assert.equal(new Set(path).size,path.length);assert.ok(path.every(i=>rows[i]))}
});
test('cosine mode supports zero term overlap',()=>{
 const hits=rank(idx,'xyzzy',rows.map((_,i)=>i===4?[1,0]:[0,1]),[1,0],'semantic',0);
 assert.deepEqual(hits.map(h=>h.i),[4]);
});
