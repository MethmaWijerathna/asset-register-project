import https from 'node:https';
import http from 'node:http';
import {randomUUID,createHash} from 'node:crypto';
import {generateKeyPair,exportJWK,SignJWT} from 'jose';
export async function oidcFixture(tls) {
 const keys=await generateKeyPair('RS256'),wrongKeys=await generateKeyPair('RS256'),jwk=await exportJWK(keys.publicKey);jwk.kid='fixture';jwk.alg='RS256';
 const codes=new Map();let issuer;
 const server=(tls?https:http).createServer(tls||{},async(req,res)=>{
  res.setHeader('Content-Type','application/json');
  if(req.url==='/.well-known/openid-configuration') return res.end(JSON.stringify({issuer,authorization_endpoint:issuer+'/authorize',token_endpoint:issuer+'/token',jwks_uri:issuer+'/jwks',response_types_supported:['code'],subject_types_supported:['public'],id_token_signing_alg_values_supported:['RS256'],token_endpoint_auth_methods_supported:['client_secret_post','client_secret_basic'],code_challenge_methods_supported:['S256']}));
  if(req.url==='/jwks')return res.end(JSON.stringify({keys:[jwk]}));
  if(req.url==='/token'){
   let raw='';for await(const part of req)raw+=part;
   const params=new URLSearchParams(raw),code=codes.get(params.get('code'));codes.delete(params.get('code'));
   if(!code||createHash('sha256').update(params.get('code_verifier')||'').digest('base64url')!==code.challenge){res.statusCode=400;return res.end(JSON.stringify({error:'invalid_grant'}));}
   const token=await new SignJWT({local_approved:true,nonce:code.nonce,...code.claims}).setProtectedHeader({alg:'RS256',kid:'fixture'}).setIssuer(code.claims.iss||issuer).setSubject(code.subject).setAudience(code.claims.aud||'assetflow').setIssuedAt().setExpirationTime(code.claims.exp||'5m').sign(code.badSignature?wrongKeys.privateKey:keys.privateKey);
   return res.end(JSON.stringify({access_token:'fixture-access',token_type:'Bearer',expires_in:300,id_token:token}));
  }
  res.statusCode=404;res.end('{}');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));issuer='https://localhost:'+server.address().port;
 const customFetch=tls?undefined:(input,init)=>{const url=new URL(input);if(url.origin===issuer){url.protocol='http:';url.hostname='127.0.0.1';}return fetch(url,init);};
 return {issuer,customFetch,async close(){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));},authorize(url,subject,claims={},badSignature=false){const request=new URL(url),code=randomUUID();codes.set(code,{subject,claims,badSignature,nonce:request.searchParams.get('nonce'),challenge:request.searchParams.get('code_challenge')});const callback=new URL(request.searchParams.get('redirect_uri'));callback.searchParams.set('code',code);callback.searchParams.set('state',request.searchParams.get('state'));callback.searchParams.set('iss',issuer);return callback;}};
}
