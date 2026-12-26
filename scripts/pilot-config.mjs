import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const [slot,account,db,registry,subdomain]=process.argv.slice(2);
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
if(!['01','02'].includes(slot)||! /^[a-f0-9]{32}$/.test(account??'')||!uuid.test(db??'')||!uuid.test(registry??'')||db===registry||! /^[a-z0-9-]+$/.test(subdomain??''))throw Error('Pilot config refused: supply slot, verified account, distinct database IDs and Workers subdomain.');
const name='sirens-call-pilot-band-'+slot;
const config={name,account_id:account,main:'dist/server/index.js',compatibility_date:'2026-05-15',compatibility_flags:['nodejs_compat'],no_bundle:true,rules:[{type:'ESModule',globs:['**/*.js','**/*.mjs'],fallthrough:true}],assets:{directory:'dist/client'},d1_databases:[{binding:'DB',database_name:name,database_id:db,migrations_dir:'drizzle'},{binding:'REGISTRY',database_name:'sirens-call-community-registry',database_id:registry}],vars:{SONGBOOK_AUTH_MODE:'community-slot',SLOT_ID:String(Number(slot)),SLOT_ORIGIN:'https://'+name+'.'+subdomain+'.workers.dev'},keep_vars:true,workers_dev:true,preview_urls:false,observability:{enabled:false}};
// Explicit config always wins over Vite's generated local placeholder configuration.
fs.rmSync(path.join(root,'.wrangler/deploy/config.json'),{force:true});
fs.writeFileSync(path.join(root,'wrangler-pilot.json'),JSON.stringify(config,null,2)+'\n',{mode:0o600});
console.log('Prepared configuration for '+name+' (no keys or credentials written).');
