"use strict";
// ================= dentomic prescribing notes =================
// The practice's own prescribing reference, written by a GDC-registered clinician. This file is the ONLY place
// a dose appears anywhere in dentomic.
//
// Why it is written rather than licensed: BNF and BNFC content needs a licence from RPS for commercial use
// (hyperlinks to the NICE version included) and may not be used in AI tools at all; SDCEP's Drug Prescribing
// for Dentistry allows commercial use only with written permission from NHS Education for Scotland; and the
// electronic medicines compendium bars commercial use and commercial linking. Facts are not copyright, but the
// way a formulary expresses them is, so each entry here has to be written from scratch by the clinical author,
// not copied or reworded from any of those sources.
//
// HOW TO ADD AN ENTRY
//   1. Write it yourself, in your own words, for the medicine as you prescribe it in practice.
//   2. Set author to the clinician who wrote it and reviewed to the date they last checked it.
//   3. Keep it a reference, not a calculator. dentomic never takes a patient's age, weight or condition and
//      returns a dose: software that works out a dose for an individual patient is likely to be a medical
//      device, which dentomic deliberately is not.
//   4. The AI never writes, rewrites, summarises or paraphrases anything in this file, and nothing from a
//      licensed formulary is ever pasted into it or into a prompt.
//
// Shape of an entry, keyed by the medicine id in js/rx.js:
//   amox: {
//     adult: "...", child: "...",           // as you prescribe it, in your words
//     cautions: ["...", "..."],             // what you check before prescribing
//     notes: "...",                         // anything else you want the team to see
//     author: "Dr L B Gazi BDS", reviewed: "2026-11-25",
//   }
window.RX_NOTES = {
  // The clinical author who signs off this reference. Leave author blank until the entries are written and
  // checked: the Medicines tab shows an "awaiting clinical sign-off" line while it is empty.
  signoff: { author: "", reviewed: "", source: "Written for dentomic by its clinical author. Not reproduced from any formulary." },
  entries: {
    // No entries yet. Add them as above.
  },
};
