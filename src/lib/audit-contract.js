// The writer, reader, search, and browser share this exact visible-text policy.
export function safeAuditText(value,max=200) {
 return typeof value==='string'&&value.trim()&&[...value].length<=max&&!/[\u0000-\u001f\u007f-\u009f]/u.test(value)?value:null;
}
export const auditOutcomes=['committed','denied','failed','claimed','pending','unknown'];
export function validAuditDay(value,{exclusive=false}={}) {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'0001-01-01'||value>(exclusive?'9999-12-30':'9999-12-31'))return false;
 const date=new Date(value+'T00:00:00.000Z');return Number.isFinite(+date)&&date.toISOString().slice(0,10)===value;
}
export function auditFilterErrors(query) {
 const errors={};
 if(query.search&&(!safeAuditText(query.search,200)))errors.search='Enter up to 200 characters without control characters.';
 if(query.action&&(!safeAuditText(query.action,100)||!/^[a-z][a-z0-9.-]*$/.test(query.action)))errors.action='Enter an action identifier of up to 100 lowercase letters, digits, dots or hyphens.';
 if(query.outcome&&!auditOutcomes.includes(query.outcome))errors.outcome='Choose a listed outcome.';
 if(query.from&&!validAuditDay(query.from))errors.from='Enter a valid UTC date from year 0001 to 9999.';
 if(query.to&&!validAuditDay(query.to,{exclusive:true}))errors.to='Enter a valid UTC date no later than 9999-12-30.';
 if(query.from&&query.to&&query.from>query.to)errors.to='End date must be on or after the start date.';
 return errors;
}
