import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { ApiError } from './errors.js';
export const hash = token => createHash('sha256').update(token).digest('hex');
export const secret = () => randomBytes(32).toString('base64url');
export function cookie(req,name) { const value=req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'=')); return value?.slice(name.length+1); }
export const cookieOptions={httpOnly:true,secure:true,sameSite:'lax',path:'/'};
export function sameSecret(a,b) { if(typeof a!=='string'||typeof b!=='string')return false;const left=Buffer.from(a),right=Buffer.from(b);return left.length===right.length&&timingSafeEqual(left,right); }
export class Sessions {
 constructor(pool) { this.pool=pool; }
 async issue(req,res,identity) {
  await this.remove(req);
  await this.pool.query('DELETE FROM sessions WHERE expires_at<=now()');
  const token=secret(), csrf=secret();
  await this.pool.query("INSERT INTO sessions(token_hash,issuer,subject,verified_email,csrf,expires_at) VALUES($1,$2,$3,$4,$5,now()+interval '30 minutes')",[hash(token),identity.issuer,identity.subject,identity.email||null,csrf]);
  res.cookie('__Host-af-session',token,{...cookieOptions,maxAge:1800000});
 }
 async remove(req) { const token=cookie(req,'__Host-af-session'); if(token) await this.pool.query('DELETE FROM sessions WHERE token_hash=$1',[hash(token)]); }
 async get(req) {
  const token=cookie(req,'__Host-af-session');
  if(!token) throw new ApiError('SIGN_IN_REQUIRED',401);
  const row=(await this.pool.query('SELECT * FROM sessions WHERE token_hash=$1 AND expires_at>now()',[hash(token)])).rows[0];
  if(!row) { await this.pool.query('DELETE FROM sessions WHERE token_hash=$1',[hash(token)]); throw new ApiError('SESSION_EXPIRED',401); }
  return row;
 }
 csrf(req,session,origin) {
  if(req.headers.origin!==origin||!sameSecret(req.headers['x-csrf-token'],session.csrf)) throw new ApiError('CSRF_REJECTED',403);
 }
}
