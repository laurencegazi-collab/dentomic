// Standard dental consent forms. Plain English for patients, built from widely accepted UK risk information
// (GDC principle 3: benefits, risks and alternatives, including no treatment). Risks are grouped as common,
// rare and very rare, with figures only where published data support them.
// Practices should review these with their team and indemnifier before use; any form can be edited
// and saved as the practice's own version in Dentomic.
//
// Tags at the start of a point decide when it appears, so each patient's form only lists what applies:
//   [upper] [lower] [front] [back] [molar] [premolar] [wisdom] [incisor] [canine] [visible] [baby] [adult]
//     the tooth or area in the plan (words in one bracket must all match; a comma means "or")
//   [vital]      only for a tooth that hasn't had root canal treatment
//   [rootfilled] only for a root-treated tooth
//   [key]        always kept: the personalisation can't leave it out
// When the plan doesn't say which tooth, every point is kept and labelled ("Upper back teeth: ...").

// Risk groups (founder rule, 11 Dec 2026), as shown to the patient:
//   common   — more than 1 in 100 people
//   rare     — between 1 in 100 and 1 in 10,000 people
//   veryRare — fewer than 1 in 10,000 people
//   expect   — "Good to know": things that are certain or expected (lifespan, upkeep, eligibility), not risks
// Figures are given only where published data support them; see the consent library review of 11 Dec 2026.
window.CONSENT_LA = {
  common: ["Numbness of the lip, cheek or tongue for a few hours after the local anaesthetic. Take care not to bite them or have hot food or drinks until the feeling returns."],
  rare: [
    "Bruising, a short-lived droop of the face, or feeling faint after the injection.",
  ],
  veryRare: [
    "[lower] Numbness or altered feeling that lasts longer than expected after the injection that numbs the lower jaw (an inferior dental nerve block). Most cases recover; a permanent change is very rare (fewer than 1 in 25,000 injections).",
    "An allergic reaction to the local anaesthetic.",
  ],
};

window.CONSENT_LIBRARY = [
  {
    id: "restoration", title: "Fillings", keywords: "filling restoration composite amalgam GIC glass ionomer RMGI",
    match: /\b(?:composite|amalgam|gic|rmgi|glass ionomer|restorations?|fillings?|resto|replace\w* (?:the )?(?:old|defective|failing))\b/i,
    la: true,
    what: "Removing decay or an old or broken filling, shaping the tooth and placing a new filling. Tooth-coloured (composite) fillings are bonded to the tooth. Other materials include amalgam (silver-coloured) and glass ionomer.",
    benefits: [
      "Stops the decay getting bigger and repairs the shape and strength of the tooth.",
      "Lowers the chance of pain, infection and more extensive treatment later.",
      "A tooth-coloured filling can closely match your tooth.",
    ],
    common: [
      "Sensitivity to hot, cold or biting for a few days to a few weeks. This usually settles on its own.",
      "The filling may feel high when you bite and need a small adjustment.",
      "The gum next to the tooth may be sore for a day or two.",
    ],
    rare: [
      "[vital] The nerve of the tooth may become inflamed or die, especially where the decay is deep. The tooth would then need root canal treatment or extraction.",
      "The decay may be deeper than expected. If so, other treatment (such as a crown or root canal treatment) would be explained to you first.",
      "Part of the tooth or the filling may break.",
      "Food may catch between the teeth if the contact is not tight enough, and may need adjusting.",
    ],
    veryRare: [],
    expect: [
      "Fillings wear and may stain at the edges over time, and will need replacing eventually.",
    ],
    alternatives: [
      "No treatment: the decay is likely to grow, which can cause pain, infection, a bigger filling or loss of the tooth.",
      "For early decay that has not reached the dentine: monitoring with fluoride and better cleaning.",
      "A different filling material, each with its own advantages and drawbacks.",
      "An inlay, onlay or crown for a large cavity.",
      "Extraction of the tooth.",
    ],
  },
  {
    id: "rct", title: "Root canal treatment", keywords: "root canal RCT endodontic retreatment",
    match: /\b(?:rcts?|root canals?|endo(?:dontic)?s?|re-?rct|retreat(?:ment)?|pulpectomy|pulpotomy|extirpation)\b/i,
    la: true,
    what: "Removing the inflamed or infected nerve and blood supply from inside the tooth, then cleaning, shaping and sealing the root canals. A rubber sheet (rubber dam) protects the tooth during treatment. It may take one or more visits. Back teeth usually need a crown or onlay afterwards to protect them from breaking.",
    benefits: [
      "Keeps your own tooth.",
      "Relieves pain and treats infection at the root tip.",
      "Avoids an extraction and the need to replace the tooth.",
    ],
    common: [
      "Tenderness on biting for a few days after each visit, usually eased by simple painkillers.",
      "The temporary filling between visits may wear or come out. Please contact us if it does.",
      "The treatment may not succeed. Most first-time root canal treatments heal (around 85 to 95 in 100, at the lower end when there is infection at the root tip), but infection can persist or return and need retreatment, surgery at the root tip or extraction. Retreatment has a lower success rate.",
    ],
    rare: [
      "A flare-up of pain and swelling after a visit, which may need an extra appointment or, occasionally, antibiotics.",
      "A small instrument may break inside a canal. It may be left sealed in the tooth, bypassed or removed, and it can lower the chance of success.",
      "A small hole (perforation) may be made through the side of the root.",
      "The cleaning solution may pass beyond the root tip and cause sudden pain, swelling and bruising.",
      "The tooth may crack or break, especially before a crown is fitted. Some fractures mean the tooth has to be extracted.",
      "Blocked or curved canals may not be fully treatable, and referral to a specialist may be needed.",
      "[front] The tooth may darken over time.",
    ],
    veryRare: [],
    expect: [],
    alternatives: [
      "Extraction, then replacing the tooth with an implant, bridge or denture, or leaving the gap.",
      "Referral to a specialist endodontist.",
      "No treatment: pain and infection are likely to continue or get worse, and an abscess can spread.",
    ],
  },
  {
    id: "surgexo", title: "Surgical extraction or wisdom tooth removal", keywords: "surgical extraction wisdom tooth third molar impacted coronectomy",
    match: /\b(?:surgical(?:ly)?|third molars?|wisdom|impacted|sectioned|coronectomy)\b/i,
    la: true,
    what: "Removing a tooth that cannot be taken out simply, often a wisdom tooth. A small flap of gum is lifted, some bone may be removed and the tooth may be divided into pieces. Stitches are usually placed.",
    benefits: [
      "Removes the cause of repeated infection, pain, decay or damage to the neighbouring tooth.",
    ],
    common: [
      "Pain, swelling and bruising for up to a week, usually worst on days two and three.",
      "Jaw stiffness and difficulty opening wide for a few days.",
      "Some bleeding or oozing in the first 24 hours.",
      "Dry socket: a painful socket a few days later that needs a dressing. It is more common after lower wisdom teeth (up to about 1 in 4 to 1 in 3 in some studies) and in smokers.",
      "[lower] [key] Temporary numbness or tingling of the lower lip, chin and teeth on that side (inferior dental nerve), in up to about 1 in 20 people. It usually recovers over weeks to months. The risk is higher when the roots are close to the nerve.",
      "[lower] [key] Temporary numbness or tingling of the tongue, or altered taste, on that side (lingual nerve), in around 1 to 6 in 100 people. It usually recovers.",
    ],
    rare: [
      "Infection of the socket.",
      "[lower] [key] Numbness or tingling of the lip, chin or tongue that is permanent (fewer than 1 in 100 people).",
      "Damage to neighbouring teeth or fillings.",
      "[upper back] [key] An opening between the socket and the maxillary sinus (an oroantral communication), or a root moving into the sinus, which may need further treatment.",
      "[upper molar] Part of the bone behind the tooth (the tuberosity) may break away with it. This is usually repaired at the time.",
      "A small piece of root may be left if removing it would risk damage to the inferior dental nerve or the maxillary sinus.",
      "Slow bone healing (osteonecrosis) in people taking certain bone or cancer medicines, such as bisphosphonates or denosumab.",
    ],
    veryRare: [
      "[lower] A fracture of the jaw, during or in the weeks after removal (fewer than 1 in 10,000).",
    ],
    expect: [],
    alternatives: [
      "Leaving the tooth and managing any symptoms with cleaning, mouthwash and, if needed, antibiotics.",
      "[lower] Coronectomy (removing the crown of the tooth and leaving the roots) when the roots are very close to the inferior dental nerve, usually by a specialist.",
      "Referral to an oral surgeon.",
      "No treatment: symptoms and infection may continue or come back.",
    ],
  },
  {
    id: "exo", title: "Extraction", keywords: "extraction XLA tooth removal",
    match: /\b(?:xlas?|extract(?:ion|ions|ed)?|exo|removal of)\b/i,
    la: true,
    what: "Removing the tooth with instruments that loosen it from its socket. Occasionally the tooth needs to be divided or a little bone removed to free it (a surgical extraction).",
    benefits: [
      "Removes the source of pain or infection.",
      "Removes a tooth that cannot be saved, or one that needs to come out for orthodontic treatment.",
    ],
    common: [
      "Pain, swelling and bruising for a few days.",
      "Bleeding or oozing in the first 24 hours.",
      "Jaw stiffness.",
      "Dry socket: a painful socket a few days later, which needs a dressing (around 1 to 5 in 100). It is more common in smokers and after lower back teeth are removed.",
      "The tooth or root may break during removal, needing a surgical approach, or a small root fragment may be left (around 1 to 4 in 100).",
    ],
    rare: [
      "Infection of the socket.",
      "Damage to neighbouring teeth, fillings or crowns.",
      "[upper back] [key] An opening between the socket and the maxillary sinus (an oroantral communication), which may need further treatment. It is more likely when the roots are close to the sinus.",
      "[upper molar] Part of the bone behind the tooth (the tuberosity) may break away with it. This is usually repaired at the time.",
      "[lower wisdom] [key] Inferior dental nerve or lingual nerve damage, causing temporary, or very rarely permanent, numbness or tingling of the lip, chin or tongue.",
      "Slow bone healing (osteonecrosis) in people taking certain bone or cancer medicines, such as bisphosphonates or denosumab.",
    ],
    veryRare: [
      "[lower molar] A fracture of the jaw (fewer than 1 in 10,000).",
    ],
    expect: [
      "Neighbouring teeth may drift into the gap over time if it is not filled.",
    ],
    alternatives: [
      "Keeping the tooth with other treatment where possible (a filling, root canal treatment, a crown or gum treatment).",
      "Referral to a specialist.",
      "No treatment: pain and infection may continue or get worse.",
      "Afterwards, the gap can be replaced with an implant, bridge or denture, or left.",
    ],
  },
  {
    id: "crown", title: "Crown, onlay or inlay", keywords: "crown onlay inlay PFM emax zirconia post core",
    match: /\b(?:crowns?|onlays?|inlays?|pfm|e\.?max|zirconia|post (?:and|&) core)\b/i,
    la: true,
    what: "Preparing the tooth by removing a layer of its surface, taking impressions or a digital scan, and fitting a temporary. The crown, onlay or inlay is made in a dental laboratory and fitted at a later visit.",
    benefits: [
      "Protects and strengthens a heavily filled, cracked or root-treated tooth.",
      "Restores the shape, function and appearance of the tooth.",
      "Usually lasts longer than a large filling.",
    ],
    common: [
      "Sensitivity after the preparation and fitting visits, which usually settles.",
      "The temporary may come loose or feel different. Please contact us if it does.",
      "The bite may need a small adjustment, and the gum may be sore for a few days.",
      "[vital] Over the years, the nerve of a crowned tooth sometimes dies and needs root canal treatment. Studies report this in roughly 2 to 15 in 100 teeth over 10 to 15 years, more often in heavily filled teeth.",
    ],
    rare: [
      "The crown may come loose, or the porcelain may chip or break.",
      "Decay can start at the edge of the crown if it is not kept clean.",
      "The gum may recede over time and show the edge of the crown.",
      "[visible] The colour or shape may not exactly match the neighbouring teeth.",
      "The tooth underneath may break.",
    ],
    veryRare: [],
    expect: [
      "Crowns do not last forever. Many last 10 to 15 years or more with good care.",
    ],
    alternatives: [
      "A large filling, which may be weaker and less long-lasting.",
      "[back] An onlay instead of a full crown, which keeps more of the tooth, where suitable.",
      "Extraction, with or without replacing the tooth.",
      "No treatment: the tooth may crack, break down further or decay.",
    ],
  },
  {
    id: "bridge", title: "Bridge", keywords: "bridge Maryland adhesive conventional pontic",
    match: /\bbridges?\b|\bmaryland\b/i,
    la: true,
    what: "Replacing one or more missing teeth with a false tooth attached to the neighbouring teeth. A conventional bridge needs the neighbouring teeth prepared for crowns. An adhesive (Maryland) bridge is bonded to the back of a neighbouring tooth with little or no preparation.",
    benefits: [
      "A fixed replacement that does not need to be taken out.",
      "Restores appearance, chewing and speech.",
      "Stops neighbouring teeth drifting into the gap.",
    ],
    common: [
      "Sensitivity of the supporting teeth, which usually settles.",
      "The bite may need a small adjustment.",
      "An adhesive (Maryland) bridge may come unstuck and need re-bonding (around 1 in 5 within 5 years).",
      "[vital] Over the years, the nerve of a tooth prepared to support a conventional bridge may die and need root canal treatment. This is more likely than under a single crown.",
    ],
    rare: [
      "Decay or gum disease around the supporting teeth if they are not kept clean.",
      "The porcelain may chip or break.",
      "If a supporting tooth fails, the whole bridge may be lost.",
    ],
    veryRare: [],
    expect: [
      "You will need special floss or small brushes to clean under the false tooth.",
      "Bridges do not last forever and will need replacing in time.",
    ],
    alternatives: [
      "A dental implant.",
      "A denture.",
      "Leaving the gap.",
    ],
  },
  {
    id: "veneers", title: "Veneers", keywords: "veneer porcelain composite",
    match: /\bveneers?\b/i,
    la: true,
    what: "Thin porcelain or composite facings bonded to the front of the teeth. Porcelain veneers usually need a thin layer of enamel removed, impressions or a scan, and temporaries. Composite veneers are built up directly on the teeth.",
    benefits: [
      "Improves the colour, shape and size of the teeth, and how straight they look.",
      "Porcelain resists staining.",
    ],
    common: [
      "Sensitivity, which usually settles.",
      "A few days to get used to the feel of the new veneers.",
      "Temporaries (porcelain veneers) may come loose.",
      "Composite veneers stain more easily and may discolour at the edges.",
    ],
    rare: [
      "Veneers may chip, break or come off. Grinding increases this risk, and a night guard may be advised.",
      "The colour or translucency may not exactly match the other teeth.",
      "The gum may become irritated or recede.",
      "[vital] The nerve of a tooth may be damaged.",
    ],
    veryRare: [],
    expect: [
      "Removing enamel cannot be reversed, so the teeth will always need veneers or crowns in future.",
      "Veneers need replacing over time: porcelain veneers often last 10 to 15 years, and composite veneers 5 to 7 years.",
    ],
    alternatives: [
      "Tooth whitening.",
      "Composite bonding.",
      "Orthodontic treatment.",
      "Crowns.",
      "No treatment.",
    ],
  },
  {
    id: "bonding", title: "Composite bonding", keywords: "composite bonding edge bonding cosmetic",
    match: /\b(?:composite bonding|edge bonding|bonding)\b/i,
    la: false,
    what: "Tooth-coloured composite resin is added to the surface of the teeth to improve their shape or length, close gaps or repair chips. It usually needs little or no drilling.",
    benefits: [
      "Improves the shape and appearance of the teeth.",
      "Keeps natural tooth: little or no drilling.",
      "Can be repaired or added to later.",
    ],
    common: [
      "It can stain with tea, coffee, red wine and smoking, especially at the edges.",
      "It may feel different for a few days.",
      "Chipping, breaking or coming off, especially at the biting edges and in people who grind their teeth. Chips can usually be repaired.",
    ],
    rare: [
      "Gum irritation if it is not kept clean.",
    ],
    veryRare: [],
    expect: [
      "Bonding needs regular polishing and maintenance, and usually lasts around 5 to 7 years before it needs replacing.",
      "Bonding does not change colour with whitening, so whitening is best done first.",
    ],
    alternatives: [
      "Tooth whitening.",
      "Orthodontic treatment.",
      "Veneers.",
      "No treatment.",
    ],
  },
  {
    // Composite to rebuild worn teeth (attrition, erosion, abrasion): no decay is involved, so the fillings form doesn't fit.
    id: "wear", title: "Composite build-up for tooth wear", keywords: "tooth wear worn incisal edges erosion attrition abrasion composite build-up Dahl",
    match: /\b(?:composite|bonding|build-?ups?|add(?:ed|ing)? composite)\b[^.]*\b(?:wear|worn|incisal edges?|erosion|erosive|attrition|abrasion|abfraction|dahl)\b|\b(?:wear|worn|incisal edges?|erosion|attrition|dahl)\b[^.]*\b(?:composite|bonding|build-?ups?)\b/i,
    la: false,
    what: "Tooth-coloured composite is bonded onto the worn surfaces of the teeth to rebuild their shape and length and protect them from further wear. It is added to the tooth, so little or no drilling is needed, and a local anaesthetic is not usually required.",
    benefits: [
      "Restores the shape, length and appearance of the worn teeth.",
      "Covers and protects the worn surfaces from further wear.",
      "Keeps your natural tooth: composite is added rather than the tooth being cut back.",
      "Can be repaired or added to later.",
      "Keeps future options open: porcelain or other restorations remain possible later if needed.",
    ],
    common: [
      "The teeth may feel longer, or your bite and speech may feel different, for a few days while you get used to them. The bite is often raised very slightly so composite can be added without drilling healthy tooth away.",
      "Composite can stain with tea, coffee, red wine and smoking.",
      "Some sensitivity for a few days.",
      "Chipping, breaking or coming off, especially at the biting edges and in people who grind or clench their teeth. A chip can usually be repaired.",
    ],
    rare: [],
    veryRare: [],
    expect: [
      "The composite needs polishing, small repairs and eventually replacing. It is a medium-term treatment, typically lasting around 5 to 10 years with a night guard and good home care.",
      "If the cause of the wear continues (for example grinding, or acidic food and drink), the composite and your other teeth can carry on wearing. A night guard may be advised if you grind your teeth.",
      "Composite does not change colour with whitening, so any whitening is best done first.",
    ],
    alternatives: [
      "No treatment: monitoring the wear, with advice to reduce its cause. Worn teeth may continue to wear, chip or become sensitive.",
      "A night guard to protect the teeth if you grind or clench.",
      "Porcelain veneers or crowns, which are stronger but involve removing more tooth.",
      "Orthodontic treatment, where the position of the teeth contributes to the wear.",
    ],
  },
  {
    id: "implant", title: "Dental implant", keywords: "implant fixture abutment bone graft",
    match: /\bimplants?\b/i,
    la: true,
    what: "A titanium (or ceramic) post is placed into the jawbone under local anaesthetic and left to heal for several months. A crown, bridge or denture is then attached to it. A 3D scan (CBCT) is usually taken beforehand, and bone grafting may be needed.",
    benefits: [
      "A fixed, natural-looking replacement tooth.",
      "Neighbouring teeth do not need to be prepared.",
      "Helps to preserve the jawbone.",
      "High long-term success in suitable patients.",
    ],
    common: [
      "Pain, swelling and bruising for a few days after surgery.",
      "Inflammation of the gum around the implant is common. Inflammation with bone loss (peri-implantitis) affects around 1 in 5 people with implants over the years; it needs treatment and regular maintenance and can lead to the implant being lost.",
      "The implant may fail to fuse with the bone, or be lost later (around 1 to 5 in 100). The risk is higher in smokers, with poorly controlled diabetes or with a history of gum disease.",
      "Screws may loosen or the crown may chip and need repair.",
    ],
    rare: [
      "Infection.",
      "[lower back] [key] Nerve damage, causing numbness or tingling of the lip or chin, temporary or permanent.",
      "[upper back] [key] The implant may affect the maxillary sinus, which may need further treatment.",
      "A bone graft, if needed, may fail.",
      "Damage to the roots of neighbouring teeth.",
      "[visible] Gum recession, or grey showing through the gum, may affect appearance.",
      "Slow bone healing (osteonecrosis) in people taking certain bone or cancer medicines.",
    ],
    veryRare: [],
    expect: [
      "Stitches, and a period with a temporary tooth or denture while the implant heals.",
      "Implants need careful daily cleaning and regular check-ups for life, and the crown will need replacing in time.",
    ],
    alternatives: [
      "A bridge.",
      "A denture.",
      "Leaving the gap.",
    ],
  },
  {
    id: "denture", title: "Dentures", keywords: "denture partial complete acrylic cobalt chrome reline immediate",
    match: /\b(?:dentures?|p\/-|-\/p|f\/f|f\/-|-\/f|co-?cr|cobalt[- ]chrome|relines?)\b/i,
    la: false,
    what: "Removable replacement teeth, either complete or partial, made of acrylic or with a metal (cobalt-chrome) framework. There are usually several visits for impressions, recording the bite, a try-in, fitting and review.",
    benefits: [
      "Replaces missing teeth and improves appearance, chewing and speech.",
      "Supports the lips and cheeks.",
      "Can be taken out for cleaning and needs no surgery.",
    ],
    common: [
      "Dentures feel bulky and take a few weeks to get used to.",
      "Sore spots that need adjusting.",
      "More saliva and some changes to speech at first.",
      "[lower] Lower complete dentures are often less stable than upper ones.",
      "Fungal infection under the denture (denture stomatitis), especially if it is worn at night.",
    ],
    rare: [
      "Gagging.",
      "Breakage.",
    ],
    veryRare: [],
    expect: [
      "Partial dentures can trap plaque and increase decay and gum disease around the remaining teeth unless they are cleaned well.",
      "The jawbone shrinks over time, so dentures loosen and need relining or replacing.",
      "Immediate dentures loosen quickly as the gums heal and usually need relining.",
    ],
    alternatives: [
      "A bridge.",
      "Implants, including implant-retained dentures.",
      "Leaving the gap.",
    ],
  },
  {
    id: "perio", title: "Periodontal (gum) treatment", keywords: "root surface debridement RSD non-surgical periodontal therapy deep scaling PMPR",
    match: /\b(?:rsd|root surface debridement|(?:non-?surgical )?perio(?:dontal)? (?:tx|treatment|therapy)|deep scal\w*|pmpr|quadrant (?:scal\w*|cleaning)|subgingival (?:scal\w*|instrumentation|debridement)|nspt)\b/i,
    la: true,
    what: "Cleaning plaque and hardened calculus off the tooth roots below the gum line with ultrasonic and hand instruments, usually under local anaesthetic, over one or more visits. The gums are re-assessed about 3 months later. Success depends on thorough daily cleaning at home and not smoking.",
    benefits: [
      "Reduces gum inflammation, bleeding and pocket depths.",
      "Slows or stops further bone loss and helps keep your teeth for longer.",
      "Fresher breath.",
    ],
    common: [
      "Sensitivity to hot and cold, which usually settles over a few weeks. Sensitive toothpaste helps.",
      "Tender gums for a few days.",
      "As the gums heal they shrink, so teeth can look longer and gaps between teeth (black triangles) may show.",
      "Some areas may not heal fully and need further treatment, referral to a specialist or, sometimes, extraction.",
    ],
    rare: [
      "Teeth may feel looser for a short time.",
      "The edges of fillings or crowns may become exposed.",
      "Infection.",
    ],
    veryRare: [],
    expect: [
      "Gum disease needs lifelong care: daily cleaning between the teeth and regular maintenance visits.",
    ],
    alternatives: [
      "Cleaning above the gum line and home care only, which is less effective for deep pockets.",
      "Referral to a specialist periodontist.",
      "No treatment: gum disease is likely to progress, with further bone loss, loosening teeth and eventually tooth loss.",
    ],
  },
  {
    id: "whitening", title: "Tooth whitening", keywords: "whitening bleaching Enlighten Boutique",
    match: /\b(?:whiten\w*|bleach\w*|enlighten|boutique)\b/i,
    la: false,
    what: "Custom-made trays are made from impressions or a scan. A whitening gel (hydrogen or carbamide peroxide, at concentrations allowed by UK law) is worn in the trays at home as instructed, sometimes with an in-practice session.",
    benefits: [
      "Lighter, brighter teeth.",
      "No drilling or removal of tooth.",
    ],
    common: [
      "Sensitivity during and shortly after whitening. This is temporary.",
      "Gum irritation if the gel touches the gums.",
    ],
    rare: [
      "Whitening may be uneven.",
      "White marks on the teeth may look more noticeable for a short time.",
    ],
    veryRare: [],
    expect: [
      "Results vary and cannot be guaranteed.",
      "Fillings, crowns and veneers do not change colour and may need replacing to match.",
      "The colour gradually fades, so top-ups are needed.",
      "Not suitable during pregnancy or breastfeeding. By law it is not provided to under-18s, except to treat disease.",
    ],
    alternatives: [
      "A scale and polish to remove surface stains.",
      "Composite bonding, veneers or crowns.",
      "No treatment.",
    ],
  },
  {
    id: "aligners", title: "Clear aligner orthodontics", keywords: "aligners Invisalign orthodontics braces retainers IPR",
    match: /\b(?:aligners?|invisalign|clear aligner|orthodontic\w*|ortho|braces?)\b/i,
    la: false,
    what: "A series of removable clear trays, worn 20 to 22 hours a day, each moving the teeth a small amount. Small tooth-coloured attachments may be bonded to some teeth, and space may be made by polishing between teeth (IPR). Extra aligners (refinements) are often needed, and retainers are worn afterwards.",
    benefits: [
      "Straighter teeth and a better-looking smile.",
      "An improved bite, and teeth that are easier to clean.",
      "Aligners are nearly invisible and removable.",
    ],
    common: [
      "Pressure or aching for a day or two with each new aligner.",
      "A slight lisp for the first few days.",
      "Attachments can feel rough.",
      "A small amount of root shortening (resorption), which usually does not matter.",
      "Small gaps (black triangles) between teeth once crowded teeth are straightened.",
    ],
    rare: [
      "Significant root shortening.",
      "Gum recession.",
      "Decay or white marks if the teeth and aligners are not kept clean.",
      "Jaw joint discomfort.",
      "Sensitivity after IPR.",
    ],
    veryRare: [],
    expect: [
      "Aligners must be removed to eat or drink anything other than water.",
      "Treatment takes longer, or the result is less than planned, if aligners are not worn enough.",
      "Teeth will move back unless retainers are worn long term. Lifelong retainer wear is recommended.",
    ],
    alternatives: [
      "Fixed braces.",
      "Referral to a specialist orthodontist.",
      "Composite bonding or veneers to improve appearance only.",
      "No treatment.",
    ],
  },
  {
    id: "splint", title: "Occlusal splint (night guard)", keywords: "splint night guard bite guard bruxism Michigan",
    match: /\b(?:splints?|night ?guards?|bite ?guards?|occlusal guards?|michigan)\b/i,
    la: false,
    what: "A custom-made hard acrylic appliance, made from impressions or a scan, usually worn at night. It protects the teeth from grinding and clenching and reduces strain on the jaw muscles.",
    benefits: [
      "Protects teeth and restorations from wear and breakage.",
      "May reduce jaw muscle pain and headaches.",
    ],
    common: [
      "It takes time to get used to wearing.",
      "More saliva at first.",
      "Teeth may feel slightly odd for a few minutes in the morning.",
    ],
    rare: [
      "The bite may change if a splint is worn all the time, which is uncommon with full-coverage designs.",
    ],
    veryRare: [],
    expect: [
      "A splint protects the teeth but does not cure grinding, and it may not relieve jaw symptoms.",
      "It may crack or wear, may need adjusting or replacing, and must be kept clean.",
    ],
    alternatives: [
      "A soft guard.",
      "Physiotherapy, jaw exercises and stress management.",
      "Referral to a specialist.",
      "No treatment.",
    ],
  },
];
// Order for matching a treatment plan line: specific treatments before general ones.
window.CONSENT_MATCH_ORDER = ["aligners", "whitening", "implant", "bridge", "veneers", "wear", "bonding", "denture", "crown", "rct", "surgexo", "exo", "perio", "splint", "restoration"];

// Patient factors and clinical findings to look for in the appointment, with wording for the "Points specific to you" section.
// The personalisation adapts the wording to the patient and only uses a factor that was said or recorded.
window.CONSENT_FACTORS = [
  { factor: "Grinding or clenching (bruxism), or tooth wear from grinding", forms: ["wear", "bonding", "veneers", "crown", "bridge", "implant", "restoration"],
    text: "You grind or clench your teeth. This puts extra force on the new work, so chipping, breaking or coming off is more likely and it may not last as long. Wearing a night guard every night is an important part of this treatment." },
  { factor: "A heavy or edge-to-edge bite, or a deep bite", forms: ["wear", "bonding", "veneers", "crown"],
    text: "The way your teeth meet puts extra load on the biting edges, so chipping or breaking is more likely." },
  { factor: "Smoking or vaping", forms: ["exo", "surgexo", "implant", "perio", "wear", "bonding", "whitening"],
    text: "You smoke. This slows healing and raises the risk of dry socket after an extraction, of an implant failing, and of gum treatment working less well. It also stains bonding and whitened teeth. Not smoking for as long as possible before and after treatment helps." },
  { factor: "Diabetes that isn't well controlled", forms: ["implant", "perio", "exo", "surgexo"],
    text: "Diabetes can slow healing and raise the risk of infection, gum disease and implant failure. Keeping your blood sugar well controlled helps." },
  { factor: "Bisphosphonates, denosumab or other bone or cancer medicines (antiresorptives)", forms: ["exo", "surgexo", "implant"],
    text: "Because of the bone medicine you take, there is a higher risk of the bone in the socket healing slowly (osteonecrosis). We will review the socket until it has healed." },
  { factor: "Blood thinners (anticoagulants or antiplatelets)", forms: ["exo", "surgexo", "implant", "perio"],
    text: "Because you take a blood thinner, you may bleed more after treatment. Follow the plan we agreed about your medicine and the aftercare advice." },
  { factor: "Roots close to the inferior dental nerve on the X-ray (lower teeth)", forms: ["surgexo", "exo", "implant"],
    text: "The X-ray shows the roots are close to the inferior dental nerve, so the risk of numbness or tingling of the lip, chin or tongue is higher than usual." },
  { factor: "Roots close to the maxillary sinus on the X-ray (upper teeth)", forms: ["exo", "surgexo", "implant"],
    text: "The X-ray shows the roots are close to the maxillary sinus, so an opening into the sinus (an oroantral communication) is more likely than usual and may need further treatment." },
  { factor: "Curved, narrow, blocked or calcified canals, or retreatment of a previous root filling", forms: ["rct"],
    text: "Your tooth's canals are more difficult to treat, so the chance of success is lower than usual and referral to a specialist may be needed." },
  { factor: "A cracked, heavily filled or badly broken-down tooth, or a guarded outlook", forms: ["rct", "crown", "restoration"],
    text: "Your tooth is weakened, so it may still crack or need extracting in future even after this treatment, and the nerve is more likely to need root canal treatment." },
  { factor: "Deep decay close to the nerve", forms: ["restoration", "crown"],
    text: "The decay is close to the nerve, so the nerve is more likely to become inflamed or die, which would need root canal treatment or extraction." },
  { factor: "Difficult aligner movements: rotating rounded teeth (canines, premolars), pulling teeth down (extrusion), large root movements, closing extraction spaces, or correcting a deep or open bite", forms: ["aligners"],
    text: "Some of the movements planned for your teeth are harder for aligners to achieve, so extra sets of aligners (refinements) are more likely, treatment may take longer, and attachments, elastics or a short spell in fixed braces may be needed to finish." },
  { factor: "Worries about wearing aligners enough", forms: ["aligners"],
    text: "Your result depends on wearing the aligners 20 to 22 hours a day. Wearing them less means more refinements, a longer treatment or a result that falls short of the plan." },
  { factor: "Teeth that moved back after previous braces, or retainers not worn", forms: ["aligners"],
    text: "Your teeth moved back after previous treatment, so wearing your retainers long term is essential to keep this result." },
  { factor: "Wear on many teeth, rebuilt together across both arches", forms: ["wear"],
    text: "Because many of your teeth are worn, they are built up together as one planned treatment so your bite is shared evenly. Building up only some of them, or leaving a chipped build-up unrepaired, can overload the others and lead to early breakage." },
  { factor: "Acid erosion from food, drink or reflux", forms: ["wear"],
    text: "Acid from food, drink or reflux has contributed to the wear. Cutting down on acidic food and drink between meals helps protect your natural teeth and the new composite." },
  { factor: "Gum disease, gum recession or thin gums", forms: ["aligners", "implant", "crown", "veneers", "bonding"],
    text: "Because of your gums, recession, small dark gaps between teeth and, for implants, failure or inflammation around the implant are more likely. Regular gum care and maintenance visits are important." },
  { factor: "High decay risk or difficulty cleaning", forms: ["crown", "bridge", "aligners", "bonding", "implant", "denture"],
    text: "You are at higher risk of decay and gum problems, so careful daily cleaning and regular check-ups are needed to protect this treatment." },
  { factor: "Sensitive teeth, exposed roots or recession", forms: ["whitening", "perio"],
    text: "Your teeth are already sensitive, so sensitivity during and after treatment is more likely and may last longer. A sensitive toothpaste helps." },
  { factor: "Existing fillings, crowns or veneers on the teeth being whitened", forms: ["whitening", "bonding", "wear"],
    text: "Your existing fillings or crowns won't change colour, so they may not match after whitening and may need replacing." },
  { factor: "A strong gag reflex", forms: ["denture", "crown", "bridge", "aligners", "whitening", "splint"],
    text: "You have a strong gag reflex. Scans or impressions may be harder, and a denture may take longer to get used to." },
  // Clinical findings on the tooth or area being treated: each brings accepted risks to the procedure.
  { factor: "A root-filled tooth being extracted", forms: ["exo", "surgexo"],
    text: "Your tooth has had a root filling, which makes it more brittle. It may be more difficult to remove, the roots or root tips are more likely to break, and a surgical approach (a small cut in the gum, removing a little bone or dividing the tooth) may be needed. Very occasionally a small root tip is left if removing it would cause more harm than leaving it." },
  { factor: "A badly broken-down, heavily decayed or heavily filled tooth, or one broken to or below the gum line, being extracted", forms: ["exo", "surgexo"],
    text: "Your tooth is badly broken down, so it may break further during removal. Removal may take longer, the roots are more likely to break, and a surgical approach may be needed to remove them." },
  { factor: "Curved, long, divergent, bulbous (hypercementosis) or fused (ankylosed) roots on the X-ray, for an extraction", forms: ["exo", "surgexo"],
    text: "The X-ray shows the shape of your roots makes this tooth harder to remove, so it may take longer, the roots are more likely to break, and a surgical approach may be needed." },
  { factor: "A lone-standing upper molar, or the last upper molar, being extracted", forms: ["exo", "surgexo"],
    text: "Because this upper back tooth stands on its own, there is a higher risk of a small piece of the surrounding bone (the tuberosity) breaking away and of an opening into the maxillary sinus (an oroantral communication), which may need further treatment." },
  { factor: "Infection, an abscess or swelling at the tooth being treated", forms: ["exo", "surgexo", "rct"],
    text: "Because there is infection around this tooth, the local anaesthetic may work less well, and discomfort and swelling afterwards are more likely." },
  { factor: "A crown, bridge or large post on the tooth having root canal treatment", forms: ["rct"],
    text: "Your tooth has a crown or post. Treating through it may damage the crown, which may then need replacing, and removing a post carries a risk of cracking the root." },
  { factor: "Root canal treatment on a tooth with an existing fracture line or crack", forms: ["rct"],
    text: "Your tooth has a crack, so the chance of success is lower, and if the crack extends down the root the tooth may need extracting. A crown afterwards is important to protect it." },
  { factor: "A crown or onlay on a root-filled tooth", forms: ["crown"],
    text: "Your tooth has had a root filling, which makes it more brittle. The crown protects it, but the root can still crack in future, which may mean losing the tooth." },
  { factor: "Limited bone height or width at the implant site on the X-ray or scan, or a site next to the sinus or nerve", forms: ["implant"],
    text: "The bone at the implant site is limited, so a bone graft or sinus lift may be needed, healing may take longer and the risk of the implant not integrating is higher." },
  { factor: "Mobile teeth or advanced bone loss around the teeth being treated", forms: ["perio", "bridge", "denture"],
    text: "Some of your teeth have lost a lot of supporting bone. Treatment aims to stabilise them, but some may still become looser or need extracting in future." },
  { factor: "Dental anxiety, and how it will be managed", forms: [],
    text: "You told us you feel anxious about treatment. We agreed how we will help (for example breaks, a signal to stop, or sedation if discussed)." },
];
