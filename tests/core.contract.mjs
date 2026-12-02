import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Server, bootstrap } from '../packages/core/dist/index.js';
async function fixture(t){const root=await mkdtemp(join(tmpdir(),'dison-'));t.after(()=>rm(root,{recursive:true,force:true}));return root;}
test('bootstrap preserves files',async t=>{const root=await fixture(t);await bootstrap(root);await writeFile(join(root,'.env'),'custom');await bootstrap(root);assert.equal(await readFile(join(root,'.env'),'utf8'),'custom');});
test('server lifecycle and duplicate lock',async t=>{const root=await fixture(t);const a=new Server(root),b=new Server(root);await a.start();try{assert.equal(a.getState(),'initialized');await assert.rejects(b.start(),/lock exists/);}finally{await a.stop();}assert.equal(a.getState(),'stopped');const c=new Server(root);await c.start();await c.stop();});
test('invalid config releases lock',async t=>{const root=await fixture(t);await bootstrap(root);const path=join(root,'dison.yml');const valid=await readFile(path,'utf8');await writeFile(path,'version: 2');await assert.rejects(new Server(root).start(),/Invalid/);await writeFile(path,valid);const s=new Server(root);await s.start();await s.stop();});
