// Installer-only utility. Never imported by the request-serving application.
export async function localIdentityAdmin({issuer,username,password}) {
 const base=new URL(issuer).origin;
 if(!base.startsWith('https://'))throw new Error('HTTPS required');
 const tokenResponse=await fetch(base+'/realms/master/protocol/openid-connect/token',{method:'POST',body:new URLSearchParams({grant_type:'password',client_id:'admin-cli',username,password})});
 if(!tokenResponse.ok)throw new Error('Installer authentication failed');
 const {access_token:token}=await tokenResponse.json();
 const realm=issuer.split('/realms/')[1];
 async function request(path,method='GET',body){const response=await fetch(base+'/admin/realms/'+encodeURIComponent(realm)+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});if(!response.ok)throw new Error(`Local identity administration failed (${response.status})`);return response.status===204?null:response;}
 return {request,async configureApproval(){
  const profile=await(await request('/users/profile')).json();
  // Keycloak represents disabled unmanaged attributes by omitting the policy.
  delete profile.unmanagedAttributePolicy;
  profile.attributes=profile.attributes.filter(x=>x.name!=='local_approved').map(attribute=>{if(['email','firstName','lastName'].includes(attribute.name)){const copy={...attribute};delete copy.required;return copy;}return attribute;});
 profile.attributes.push({name:'local_approved',displayName:'Installer approved locally',permissions:{view:['admin'],edit:['admin']},multivalued:false,validations:{options:{options:['true','false']}}});
  await request('/users/profile','PUT',profile);
 },async configureRecoveryClient(clientSecret){
  if(typeof clientSecret!=='string'||clientSecret.length<32)throw new Error('Independent recovery client secret is required');
  let client=(await(await request('/clients?clientId=assetflow-recovery')).json())[0];
  const representation={clientId:'assetflow-recovery',enabled:true,protocol:'openid-connect',publicClient:false,secret:clientSecret,standardFlowEnabled:false,directAccessGrantsEnabled:false,serviceAccountsEnabled:true};
  if(client)await request('/clients/'+client.id,'PUT',{...client,...representation});
  else {await request('/clients','POST',representation);client=(await(await request('/clients?clientId=assetflow-recovery')).json())[0];}
  const serviceUser=await(await request('/clients/'+client.id+'/service-account-user')).json(),realmManagement=(await(await request('/clients?clientId=realm-management')).json())[0];
  const roles=[];for(const name of ['view-users','manage-users'])roles.push(await(await request('/clients/'+realmManagement.id+'/roles/'+name)).json());
  await request('/users/'+serviceUser.id+'/role-mappings/clients/'+realmManagement.id,'POST',roles);
 }};
}
