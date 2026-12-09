import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,renameSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createFixtureMemory} from './persistent-memory-research.mjs';
// Single-writer disposable file fixture only; not a concurrent production adapter.
test('file snapshot survives reopening the store',()=>{
 const dir=mkdtempSync(join(tmpdir(),'portal-memory-fixture-'));
 try{const path=join(dir,'memory.json');writeFileSync(path,JSON.stringify({revision:0,events:[],anchor:'[]'}));
 const record={receiptId:'R1',scope:'pump-A',revision:1,sourceRevision:'v1',testId:'T1',kind:'documented_test_failure',availableAt:1,reviewedAt:2,rawRef:'raw:1',reviewerRef:'reviewer:1'};
 const lookupReceipt=id=>id==='R1'?{active:true,sourceCurrent:true,record}:null;
 const open=now=>createFixtureMemory({now:()=>now,lookupReceipt,load:()=>JSON.parse(readFileSync(path,'utf8')),compareAndSwap:(revision,anchor,next)=>{const old=JSON.parse(readFileSync(path,'utf8'));if(old.revision!==revision||old.anchor!==anchor)return false;writeFileSync(path+'.tmp',JSON.stringify(next));renameSync(path+'.tmp',path);return true}});
 assert.equal(open(3).append({requestId:'Q1',receiptId:'R1',expectedRevision:0}).kind,'committed');
 assert.equal(open(5).read({scope:'pump-A',revision:1,sourceRevision:'v1',cutoff:5}).records.length,1);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
