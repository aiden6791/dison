import { open, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
export class InstanceLock {
  private held=false;
  private readonly path:string;
  constructor(root:string){this.path=resolve(root,'runtime','core.lock');}
  async acquire():Promise<void>{
    if(this.held) throw new Error('Lock already held');
    let handle;
    try { handle=await open(this.path,'wx',0o600); }
    catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST') throw new Error('Core lock exists; verify the previous process is stopped before removing runtime/core.lock');throw e;}
    try { await handle.writeFile(JSON.stringify({pid:process.pid,createdAt:new Date().toISOString()})); }
    catch(e){await handle.close();await unlink(this.path);throw e;}
    await handle.close();this.held=true;
  }
  async release():Promise<void>{if(this.held){await unlink(this.path);this.held=false;}}
}
