import { appendFile } from 'node:fs/promises';
import { resolve } from 'node:path';
export class Logger {
  constructor(private readonly root:string,private readonly secrets:readonly string[]=[]){}
  async write(level:'info'|'warn'|'error',message:string):Promise<void>{
    let safe=message;
    for(const secret of this.secrets) if(secret) safe=safe.split(secret).join('[REDACTED]');
    safe=safe.replace(/(?:Bot|Bearer)\s+[^\s]+/gi,'[REDACTED]');
    const line=JSON.stringify({time:new Date().toISOString(),level,message:safe});
    await appendFile(resolve(this.root,'logs','core.log'),line+'\n',{mode:0o600});
    if(level==='error') console.error(line); else console.log(line);
  }
}
