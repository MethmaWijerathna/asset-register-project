import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const composeUrl=new URL('../../deploy/local/compose.yaml',import.meta.url);
const migrationUrl=new URL('../platform/migrations/catalog/006-provisioning-jobs.sql',import.meta.url);

test('clean-install matrix: one application image is gated behind local dependencies and migrations',async()=>{
 const compose=await readFile(composeUrl,'utf8');
 for(const service of ['postgres','keycloak','migrate','api','worker'])assert.match(compose,new RegExp(`^  ${service}:`,'m'));
 assert.equal((compose.match(/image: assetflow-local-app/g)||[]).length,3);
 assert.match(compose,/migrate: \{condition: service_completed_successfully\}/);
 assert.match(compose,/keycloak: \{condition: service_healthy\}/);
 assert.match(compose,/KC_HTTP_MANAGEMENT_SCHEME: http/);
 assert.match(compose,/127\.0\.0\.1:8443:8443/);assert.match(compose,/127\.0\.0\.1:3443:3443/);
 assert.match(compose,/postgres-data:\/var\/lib\/postgresql\/data/);
 assert.match(compose,/stop_grace_period: 2m/);
});

test('durable-work matrix: the catalog owns lease recovery and bounded retry state',async()=>{
 const migration=await readFile(migrationUrl,'utf8');
 assert.match(migration,/CREATE TABLE IF NOT EXISTS provisioning_jobs/);
 assert.match(migration,/state IN \('queued','running','retry','failed','completed'\)/);
 assert.match(migration,/lease_token uuid/);assert.match(migration,/leased_until timestamptz/);
 assert.match(migration,/max_attempts integer NOT NULL/);
 assert.match(migration,/SELECT id FROM instances WHERE state='pending'/);
 assert.match(migration,/ON CONFLICT\(instance_id\) DO NOTHING/);
});

test('upgrade matrix: API and worker cannot bypass the one-shot migration gate',async()=>{
 const compose=await readFile(composeUrl,'utf8');
 const api=compose.slice(compose.indexOf('  api:'),compose.indexOf('  worker:'));
 const worker=compose.slice(compose.indexOf('  worker:'),compose.indexOf('\nvolumes:'));
 for(const service of [api,worker]){
  assert.match(service,/migrate: \{condition: service_completed_successfully\}/);
  assert.match(service,/\/ready/);
 }
 assert.doesNotMatch(compose,/down\s+--volumes|DROP\s+DATABASE/i);
});

test('offline-restart matrix: runtime origins and published endpoints remain localhost-only',async()=>{
 const compose=await readFile(composeUrl,'utf8');
 assert.match(compose,/APP_ORIGIN: https:\/\/localhost:3443/);
 assert.match(compose,/OIDC_ISSUER: https:\/\/localhost:8443\/realms\/assetflow/g);
 for(const published of compose.matchAll(/ports:\s*\[([^\]]+)\]/g))assert.match(published[1],/127\.0\.0\.1:/);
 const runtime=compose.replace(/^\s*image:.*$/gm,'');
 assert.doesNotMatch(runtime,/https?:\/\/(?!localhost|127\.0\.0\.1)/);
});
