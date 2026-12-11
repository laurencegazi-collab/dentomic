"use strict";
// ================= dm+d: the medicines data behind the Medicines finder =================
// Source: the NHS dictionary of medicines and devices (dm+d), authored by the NHS Business Services Authority
// with NHS England on behalf of the Department of Health and Social Care. dm+d is Crown copyright and is
// published under the Open Government Licence v3.0, free to use commercially with attribution, and released
// weekly as XML through NHS England's TRUD service (https://isd.digital.nhs.uk/trud/).
//
// Attribution, shown in the app and required by the licence:
//   "Contains dm+d data from NHS England and the NHSBSA. © Crown copyright. Open Government Licence v3.0."
//
// WHY dm+d AND NOT THE BNF: BNF and BNFC content is jointly owned by Pharmaceutical Press, BMJ Group and
// RCPCH Publications. A commercial product needs a licence from RPS even to insert hyperlinks to the NICE
// version, and BNF content is not permitted in AI tools or large language models at all. The electronic
// medicines compendium bars commercial use, commercial linking and inclusion in prescribing systems. dm+d is
// the one UK medicines dataset that is free to build on. It carries names, strengths, forms and codes, and no
// doses: doses in dentomic come only from the practice's own prescribing notes (js/rx-notes.js).
//
// ON THE LIVE SITE: a weekly job reads the dm+d XML from TRUD, filters to the virtual therapeutic moieties
// (VTMs) below, and writes the virtual medicinal products (VMPs) with their dm+d codes into this shape:
//   { vtm: "amox", products: [{ desc, form, code }] }
// Until that job runs, the products below carry no dm+d codes: a code is an identifier used for prescribing
// and transfer of care, so dentomic shows the real one from the feed or none at all, never a made-up one.
window.DMD = {
  licence: "Contains dm+d data from NHS England and the NHSBSA. © Crown copyright. Open Government Licence v3.0.",
  loaded: false, // true once the TRUD feed has been read; false means the starter list below
  // Dental VTMs and their common UK products. desc = the dm+d style product description.
  products: {
    phenoxy: [
      { desc: "Phenoxymethylpenicillin 250mg tablets", form: "Tablet" },
      { desc: "Phenoxymethylpenicillin 250mg/5ml oral solution", form: "Oral solution" },
    ],
    amox: [
      { desc: "Amoxicillin 250mg capsules", form: "Capsule" },
      { desc: "Amoxicillin 500mg capsules", form: "Capsule" },
      { desc: "Amoxicillin 3g oral powder sachets sugar free", form: "Oral powder" },
      { desc: "Amoxicillin 125mg/5ml oral suspension", form: "Oral suspension" },
      { desc: "Amoxicillin 250mg/5ml oral suspension", form: "Oral suspension" },
    ],
    metro: [
      { desc: "Metronidazole 200mg tablets", form: "Tablet" },
      { desc: "Metronidazole 400mg tablets", form: "Tablet" },
      { desc: "Metronidazole 200mg/5ml oral suspension", form: "Oral suspension" },
    ],
    clari: [
      { desc: "Clarithromycin 250mg tablets", form: "Tablet" },
      { desc: "Clarithromycin 500mg tablets", form: "Tablet" },
      { desc: "Clarithromycin 125mg/5ml oral suspension", form: "Oral suspension" },
      { desc: "Clarithromycin 250mg/5ml oral suspension", form: "Oral suspension" },
    ],
    clinda: [
      { desc: "Clindamycin 75mg capsules", form: "Capsule" },
      { desc: "Clindamycin 150mg capsules", form: "Capsule" },
    ],
    azith: [
      { desc: "Azithromycin 250mg capsules", form: "Capsule" },
      { desc: "Azithromycin 500mg tablets", form: "Tablet" },
      { desc: "Azithromycin 200mg/5ml oral suspension", form: "Oral suspension" },
    ],
    ibu: [
      { desc: "Ibuprofen 200mg tablets", form: "Tablet" },
      { desc: "Ibuprofen 400mg tablets", form: "Tablet" },
      { desc: "Ibuprofen 600mg tablets", form: "Tablet" },
      { desc: "Ibuprofen 100mg/5ml oral suspension sugar free", form: "Oral suspension" },
    ],
    para: [
      { desc: "Paracetamol 500mg tablets", form: "Tablet" },
      { desc: "Paracetamol 500mg soluble tablets", form: "Soluble tablet" },
      { desc: "Paracetamol 120mg/5ml oral suspension sugar free", form: "Oral suspension" },
      { desc: "Paracetamol 250mg/5ml oral suspension sugar free", form: "Oral suspension" },
    ],
    diclo: [
      { desc: "Diclofenac sodium 25mg gastro-resistant tablets", form: "Gastro-resistant tablet" },
      { desc: "Diclofenac sodium 50mg gastro-resistant tablets", form: "Gastro-resistant tablet" },
    ],
    aspirin: [
      { desc: "Aspirin 300mg tablets", form: "Tablet" },
      { desc: "Aspirin 300mg dispersible tablets", form: "Dispersible tablet" },
    ],
    micoGel: [{ desc: "Miconazole 20mg/g oromucosal gel sugar free", form: "Oromucosal gel" }],
    micoCream: [{ desc: "Miconazole 2% cream", form: "Cream" }],
    micoHc: [{ desc: "Miconazole 2% / hydrocortisone 1% cream", form: "Cream" }],
    nyst: [{ desc: "Nystatin 100,000units/ml oral suspension", form: "Oral suspension" }],
    fluc: [
      { desc: "Fluconazole 50mg capsules", form: "Capsule" },
      { desc: "Fluconazole 150mg capsules", form: "Capsule" },
      { desc: "Fluconazole 50mg/5ml oral suspension", form: "Oral suspension" },
    ],
    fusid: [{ desc: "Sodium fusidate 2% ointment", form: "Ointment" }],
    acic: [
      { desc: "Aciclovir 200mg tablets", form: "Tablet" },
      { desc: "Aciclovir 200mg dispersible tablets", form: "Dispersible tablet" },
      { desc: "Aciclovir 200mg/5ml oral suspension", form: "Oral suspension" },
    ],
    acicCream: [{ desc: "Aciclovir 5% cream", form: "Cream" }],
    chx: [
      { desc: "Chlorhexidine gluconate 0.2% mouthwash", form: "Mouthwash" },
      { desc: "Chlorhexidine gluconate 0.2% mouthwash alcohol free", form: "Mouthwash" },
    ],
    h2o2: [{ desc: "Hydrogen peroxide 6% mouthwash", form: "Mouthwash" }],
    benzMw: [{ desc: "Benzydamine hydrochloride 0.15% mouthwash", form: "Mouthwash" }],
    benzSpray: [{ desc: "Benzydamine hydrochloride 0.15% oromucosal spray", form: "Oromucosal spray" }],
    lidoOint: [{ desc: "Lidocaine hydrochloride 5% ointment", form: "Ointment" }],
    lidoSpray: [{ desc: "Lidocaine hydrochloride 10% spray", form: "Spray" }],
    hcTab: [{ desc: "Hydrocortisone 2.5mg muco-adhesive buccal tablets", form: "Buccal tablet" }],
    beta: [{ desc: "Betamethasone 500microgram soluble tablets", form: "Soluble tablet" }],
    clenil: [{ desc: "Beclometasone dipropionate 50micrograms/dose inhaler", form: "Pressurised inhalation" }],
    doxy: [
      { desc: "Doxycycline 100mg capsules", form: "Capsule" },
      { desc: "Doxycycline 100mg dispersible tablets", form: "Dispersible tablet" },
    ],
    f2800: [{ desc: "Sodium fluoride 0.619% toothpaste (2,800ppm fluoride)", form: "Toothpaste" }],
    f5000: [{ desc: "Sodium fluoride 1.1% toothpaste (5,000ppm fluoride)", form: "Toothpaste" }],
    fMw: [{ desc: "Sodium fluoride 0.05% mouthwash (225ppm fluoride)", form: "Mouthwash" }],
    diaz: [
      { desc: "Diazepam 2mg tablets", form: "Tablet" },
      { desc: "Diazepam 5mg tablets", form: "Tablet" },
      { desc: "Diazepam 2mg/5ml oral solution sugar free", form: "Oral solution" },
    ],
  },
};
