// The AI tier arrives from the browser, so it is normalised against this list before it is
// used to pick a model or written to a log line. Taking it raw did two unwanted things:
// a property lookup could reach an inherited name such as `__proto__` instead of a model id,
// and an arbitrary string of any length went straight into CloudWatch, where it could forge
// log fields or simply fill the group. Anything unrecognised becomes "default".
export const TIERS = ["default", "quick", "complex"];
const SET = new Set(TIERS);
export const normaliseTier = (v) => (typeof v === "string" && SET.has(v) ? v : "default");
