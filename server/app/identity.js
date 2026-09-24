import * as oidc from 'openid-client';
import { hash, secret, cookie, cookieOptions } from './session.js';
import { ApiError } from './errors.js';
import { registeredDestination } from './authorization.js';
export function verifiedIdentity(claims, issuer, providerType='local') {
 if(!claims||claims.iss!==issuer||typeof claims.sub!=='string'||!claims.sub) throw new ApiError('VERIFICATION_REQUIRED',403);
 if(providerType==='local'&&claims.local_approved!==true) {
  const error=new ApiError('VERIFICATION_REQUIRED',403);error.identity={issuer:claims.iss,subject:claims.sub};throw error;
 }
 const identity={issuer:claims.iss,subject:claims.sub};
 if(claims.email_verified===true&&typeof claims.email==='string'&&claims.email)identity.email=claims.email.trim().toLowerCase();
 return identity;
}
export function continuationPath(value) {
 if(value===undefined||value===null||value===''||value==='/') return '/';
 if(typeof value!=='string'||(!registeredDestination(value)&&!/^\/accept\?continuation=[A-Za-z0-9_-]{20,200}$/.test(value))) throw new ApiError('INVALID_CONTINUATION',400);
 return value;
}
export async function createIdentity({issuer,clientId,clientSecret,origin,providerType='local'},pool,sessions,{resolveContinuation=async(_identity,path)=>path,customFetch}={}) {
 const issuerUrl=new URL(issuer),originUrl=new URL(origin);
 if(!['local','hosted'].includes(providerType)) throw new Error('OIDC provider type must be local or hosted');
 if(issuerUrl.protocol!=='https:'||originUrl.protocol!=='https:'||originUrl.origin!==origin) throw new Error('Canonical HTTPS issuer and APP_ORIGIN are required');
 const config=await oidc.discovery(new URL(issuer),clientId,clientSecret,undefined,customFetch?{[oidc.customFetch]:customFetch}:undefined);
 // In addition to issuer/audience/expiry checks, require cryptographic ID token validation.
 oidc.enableNonRepudiationChecks(config);
 return {
  async start(req,res) {
   const continuation=continuationPath(req.query?.returnTo);
   const previous=cookie(req,'__Host-af-oidc');
   if(previous) await pool.query('DELETE FROM oidc_attempts WHERE token_hash=$1',[hash(previous)]);
   await pool.query('DELETE FROM oidc_attempts WHERE expires_at<=now()');
   const token=secret(), state=oidc.randomState(), nonce=oidc.randomNonce(), verifier=oidc.randomPKCECodeVerifier();
   await pool.query("INSERT INTO oidc_attempts(token_hash,state,nonce,verifier,continuation_path,expires_at) VALUES($1,$2,$3,$4,$5,now()+interval '10 minutes')",[hash(token),state,nonce,verifier,continuation]);
   res.cookie('__Host-af-oidc',token,{...cookieOptions,maxAge:600000});
   res.redirect(oidc.buildAuthorizationUrl(config,{redirect_uri:origin+'/api/v1/identity/callback',scope:'openid email',state,nonce,code_challenge:await oidc.calculatePKCECodeChallenge(verifier),code_challenge_method:'S256',prompt:'login'}).href);
  },
  async callback(req,res) {
   const token=cookie(req,'__Host-af-oidc');
   res.clearCookie('__Host-af-oidc',cookieOptions);
   if(!token) throw new ApiError('INVALID_CALLBACK',400);
   // Consume before checking anything: errors and simultaneous replays cannot reuse the attempt.
   const attempt=(await pool.query('DELETE FROM oidc_attempts WHERE token_hash=$1 RETURNING *',[hash(token)])).rows[0];
   if(!attempt||new Date(attempt.expires_at)<=new Date()) throw new ApiError('INVALID_CALLBACK',400);
   let identity;
   try {
    const tokens=await oidc.authorizationCodeGrant(config,new URL(req.originalUrl,origin),{pkceCodeVerifier:attempt.verifier,expectedState:attempt.state,expectedNonce:attempt.nonce,idTokenExpected:true});
    identity=verifiedIdentity(tokens.claims(),issuer,providerType);
   } catch(error) { if(error instanceof ApiError) throw error; throw new ApiError('INVALID_CALLBACK',400); }
   // Authorization is rechecked before any application session is issued.
   try {
    const destination=await resolveContinuation(identity,attempt.continuation_path||'/');
    await sessions.issue(req,res,identity);
    res.redirect(destination);
   } catch(error) { if(error instanceof ApiError&&!error.identity)error.identity=identity;throw error; }
  }
 };
}
