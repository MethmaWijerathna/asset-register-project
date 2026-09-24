import {ApiError} from '../app/errors.js';

export function validateRecoveryPassword(password,username='') {
 if(typeof password!=='string'||password.length<14||password.length>256) throw new ApiError('PASSWORD_POLICY_REJECTED',400,{password:'Use between 14 and 256 characters.'});
 if(username&&password.toLocaleLowerCase()===username.toLocaleLowerCase()) throw new ApiError('PASSWORD_POLICY_REJECTED',400,{password:'The password cannot be the username.'});
 return password;
}

export function localRecoveryProvider({issuer,clientId,clientSecret,fetcher=fetch}) {
 const issuerUrl=new URL(issuer),realm=issuerUrl.pathname.split('/realms/')[1];
 if(issuerUrl.protocol!=='https:'||!realm||!clientId||!clientSecret) throw new Error('Valid local recovery provider configuration is required');
 const base=issuerUrl.origin;
 async function accessToken() {
  const response=await fetcher(issuer+'/protocol/openid-connect/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id:clientId,client_secret:clientSecret})});
  if(!response.ok) throw new Error('Recovery provider authentication failed');
  const data=await response.json();if(typeof data.access_token!=='string')throw new Error('Recovery provider returned no access token');return data.access_token;
 }
 async function request(subject,path='',method='GET',body) {
  const token=await accessToken(),response=await fetcher(`${base}/admin/realms/${encodeURIComponent(realm)}/users/${encodeURIComponent(subject)}${path}`,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  if(!response.ok) {
   if(response.status===400&&path==='/reset-password'&&method==='PUT') throw new ApiError('PASSWORD_POLICY_REJECTED',400,{password:'Choose a password that satisfies the local identity policy.'});
   throw new Error(`Recovery provider operation failed (${response.status})`);
  }
  return response.status===204?null:response;
 }
 return {
  async validate(subject,password) { const user=await(await request(subject)).json();validateRecoveryPassword(password,user.username); },
  async reset(subject,password) { await request(subject,'/reset-password','PUT',{type:'password',value:password,temporary:false});await request(subject,'/logout','POST'); }
 };
}
