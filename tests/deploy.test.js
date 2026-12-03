import {test} from 'node:test';
import assert from 'node:assert/strict';

test('publisher verifies before success and restores exact previous image after failed publication',async()=>{
 const {publish}=await import('../scripts/deploy.mjs');
 const calls=[];
 const options={image:'candidate',previous:'sha256:previous',buildId:'new',
  apply:async image=>calls.push(['apply',image]),
  verify:async(image,id)=>{calls.push(['verify',image,id]);if(image==='candidate')throw new Error('HTTPS stale');}};
 await assert.rejects(publish(options),/HTTPS stale.*restored/s);
 assert.deepEqual(calls,[['apply','candidate'],['verify','candidate','new'],['apply','sha256:previous'],['verify','sha256:previous',undefined]]);
});

test('publisher reports rollback failure honestly',async()=>{
 const {publish}=await import('../scripts/deploy.mjs');
 await assert.rejects(publish({image:'new',previous:'old',apply:async()=>{},verify:async()=>{throw new Error('unreachable');}}),/ROLLBACK FAILED/);
});

test('deployment defaults to no automatic test suites and full tests require explicit opt-in',async()=>{
 const {deploymentOptions}=await import('../scripts/deploy.mjs');
 assert.equal(typeof deploymentOptions,'function');
 assert.deepEqual(deploymentOptions([]),{fullTests:false,rollback:false});
 assert.deepEqual(deploymentOptions(['--full-tests']),{fullTests:true,rollback:false});
 assert.deepEqual(deploymentOptions(['--rollback']),{fullTests:false,rollback:true});
});
