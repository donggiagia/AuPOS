import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, copyFileSync, statSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
const root=resolve(import.meta.dirname,'..');
const compose=readFileSync(join(root,'compose.yaml'),'utf8');
const commands=readFileSync(join(root,'deploy/README.md'),'utf8');
test('postgres 17 with persistent internal storage, no published database port',()=>{
  assert.match(compose,/image: postgres:17-alpine/);
  assert.match(compose,/pos_data:\/var\/lib\/postgresql\/data/);
  const dbBlock=compose.split('  db:')[1].split('  app:')[0];
  assert.doesNotMatch(dbBlock,/\n\s+ports:/);
});
test('POS API listens only on host loopback by default',()=>{
  assert.match(compose,/\$\{BIND_ADDRESS:-127\.0\.0\.1\}/);
  assert.match(compose,/\$\{APP_PORT:-3100\}/);
});
test('pgAdmin is optional and only accessible via SSH tunnel',()=>{
  assert.match(compose,/image: dpage\/pgadmin4:9\.19/);
  assert.match(compose,/profiles: \[admin\]/);
  assert.match(compose,/127\.0\.0\.1:\$\{PGADMIN_PORT:-5050\}:80/);
  assert.match(compose,/pgadmin_data:\/var\/lib\/pgadmin/);
  assert.match(commands,/SSH tunnel/i);
});
test('pgAdmin connection defaults to internal Docker DNS, without stored password',()=>{
  const cfg=JSON.parse(readFileSync(join(root,'deploy/pgadmin-servers.json'),'utf8'));
  const server=cfg.Servers['1'];
  assert.equal(server.Host,'db');
  assert.equal(server.Port,5432);
  assert.equal(server.MaintenanceDB,'pos_au');
  assert.equal(server.Username,'pos_au');
  assert.ok(!JSON.stringify(cfg).includes('Password'));
});
test('Shell scripts have clean syntax',()=>{
  for(const name of ['01-preflight','02-configure','03-deploy','04-check','05-backup','06-pgadmin-start','07-pgadmin-stop']){
    const r=spawnSync('bash',['-n',join(root,'deploy',`${name}.sh`)],{encoding:'utf8'});
    assert.equal(r.status,0,`${name}: ${r.stderr}`);
  }
});
test('Production setup creates private secrets and never overwrites existing .env',()=>{
  const tmp=mkdtempSync(join(tmpdir(),'posau-config-test-'));
  try{
    mkdirSync(join(tmp,'deploy'));
    copyFileSync(join(root,'deploy/02-configure.sh'),join(tmp,'deploy/02-configure.sh'));
    const env={...process.env,PGADMIN_EMAIL:'operator@example.org'};
    const first=spawnSync('bash',[join(tmp,'deploy/02-configure.sh'),'pos.example.com'],{encoding:'utf8',env});
    assert.equal(first.status,0,first.stderr);
    const path=join(tmp,'.env');
    assert.equal(statSync(path).mode & 0o077,0,'Only owner can access .env');
    const content=readFileSync(path,'utf8');
    assert.match(content,/APP_ORIGIN=https:\/\/pos\.example\.com/);
    assert.match(content,/BIND_ADDRESS=127\.0\.0\.1/);
    assert.match(content,/COOKIE_SECURE=true/);
    assert.match(content,/SEED_DEMO=false/);
    for(const key of ['DB_PASSWORD','APP_SECRET','PGADMIN_PASSWORD'])
      assert.match(content,new RegExp(`^${key}=[0-9a-f]{40,}$`,'m'));
    const second=spawnSync('bash',[join(tmp,'deploy/02-configure.sh'),'pos.example.com'],{encoding:'utf8',env});
    assert.equal(second.status,0,second.stderr);
    assert.equal(readFileSync(path,'utf8'),content,'Cannot overwrite existing credentials');
  }finally{rmSync(tmp,{recursive:true,force:true});}
});
test('No deployment script resets volumes or prints actual secrets',()=>{
  for(const name of ['02-configure','03-deploy','04-check','05-backup','06-pgadmin-start','07-pgadmin-stop']){
    const file=readFileSync(join(root,'deploy',`${name}.sh`),'utf8');
    assert.doesNotMatch(file,/docker\s+(?:compose\s+)?(?:down\s+-v|volume\s+prune)/);
  }
  const setup=readFileSync(join(root,'deploy/02-configure.sh'),'utf8');
  assert.doesNotMatch(setup,/(?:echo|printf)\s+.*\$\{?(?:DB_PASSWORD|PGADMIN_PASSWORD|APP_SECRET)/);
});
