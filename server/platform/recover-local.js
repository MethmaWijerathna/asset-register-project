import {catalogPool,migrateCatalog} from './catalog.js';
import {CompanyDatabases} from './company-db.js';
import {issueRecoveryProof} from '../app/recovery.js';
// Run only by the trusted installer after locally verifying the existing member.
const subject=process.argv[2];
if(!subject||!process.env.OIDC_ISSUER||!process.env.CATALOG_URL||!process.env.PROVISIONER_URL||process.env.LOCAL_RECOVERY_VERIFIED!=='yes') {
 console.error('Verify the existing member locally, then set LOCAL_RECOVERY_VERIFIED=yes and run with their immutable Keycloak user UUID.');
 process.exitCode=1;
} else {
 const pool=catalogPool(process.env.CATALOG_URL),databases=new CompanyDatabases(process.env.PROVISIONER_URL);
 try {
  await migrateCatalog(pool);
  const issued=await issueRecoveryProof({pool,databases,issuer:process.env.OIDC_ISSUER,subject});
  console.log('Open '+new URL('/recover',process.env.APP_ORIGIN||'https://localhost:3443').href);
  console.log('Recovery code (shown once): '+issued.proof);
  console.log('Expires at: '+issued.expiresAt.toISOString());
 } catch { console.error('Recovery proof issuance failed. Check configuration, Company membership, and the verified subject.');process.exitCode=1; }
 finally {await databases.close();await pool.end();}
}
