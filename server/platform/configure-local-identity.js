import {localIdentityAdmin} from './local-identity-admin.js';
try {
 const env=process.env;
 if(!env.OIDC_ISSUER||!env.KEYCLOAK_ADMIN||!env.KEYCLOAK_ADMIN_PASSWORD)throw new Error('Missing installer configuration');
 const admin=await localIdentityAdmin({issuer:env.OIDC_ISSUER,username:env.KEYCLOAK_ADMIN,password:env.KEYCLOAK_ADMIN_PASSWORD});
 await admin.configureApproval();
 if(env.OIDC_RECOVERY_CLIENT_SECRET)await admin.configureRecoveryClient(env.OIDC_RECOVERY_CLIENT_SECRET);
 console.log('Local approval is admin-only and the recovery client is restricted to user credential/session operations.');
} catch {console.error('Local identity configuration failed. Check local HTTPS trust and installer credentials.');process.exitCode=1;}
