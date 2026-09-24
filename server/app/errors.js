export class ApiError extends Error {
 constructor(code, status=400, fields) { super(code); Object.assign(this,{code,status,fields,committed:false,retryable:false}); }
}
