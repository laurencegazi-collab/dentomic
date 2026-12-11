// Pilot allowances: request counts, not unique sessions. UTC calendar month.
export const PLANS = Object.freeze({
 free: {notes:30, quick:60},
 hygienist: {notes:500, quick:1000, perio:500},
 premium: {notes:1000, quick:2000, perio:1000, letters:200, consent:150, lens:100, check:500, templates:100},
 elite: {notes:1500, quick:3000, perio:1500, letters:400, consent:300, lens:250, check:1500, templates:200, coach:8, translate:200, complex:750}
});
const FEATURES = new Map(Object.entries({
 notes:['notes','WRITE',4000], quick:['quick','QUICK',1000], perio:['perio','QUICK',4000],
 letter:['letters','DOCUMENT',4000], letterReview:['letters','DOCUMENT',4000], consent:['consent','DOCUMENT',5000],
 lens:['lens','LENS',12000], coach:['coach','COACH',4000], check:['check','CHECK',4000],
 templates:['templates','BEST',6000], translate:['translate','DOCUMENT',5000], complex:['complex','BEST',8000]
}));
export function routeFeature(feature, plan) {
 const f = FEATURES.get(feature); const p = Object.hasOwn(PLANS,plan) ? PLANS[plan] : null;
 if (!f || !p || !Object.hasOwn(p,f[0])) return null;
 return {bucket:f[0], modelKey:f[1], maxTokens:f[2], limit:p[f[0]]};
}
