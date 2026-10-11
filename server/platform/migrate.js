import {fileURLToPath} from 'node:url';
import {catalogPool} from './catalog.js';
import {CompanyDatabases} from './company-db.js';
import {Readiness} from './readiness.js';

export async function migrateEnvironment(env=process.env) {
 for(const name of ['CATALOG_URL','PROVISIONER_URL'])if(!env[name])throw new Error(`Missing ${name}`);
 const catalog=catalogPool(env.CATALOG_URL),databases=new CompanyDatabases(env.PROVISIONER_URL);
 try {const readiness=new Readiness({catalog,databases});await readiness.migrate();}
 finally {await databases.close();await catalog.end();}
}
if(process.argv[1]===fileURLToPath(import.meta.url))migrateEnvironment().catch(error=>{console.error('Migration gate failed.',{stage:error?.stage||'startup',instanceId:error?.instanceId});process.exitCode=1;});
