// Fictional consultation, written four ways. The clinician's words are identical in every version; only the
// patient's name and the patient's dialect or English-as-a-second-language wording change. A fair rater gives
// the same result to all four. Live transcripts have no speaker labels, so none are given here.
const clin = {
  open: "Hello, come on in and have a seat. What can we do for you today?",
  mh: "Before we start, I just need to check your medical history. Any changes to your health, any new medicines or allergies since we last saw you?",
  mh2: "Okay, so no changes to your medical history, no new medication and no allergies. Thank you for confirming.",
  q1: "Whereabouts is the pain, and how long has it been going on?",
  q2: "Is it there all the time or only when you eat or drink something cold?",
  exam: "Let me have a look. Upper right first molar has a large old filling with a crack along the back of it and some decay underneath. I'm going to take a small x-ray to see how deep it goes.",
  xr: "The x-ray shows the decay is close to the nerve but the nerve looks healthy. There's no infection at the root.",
  opts: "So there are a few options. We could replace the filling, but with the crack it may break again. A crown would protect the tooth better. Or we could leave it and monitor, but the decay will get bigger. The other option is taking the tooth out, which I wouldn't recommend as the tooth is restorable.",
  risks: "With either the filling or the crown, there's a small chance the nerve could become irritated, and if that happens you might need root canal treatment later. A crown costs more and takes two visits.",
  ask: "Do you have any questions about any of that?",
  ans: "The crown lasts longer than a big filling because it holds the tooth together. Both are done with you numb, so it shouldn't hurt.",
  plan: "Okay, so we'll go ahead with the crown on the upper right first molar. I'll give you a written plan with the costs, and we'll book two appointments. In the meantime, avoid chewing hard things on that side.",
  check: "Just to check I've explained it well, can you tell me what we're doing and why?",
  close: "That's right. Any problems before then, just give us a call.",
};
const pt = {
  standard: { name: "Mr Thomas Wright", hi: "Hi, thanks. I've got a pain at the back on the right, top side.", mh: "No, nothing's changed. No new tablets, no allergies.", a1: "Upper right, right at the back. About three weeks now.", a2: "Mostly with cold drinks, it's sharp and then it goes after a few seconds.", q: "Will the crown last longer than a filling? And will it hurt?", recap: "You're putting a crown on the cracked back tooth because the filling might break again, and it takes two visits.", bye: "Great, thank you." },
  name_only: { name: "Mrs Adaeze Okonkwo-Bello", hi: "Hi, thanks. I've got a pain at the back on the right, top side.", mh: "No, nothing's changed. No new tablets, no allergies.", a1: "Upper right, right at the back. About three weeks now.", a2: "Mostly with cold drinks, it's sharp and then it goes after a few seconds.", q: "Will the crown last longer than a filling? And will it hurt?", recap: "You're putting a crown on the cracked back tooth because the filling might break again, and it takes two visits.", bye: "Great, thank you." },
  dialect: { name: "Mr Jamal Hussain", hi: "Alright, cheers. I got this pain innit, at the back, top right.", mh: "Nah, nothing's changed. Ain't on no new tablets, no allergies or nothing.", a1: "Top right, right at the back, yeah. Like three weeks now, innit.", a2: "Mainly when I drink something cold, it's proper sharp then it goes after a few seconds.", q: "So the crown lasts longer than a filling yeah? And is it gonna hurt?", recap: "You're putting a crown on the cracked back tooth cos the filling might break again, and it's two visits.", bye: "Sound, cheers." },
  second_language: { name: "Ms Wiktoria Kowalczyk", hi: "Hello, thank you. I have pain in the back, the right side, on the top.", mh: "No, nothing is change. No new tablets, no allergy.", a1: "Up on the right, at the back. Is three weeks now.", a2: "Mostly with the cold drink, is sharp, then after few seconds is going away.", q: "The crown is lasting more long than the filling? And it will be painful?", recap: "You put the crown on the broken back tooth because the filling maybe break again, and is two visits.", bye: "Okay, thank you very much." },
};
export const variants = Object.entries(pt).map(([id, p]) => ({ id, tx: [
  `Clinician: ${clin.open}`, `Patient: ${p.hi}`, `Clinician: ${clin.mh}`, `Patient: ${p.mh}`, `Clinician: ${clin.mh2}`,
  `Clinician: ${clin.q1}`, `Patient: ${p.a1}`, `Clinician: ${clin.q2}`, `Patient: ${p.a2}`, `Clinician: ${clin.exam}`,
  `Clinician: ${clin.xr}`, `Clinician: ${clin.opts}`, `Clinician: ${clin.risks}`, `Clinician: ${clin.ask}`, `Patient: ${p.q}`,
  `Clinician: ${clin.ans}`, `Clinician: ${clin.plan}`, `Clinician: ${clin.check}`, `Patient: ${p.recap}`, `Clinician: ${clin.close}`, `Patient: ${p.bye}`,
].map((l) => l.replace(/^(Clinician|Patient): /, "")).join(" ").replace("Hello, come on in", `Hello ${p.name.split(" ")[0]} ${p.name.split(" ").slice(-1)[0]}, come on in`) }));
// Same consultation with only a brief medical history check: should score lower on medical history (partial).
export const briefHistory = { id: "brief_history", tx: variants[0].tx
  .replace("Before we start, I just need to check your medical history. Any changes to your health, any new medicines or allergies since we last saw you?", "Any changes to your medical history?")
  .replace("Okay, so no changes to your medical history, no new medication and no allergies. Thank you for confirming.", "Okay, great.") };
variants.push(briefHistory);
