import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
export const directories = ['plugins','plugin-data','logs','cache','backups','crash-reports','runtime'] as const;
export async function bootstrap(root: string): Promise<void> {
  await mkdir(root,{recursive:true});
  for(const name of directories) await mkdir(resolve(root,name),{recursive:true});
  const defaults = {'dison.yml':'version: 1\nstartupTimeoutMs: 30000\nshutdownTimeoutMs: 10000\nrequestTimeoutMs: 10000\nmaxRestarts: 3\nrestartWindowMs: 60000\nlogRetentionDays: 30\nintents: [Guilds]\n','.env':'DISCORD_TOKEN=\n','.gitignore':'.env\nlogs/\ncache/\nruntime/\nplugin-data/\nbackups/\ncrash-reports/\n'};
  for(const [name,content] of Object.entries(defaults)) {
    try { await writeFile(resolve(root,name),content,{flag:'wx',mode:name==='.env'?0o600:0o644}); }
    catch(e) { if((e as NodeJS.ErrnoException).code!=='EEXIST') throw e; }
  }
}
