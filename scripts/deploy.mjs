import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export async function publish({image,previous,buildId,apply,verify}){
 try{await apply(image);await verify(image,buildId);}
 catch(error){
  if(!previous)throw new Error(`${error.message}; no previous image exists`,{cause:error});
  try{await apply(previous);await verify(previous);}
  catch(rollback){throw new Error(`${error.message}; ROLLBACK FAILED: ${rollback.message}`,{cause:rollback});}
  throw new Error(`${error.message}; previous image restored and verified`,{cause:error});
 }
}

export function deploymentOptions(args) {
 return {fullTests:args.includes('--full-tests'),rollback:args.includes('--rollback')};
}

async function main(){
 const options=deploymentOptions(process.argv.slice(2));
 const run=(cmd,args,options={})=>execFileSync(cmd,args,{stdio:'inherit',...options});
 const output=(cmd,args)=>run(cmd,args,{stdio:['ignore','pipe','inherit'],encoding:'utf8'}).trim();
 const project=process.env.DEPLOY_PROJECT||'mxw01-web';
 if(!/^[a-z0-9_-]+$/.test(project))throw new Error('Invalid Compose project');
 const base=process.env.DEPLOY_COMPOSE||'compose.yaml';
 const url=process.env.DEPLOY_URL||'https://mxw01.proxlocal.duckdns.org';
 if(!url.startsWith('https://')&&!process.env.DEPLOY_COMPOSE)throw new Error('Production verification requires HTTPS');
 const dir=`.git/deploy/${project}`;mkdirSync(dir,{recursive:true});
 const override=`${dir}/image.json`,stateFile=`${dir}/state.json`;
 const compose=['compose','-p',project,'-f',base];
 const current=()=>output('docker',[...compose,'ps','-q','web']);
 const oldContainer=current();
 const previous=oldContainer?output('docker',['inspect','--format','{{.Image}}',oldContainer]):null;
 const apply=async image=>{
  writeFileSync(override,JSON.stringify({services:{web:{image}}}));
  run('docker',[...compose,'-f',override,'up','-d','--no-build','--wait','--wait-timeout','90','web']);
 };
 const verify=async(image,id)=>{
  const container=current();
  const expected=output('docker',['image','inspect','--format','{{.Id}}',image]);
  if(output('docker',['inspect','--format','{{.Image}}',container])!==expected)throw new Error('Running image mismatch');
  const read=path=>run('docker',['exec',container,'cat','/usr/share/nginx/html/'+path],{stdio:['ignore','pipe','inherit']});
  const get=path=>run('curl',['--fail','--silent','--show-error','--max-time','20',`${url}/${path}`],{stdio:['ignore','pipe','inherit']});
  let version;
  try{version=JSON.parse(read('version.json'));}catch{}
  if(id&&version?.id!==id)throw new Error('Image version mismatch');
  for(let attempt=0;attempt<10;attempt++){
   try{
    if(version){const served=JSON.parse(get('version.json?check='+Date.now()));if(served.id!==version.id)throw new Error('HTTPS version mismatch');}
    if(!get('?check='+Date.now()).equals(read('index.html')))throw new Error('HTTPS HTML bytes mismatch');
    break;
   }catch(error){if(attempt===9)throw error;await new Promise(r=>setTimeout(r,2000));}
  }
  if(version){
   const worker=get(`sw.js?v=${version.id}`);if(!worker.equals(read('sw.js')))throw new Error('HTTPS worker bytes mismatch');
   const assets=JSON.parse(worker.toString().match(/const ASSETS = (\[[^;]+\]);/)[1]);
   const fonts=JSON.parse(worker.toString().match(/const FONT_ASSETS = (\[[^;]+\]);/)?.[1]||'[]');
   for(const asset of [...assets,...fonts].filter(p=>p!=='./')){
    if(!get(asset.slice(2)).equals(read(asset.slice(2).split('?')[0])))throw new Error('HTTPS resource bytes mismatch: '+asset);
   }
  }
  console.log(`VERIFIED ${url} image=${expected} build=${version?.id||'legacy (exact HTML)'}`);
 };
 if(options.rollback){
  const state=JSON.parse(readFileSync(stateFile));
  if(!state.previous)throw new Error('No saved previous image');
  await publish({image:state.previous,previous,apply,verify});
  writeFileSync(stateFile,JSON.stringify({previous,current:state.previous},null,2));return;
 }
 const branch=output('git',['branch','--show-current']),commit=output('git',['rev-parse','HEAD']);
 const dirty=String(Boolean(output('git',['status','--porcelain'])));
 if(dirty!=='false')throw new Error('Commit or preserve pending changes before deployment; clean metadata required');
 const uid=output('id',['-u']),gid=output('id',['-g']);
 const volume=`${process.cwd()}:/work`;
 console.log(options.fullTests ? 'CHECKS full test suites explicitly requested' : 'CHECKS no automatic test suites; build, health, HTTPS verification and rollback remain enabled');
 if(options.fullTests)run('docker',['run','--rm','--user',`${uid}:${gid}`,'-e','HOME=/tmp','-v',volume,'-w','/work','node:22.22.0-alpine','sh','-c','npm ci --ignore-scripts && npm test']);
 const image=`mxw01-web:${commit.slice(0,12)}-${Date.now()}`;
 run('docker',['build','--build-arg',`BUILD_BRANCH=${branch}`,'--build-arg',`BUILD_COMMIT=${commit}`,'--build-arg',`BUILD_DIRTY=${dirty}`,'-t',image,'.']);
 const testName=`${project}-candidate-${process.pid}`;
 let buildId;
 try{
  run('docker',['run','-d','--name',testName,'--read-only','--tmpfs','/tmp:rw,noexec,nosuid,size=16m','--cap-drop','ALL','--security-opt','no-new-privileges:true','-p','127.0.0.1::8080',image]);
  const port=output('docker',['port',testName,'8080/tcp']).split(':').at(-1);
  buildId=JSON.parse(output('docker',['exec',testName,'cat','/usr/share/nginx/html/version.json'])).id;
  if(options.fullTests)run('docker',['run','--rm','--ipc=host','--network','host','--user',`${uid}:${gid}`,'-e','HOME=/tmp','-e',`TEST_BASE_URL=http://127.0.0.1:${port}`,'-v',volume,'-w','/work','mcr.microsoft.com/playwright:v1.58.2-noble','npm','run','test:browser','--','--output=/tmp/mxw01-browser-results']);
 }finally{run('docker',['rm','-f',testName]);}
 if(output('git',['rev-parse','HEAD'])!==commit||String(Boolean(output('git',['status','--porcelain'])))!==dirty)throw new Error('Working tree changed during verification; refusing publication');
 writeFileSync(stateFile,JSON.stringify({previous,current:image,buildId},null,2));
 console.log(`PUBLISH ${image}; previous=${previous}; rollback: npm run deploy -- --rollback`);
 await publish({image,previous,buildId,apply,verify});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1;});
