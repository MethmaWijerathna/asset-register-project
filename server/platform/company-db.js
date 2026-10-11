import pg from 'pg';
import { migration } from './catalog.js';
const identifier = name => { if (!/^af_[a-f0-9]{32}(_run)?$/.test(name)) throw new Error('Invalid catalog locator'); return `"${name}"`; };
const literal = value => `'${value.replaceAll("'", "''")}'`;
export class CompanyDatabases {
 constructor(adminUrl) { this.adminUrl=adminUrl; this.admin=new pg.Pool({connectionString:adminUrl,max:2}); this.runtimeCount=0; this.runtimeWaiters=[];this.migrations=new Map(); }
 async ping() { await this.admin.query('SELECT 1'); }
 async applyMigrations(pool,role) {
  await pool.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC');
  await pool.query(await migration('company/001-administration.sql'));
  await pool.query(await migration('company/002-workspace-roles.sql'));
  await pool.query(await migration('company/003-administration-recovery.sql'));
  await pool.query(await migration('company/004-member-invitations.sql'));
  await pool.query(await migration('company/005-roles-permissions.sql'));
  await pool.query(await migration('company/006-audit-presentation.sql'));
  await pool.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
  await pool.query(`GRANT SELECT ON members,invitations,schema_versions,permissions,roles,role_permissions,member_roles TO ${role}`);
  await pool.query(`GRANT SELECT,INSERT ON audit TO ${role}`);
  await pool.query(`GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO ${role}`);
 }
 async migrate(instance) {
  let pending=this.migrations.get(instance.id);
  if(!pending) {
   pending=(async()=>{
    const role=identifier(instance.runtime_role),url=new URL(this.adminUrl);url.pathname='/'+instance.database_name;
    const pool=new pg.Pool({connectionString:url.toString(),max:1});
    try {
     await pool.query('BEGIN');
     await pool.query("SELECT pg_advisory_xact_lock(hashtextextended('assetflow-company-migrations',0))");
     if(!(await pool.query('SELECT 1 FROM schema_versions WHERE version=2')).rowCount) await pool.query(await migration('company/002-workspace-roles.sql'));
     if(!(await pool.query('SELECT 1 FROM schema_versions WHERE version=3')).rowCount) await pool.query(await migration('company/003-administration-recovery.sql'));
     if(!(await pool.query('SELECT 1 FROM schema_versions WHERE version=4')).rowCount) await pool.query(await migration('company/004-member-invitations.sql'));
     if(!(await pool.query('SELECT 1 FROM schema_versions WHERE version=5')).rowCount) await pool.query(await migration('company/005-roles-permissions.sql'));
     if(!(await pool.query('SELECT 1 FROM schema_versions WHERE version=6')).rowCount) await pool.query(await migration('company/006-audit-presentation.sql'));
     await pool.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
     await pool.query(`GRANT SELECT ON members,invitations,schema_versions,permissions,roles,role_permissions,member_roles TO ${role}`);
     await pool.query(`GRANT SELECT,INSERT ON audit TO ${role}`);
     await pool.query(`GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO ${role}`);
     await pool.query('COMMIT');
    }
    catch(error) { await pool.query('ROLLBACK');throw error; }
    finally { await pool.end(); }
   })();
   this.migrations.set(instance.id,pending);
   pending.catch(()=>this.migrations.delete(instance.id));
  }
  return pending;
 }
 async initialize(instance) {
  const db=identifier(instance.database_name), role=identifier(instance.runtime_role);
  const exists=await this.admin.query('SELECT 1 FROM pg_database WHERE datname=$1',[instance.database_name]);
  if (!exists.rowCount) await this.admin.query(`CREATE DATABASE ${db}`);
  if (!(await this.admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1',[instance.runtime_role])).rowCount)
   await this.admin.query(`CREATE ROLE ${role} LOGIN PASSWORD ${literal(instance.runtime_password)} NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT`);
  await this.admin.query(`REVOKE CONNECT ON DATABASE ${db} FROM PUBLIC`);
  await this.admin.query(`GRANT CONNECT ON DATABASE ${db} TO ${role}`);
  const url=new URL(this.adminUrl); url.pathname='/'+instance.database_name;
  const pool=new pg.Pool({connectionString:url.toString(),max:1});
  try {
   await pool.query('BEGIN');
   await this.applyMigrations(pool,role);
   const member=await pool.query("INSERT INTO members(id,issuer,subject,role) VALUES($1,$2,$3,'company_admin') ON CONFLICT(issuer,subject) DO NOTHING RETURNING id",[instance.id,instance.issuer,instance.subject]);
   if(member.rowCount) {
    await pool.query("INSERT INTO member_roles(member_id,role_id) SELECT $1,id FROM roles WHERE key='company_admin' ON CONFLICT DO NOTHING",[instance.id]);
    await pool.query("INSERT INTO audit(actor_id,action,outcome,presentation) VALUES($1,'company.initialized','committed',$2)",[instance.id,JSON.stringify({entityName:instance.company_name,entityId:instance.id})]);
   }
   await pool.query('COMMIT');
  } catch(error) { await pool.query('ROLLBACK'); throw error; } finally { await pool.end(); }
 }
 async withRuntime(instance, fn) {
  // Short-lived bounded pools avoid unbounded tenant pool growth and credentials reuse.
  if(this.runtimeCount>=5) await new Promise((resolve,reject)=>{const waiter={resolve,timer:setTimeout(()=>{this.runtimeWaiters=this.runtimeWaiters.filter(x=>x!==waiter);reject(new Error('Runtime capacity exceeded'));},5000)};this.runtimeWaiters.push(waiter);});
  else this.runtimeCount++;
  let pool;
  try {
   const url=new URL(this.adminUrl); url.pathname='/'+instance.database_name; url.username=instance.runtime_role; url.password=instance.runtime_password;
   pool=new pg.Pool({connectionString:url.toString(),max:1,connectionTimeoutMillis:5000});
   return await fn(pool);
  } finally {
   try { if(pool)await pool.end(); }
   finally { const waiter=this.runtimeWaiters.shift();if(waiter){clearTimeout(waiter.timer);waiter.resolve();}else this.runtimeCount--; }
  }
 }
 async withAdmin(instance, fn) {
  const url=new URL(this.adminUrl);url.pathname='/'+instance.database_name;
  const pool=new pg.Pool({connectionString:url.toString(),max:2,connectionTimeoutMillis:5000});
  const client=await pool.connect();
  const db={query:client.query.bind(client),freshQuery:pool.query.bind(pool)};
  try { return await fn(db); } finally { client.release();await pool.end(); }
 }
 async close() { await this.admin.end(); }
}
