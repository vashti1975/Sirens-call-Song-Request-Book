// Community website installer. Uses the bard's own Cloudflare OAuth login.
// No API token or owner key is sent anywhere other than the selected Cloudflare account.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline/promises';
import {fileURLToPath} from 'node:url';
const WRANGLER='4.92.0';
const here=path.dirname(fileURLToPath(import.meta.url));
const dataDir=process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA,'SirenSongbook') : path.join(os.homedir(),'.siren-songbook');
const statePath=path.join(dataDir,'website.json');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const print=s=>console.log(s);
export function validState(s){
 return !!s&&/^songbook-[a-f0-9]{16}$/.test(s.name)&&/^[a-f0-9]{32}$/.test(s.accountId)&&/^[a-f0-9]{64}$/.test(s.ownerKey)&&(!s.databaseId||/^[0-9a-f-]{36}$/i.test(s.databaseId))&&(!s.website||validWebsite(s.website,s.name));
}
export function validWebsite(value,name){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.hostname.startsWith(name+'.')&&u.hostname.endsWith('.workers.dev')&&u.pathname==='/'&&!u.search&&!u.hash;}catch{return false;}
}
export function makeState(accountId){return {version:1,accountId,name:'songbook-'+crypto.randomBytes(8).toString('hex'),ownerKey:crypto.randomBytes(32).toString('hex'),status:'starting'};}
export function configFor(s,root){
 if(!validState(s))throw Error('Invalid saved website configuration. No changes made.');
 return {name:s.name,account_id:s.accountId,main:path.join(root,'dist/server/index.js'),compatibility_date:'2026-05-15',compatibility_flags:['nodejs_compat'],no_bundle:true,rules:[{type:'ESModule',globs:['**/*.js','**/*.mjs'],fallthrough:true}],assets:{directory:path.join(root,'dist/client')},d1_databases:[{binding:'DB',database_name:s.name+'-db',...(s.databaseId?{database_id:s.databaseId}:{}),migrations_dir:path.join(root,'drizzle')}],workers_dev:true,preview_urls:false,keep_vars:true};
}
export function findDatabase(rows,s){if(!Array.isArray(rows))throw Error('Cloudflare returned an unexpected database list.');const hits=rows.filter(x=>x.name===s.name+'-db');if(hits.length>1)throw Error('More than one matching database found. No changes made.');const id=hits[0]?.uuid??hits[0]?.id;if(id&&!/^[a-f0-9-]{36}$/i.test(id))throw Error('Invalid database identifier.');if(s.databaseId&&id!==s.databaseId)throw Error('The saved database is missing or changed. No new database was created.');return id??null;}
export function deployUrl(lines,name){
 for(const line of lines.trim().split(/\r?\n/).reverse()){try{const o=JSON.parse(line);if(o.type!=='deploy'||o.worker_name!==name)continue;for(const target of o.targets||[]){const candidate=typeof target==='string'?target:target?.url;if(!candidate)continue;const url=new URL(candidate).href;if(validWebsite(url,name))return url;}}catch{}}
 throw Error('Cloudflare did not report the website address. Run setup again; your existing database and key are preserved.');
}
export function sanitizedEnv(base=process.env){
 const env={...base,WRANGLER_SEND_METRICS:'false'};for(const k of ['CLOUDFLARE_API_TOKEN','CLOUDFLARE_API_KEY','CLOUDFLARE_EMAIL','CLOUDFLARE_ACCOUNT_ID','CF_API_TOKEN','CF_API_KEY','CF_EMAIL','CF_ACCOUNT_ID','WRANGLER_OUTPUT_FILE_PATH','WRANGLER_OUTPUT_FILE_DIRECTORY','CI'])delete env[k];return env;
}
function writePrivate(file,data){fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n',{mode:0o600});}
function save(s){const temp=statePath+'.tmp';writePrivate(temp,s);fs.renameSync(temp,statePath);}
function readState(){if(!fs.existsSync(statePath))return null;const s=JSON.parse(fs.readFileSync(statePath,'utf8'));if(!validState(s))throw Error('Saved setup information is invalid. No changes made. Please get support.');return s;}
function run(exe,args,{capture=false,env={},cwd=dataDir}={}){
 return new Promise((resolve,reject)=>{
  const child=spawn(exe,args,{cwd,env:{...sanitizedEnv(),...env},stdio:capture?['ignore','pipe','inherit']:'inherit',windowsHide:false,shell:false});let text='';
  if(capture)child.stdout.on('data',b=>{text+=b.toString();});
  child.on('error',reject);child.on('close',code=>code===0?resolve(text):reject(Error('A setup step did not finish. You can safely run setup again.')));
 });
}
async function ensureTools(){
 const dir=path.join(dataDir,'tools-'+WRANGLER),cli=path.join(dir,'node_modules','wrangler','bin','wrangler.js');
 const pkg=path.join(dir,'node_modules','wrangler','package.json');
 if(fs.existsSync(cli)&&fs.existsSync(pkg)&&JSON.parse(fs.readFileSync(pkg,'utf8')).version===WRANGLER)return cli;
 fs.mkdirSync(dir,{recursive:true});writePrivate(path.join(dir,'package.json'),{name:'siren-songbook-installer',private:true,dependencies:{wrangler:WRANGLER}});
 const npmCandidates=[path.join(path.dirname(process.execPath),'node_modules/npm/bin/npm-cli.js'),path.join(path.dirname(process.execPath),'../lib/node_modules/npm/bin/npm-cli.js')];
 const npm=npmCandidates.find(f=>fs.existsSync(f));if(!npm)throw Error('The bundled npm tool was not found. Re-download setup.');
 print('Downloading the Cloudflare deployment tool (first setup only)…');
 await run(process.execPath,[npm,'install','--omit=dev','--no-audit','--no-fund','--ignore-scripts','--registry=https://registry.npmjs.org'],{cwd:dir});
 if(!fs.existsSync(cli)||JSON.parse(fs.readFileSync(pkg,'utf8')).version!==WRANGLER)throw Error('The Cloudflare tool did not install correctly.');
 return cli;
}
const openUrl=async url=>{if(process.platform==='win32')await run('powershell.exe',['-NoProfile','-NonInteractive','-Command',"Start-Process '"+url+"'"]);else if(process.platform==='darwin')await run('open',[url]);else if(process.platform==='linux')await run('xdg-open',[url]);else print('Open: '+url);};
async function copyOwnerKey(key){
 if(process.platform==='win32'){
  // Send the secret via stdin, not an argument or log.
  await new Promise((resolve,reject)=>{const c=spawn('clip.exe',[],{stdio:['pipe','ignore','ignore'],windowsHide:true});c.on('error',reject);c.stdin.end(key);c.on('close',code=>code===0?resolve():reject(Error('Clipboard unavailable.')));});
 }else if(process.platform==='darwin'){
  await new Promise((resolve,reject)=>{const c=spawn('pbcopy',[],{stdio:['pipe','ignore','ignore']});c.on('error',reject);c.stdin.end(key);c.on('close',code=>code===0?resolve():reject(Error('Clipboard unavailable.')));});
 }else if(process.platform==='linux'){
  const candidates=process.env.WAYLAND_DISPLAY?[['wl-copy',[]],['xclip',['-selection','clipboard']],['xsel',['--clipboard','--input']]]:[['xclip',['-selection','clipboard']],['xsel',['--clipboard','--input']],['wl-copy',[]]];
  for(const [exe,args] of candidates){try{await new Promise((resolve,reject)=>{const c=spawn(exe,args,{stdio:['pipe','ignore','ignore']});c.on('error',reject);c.stdin.on('error',reject);c.on('close',code=>code===0?resolve():reject(Error('Clipboard unavailable.')));c.stdin.end(key);});return;}catch{}}
  throw Error('Clipboard unavailable.');
 }else throw Error('Clipboard unavailable.');
}
async function showSite(s){
 const recovery=path.join(dataDir,'OWNER-KEY.txt');fs.writeFileSync(recovery,s.ownerKey+'\n',{mode:0o600});
 const link=path.join(dataDir,'Songbook Website.txt');fs.writeFileSync(link,s.website+'\n',{mode:0o600});
 print('\nYour private owner website: '+s.website+'\nListener link: '+s.website+'requests');
 try{await copyOwnerKey(s.ownerKey);print('Owner key copied. On the website, click Owner sign in and paste it.');}catch{print('Open the private owner key file and copy its contents: '+recovery);}
 print('Recovery key saved privately on this computer: '+recovery+'\nDo not share the owner key. Share only the listener link.');
 try{await openUrl(s.website);}catch{print('Open the owner link in your browser.');}
}
async function verifyWebsite(url,attempts=8){
 for(let i=0;i<attempts;i++){try{const r=await fetch(new URL('/api/rewards',url),{signal:AbortSignal.timeout(7000)});const json=await r.json();if(r.ok&&typeof json.enabled==='boolean')return true;}catch{}if(i<attempts-1)await sleep(3000);}return false;
}
// Injectable workflow makes local tests cover failure and restart without a Cloudflare account.
export async function install({state,choose,confirm,login,accounts,loadDatabases,createDatabase,writeConfig,applyMigrations,deploy,verify,persist,root}){
 if(state?.website&&state.status==='ready'){if(!await verify(state.website))throw Error('The saved website is not responding. No cloud resources were changed. Check your Cloudflare dashboard.');return state;}
 await login();
 const available=await accounts();
 if(!Array.isArray(available)||!available.length)throw Error('No Cloudflare account was found. Sign up for the free plan and try again.');
 if(state){if(!available.some(a=>a.id===state.accountId))throw Error('Sign in to the same Cloudflare account used for this Songbook. No changes made.');}
 else{
  const selected=available.length===1?available[0]:await choose(available);
  if(!selected||!/^[a-f0-9]{32}$/.test(selected.id))throw Error('No valid account selected. No changes made.');
  if(!await confirm(selected))return null;
  state=makeState(selected.id);persist(state);
 }
 let cfg=configFor(state,root);await writeConfig(cfg);
 let id=findDatabase(await loadDatabases(),state);
 if(!id){
  await createDatabase(state.name+'-db');
  id=findDatabase(await loadDatabases(),state);
  if(!id)throw Error('The database was not confirmed. Run the installer again.');
 }
 state={...state,databaseId:id};persist(state);cfg=configFor(state,root);await writeConfig(cfg);
 await applyMigrations();state={...state,status:'migrated'};persist(state);
 const website=await deploy(state);if(!validWebsite(website,state.name))throw Error('Unexpected website address; no links were opened.');
 state={...state,website,status:'deployed'};persist(state);
 if(!await verify(website))throw Error('Cloudflare is still preparing the website, or a free limit was reached. Run setup again. Your database and owner key are saved.');
 state={...state,status:'ready'};persist(state);return state;
}
async function main(){
 print('\nSIREN’S CALL SONGBOOK — WEBSITE SETUP\nUse your free Cloudflare account. No custom domain required.\n');
 fs.mkdirSync(dataDir,{recursive:true});
 const saved=readState();
 // Already-installed shortcut is entirely local: no authentication or cloud writes.
 if(saved?.status==='ready'&&saved.website){await showSite(saved);return;}
 if(!fs.existsSync(path.join(here,'dist/server/index.js'))||!fs.existsSync(path.join(here,'drizzle')))throw Error('Extract the entire Website Setup ZIP before opening Install.');
 const cli=await ensureTools(),config=path.join(dataDir,'wrangler.json'),out=path.join(dataDir,'deploy-output.jsonl'),secretFile=path.join(dataDir,'temporary-deploy-secret.json');
 const wr=(args,options={})=>run(process.execPath,[cli,...args],options);
 async function question(prompt){const rl=createInterface({input:process.stdin,output:process.stdout});try{return await rl.question(prompt);}finally{rl.close();}}
 async function choose(list){print('Choose the Cloudflare account that should own this site:');list.forEach((a,i)=>print((i+1)+'. '+a.name));const n=Number(await question('Account number: '));return list[n-1];}
 async function confirm(a){print('\nSelected account: '+a.name+'\nUse the Cloudflare Workers Free plan. This installer will not buy a domain or enable a paid plan. Free quotas apply. If your account is paid, usage may cost money.');return (await question('Type YES to confirm this is your free account and create your Songbook: ')).trim().toUpperCase()==='YES';}
 try{
  const state=await install({state:saved,root:here,persist:save,choose,confirm,
   login:async()=>{print('Sign in to Cloudflare in the browser that opens.');await wr(['login','--scopes','account:read','user:read','workers_scripts:write','workers:write','d1:write']);},
   accounts:async()=>{const v=JSON.parse(await wr(['whoami','--json'],{capture:true}));if(!v.loggedIn)throw Error('Cloudflare sign-in was not completed.');return v.accounts;},
   writeConfig:async c=>writePrivate(config,c),
   loadDatabases:async()=>JSON.parse(await wr(['d1','list','--json','--config',config],{capture:true})),
   createDatabase:async name=>{print('Creating your private Songbook database…');await wr(['d1','create',name,'--update-config=false','--config',config]);},
   applyMigrations:async()=>{print('Preparing your empty song catalog…');await wr(['d1','migrations','apply','DB','--remote','--config',config],{env:{CI:'true'}});},
   deploy:async s=>{print('Publishing your Songbook website…');fs.rmSync(out,{force:true});writePrivate(secretFile,{SONGBOOK_OWNER_KEY:s.ownerKey});try{await wr(['deploy','--config',config,'--secrets-file',secretFile],{env:{WRANGLER_OUTPUT_FILE_PATH:out}});return deployUrl(fs.readFileSync(out,'utf8'),s.name);}finally{fs.rmSync(secretFile,{force:true});}},
   verify:verifyWebsite});
  if(state)await showSite(state);else print('Setup cancelled. No resources were created.');
 }finally{fs.rmSync(secretFile,{force:true});}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error('\nSETUP STOPPED: '+e.message+'\nNothing is deleted on failure. Run setup again to resume, or check https://dash.cloudflare.com/.');process.exitCode=1;});
