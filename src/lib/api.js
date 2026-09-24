let csrfToken;
export async function api(path,{method='GET',body}={}) {
 let response;
 try { response=await fetch('/api/v1'+path,{method,credentials:'same-origin',headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'&&csrfToken?{'X-CSRF-Token':csrfToken}:{})},body:body?JSON.stringify(body):undefined}); }
 catch { throw Object.assign(new Error('The server could not be reached. Check the connection and retry.'),{code:'NETWORK_ERROR'}); }
 let data;
 try { const text=await response.text();data=text?JSON.parse(text):{}; }
 catch { throw Object.assign(new Error('The server returned an unreadable response.'),{code:'SERVICE_UNAVAILABLE',status:response.status}); }
 if(!data||typeof data!=='object'||Array.isArray(data)) throw Object.assign(new Error('The server returned an unreadable response.'),{code:'SERVICE_UNAVAILABLE',status:response.status});
 if(response.status===401)csrfToken=undefined;
 if(!response.ok) throw Object.assign(new Error(data.code),data);
 if(data.csrfToken) csrfToken=data.csrfToken;
 return data;
}
