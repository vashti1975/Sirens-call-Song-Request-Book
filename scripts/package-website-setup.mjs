import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const target=path.resolve(process.argv[2]||path.join(root,'website-setup-package'));
fs.mkdirSync(target,{recursive:true});
for(const f of ['Install.cmd','Install.command','Install.sh','setup.mjs','START-HERE.txt'])fs.copyFileSync(path.join(root,'installer',f),path.join(target,f));
for(const f of ['Install.command','Install.sh'])fs.chmodSync(path.join(target,f),0o755);
fs.copyFileSync(path.join(root,'LICENSE'),path.join(target,'LICENSE'));
for(const dir of ['dist/client','dist/server','drizzle']){
 const source=path.join(root,dir),dest=path.join(target,dir);
 fs.cpSync(source,dest,{recursive:true,filter:f=>!/(?:^|[\\/])(?:SongbookSync-source\.zip|wrangler\.json|\.vite|meta)$/.test(f)});
}
if(!fs.existsSync(path.join(target,'dist/server/index.js')))throw Error('Build the Songbook before packaging');
console.log('Website setup package built at '+target);
