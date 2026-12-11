// ================= Test profile: permanent demo sessions =================
// For demonstrating Dentomic to prospective users. The demo sessions, letters and consultation ratings are
// built into the app (not stored in the auto-deleting notes), so they never expire and are there on any
// deployment. They appear only for a test profile: ticked in Your profile, or Dr Laurence Gazi's profile.
// All patients are fictional. Dates are relative to today so the demo always looks current.
(function () {
  const DAYMS = 864e5;
  // the nth previous working day (Monday to Saturday) at hh:mm: 1 = the last clinic day before today
  function when(n, hm) {
    const d = new Date(), [h, m] = hm.split(":").map(Number);
    let left = n;
    while (left > 0) { d.setDate(d.getDate() - 1); if (d.getDay() !== 0) left--; }
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  }
  const N = (...secs) => secs.filter(Boolean).map(([h, lines]) => {
    const ls = (Array.isArray(lines) ? lines : [lines]).filter(Boolean);
    return ls.length && /^- /.test(ls[0]) ? `${h}:\n${ls.join("\n")}` : `${h}: ${ls.join("\n")}`;
  }).join("\n\n");
  const L = (title, sections, fees, feesAfter) => ({ title, greeting: "", sections: sections.map(([heading, ...paragraphs]) => ({ heading, paragraphs })), fees: fees || [], feesAfter: feesAfter == null ? -1 : feesAfter, photosAfter: 0 });
  const thanks = (what) => ["", `Thank you for coming in for your ${what}. I've put everything we discussed in writing so you have it to refer back to.`];
  const close = ["", "I hope you find the above information helpful, and do let me know if you have any further concerns or queries."];

  // ---------- 15 check-ups ----------
  // score falls through the clinic day: crisp mornings, tired late afternoons
  const EXAMS = [
    { id: "d01", t: "exam_recall", days: 1, at: "08:50", score: 89, head: "Recall: all sound, S&P, 12-month recall",
      text: N(["C/O", ["Routine recall.", "No concerns."]], ["MH", ["Checked: no changes.", "Medications: none.", "NKDA."]], ["SH", ["Non-smoker.", "Alcohol: 4 units/week.", "Low-sugar diet."]],
        ["E/O", ["NAD.", "TMJ: no clicking or tenderness.", "Lymph nodes not palpable."]], ["I/O", ["Soft tissues healthy.", "Oral cancer screen: clear.", "Hard tissues: UR6 MO composite: sound.", "LL6 O amalgam: sound.", "No new caries."]],
        ["BPE", ["111/111.", "Minimal plaque."]], ["Risk", ["Caries: low. Perio: low. TSL: low. Oral cancer: low."]], ["Diagnosis", ["Dentally fit.", "Mild generalised gingivitis."]],
        ["Treatment", ["S&P."]], ["POI", ["OHI: continue twice-daily brushing with 1,450 ppm fluoride toothpaste, spit don't rinse.", "Interdental brushes daily."]],
        ["Treatment plan", ["- No restorative treatment needed"]], ["Recall", ["12 months (NICE CG19, low risk).", "Patient agreed."]]),
      letter: L("", [thanks("check-up"), ["What I found", "Your teeth and gums are in very good health. Your existing fillings are sound and there's no new decay. Your gums showed just a little inflammation (gingivitis), which is easily reversed with daily cleaning between the teeth.", "Your mouth cancer check, which we do at every check-up, was clear."], ["What we did today", "We cleaned and polished your teeth to remove the small amount of build-up."], ["Looking after your teeth", "Keep brushing twice a day with a fluoride toothpaste, and spit out afterwards rather than rinsing, so the fluoride keeps working. Clean between your teeth once a day with the interdental brushes."], ["Next time", "As everything is so healthy, I'd like to see you again in 12 months."], close]) },
    { id: "d02", t: "exam_new", days: 2, at: "09:30", score: 86, head: "New patient: UL6 cracked cusp, onlay planned",
      text: N(["C/O", ["New patient, moved to the area.", "Occasional sharp pain biting on the upper left for 2 months."]], ["MH", ["Hay fever: cetirizine as needed.", "NKDA."]], ["DH", ["Regular attender.", "Last check-up 9 months ago.", "No anxiety."]], ["SH", ["Non-smoker.", "Alcohol: 8 units/week.", "Coffee with one sugar, twice daily."]],
        ["E/O", ["NAD.", "TMJ: no abnormality.", "Lymph nodes not palpable."]], ["I/O", ["Soft tissues healthy.", "Oral cancer screen: clear.", "Hard tissues: UL6 MOD amalgam: crack line mesiopalatal cusp, pain on releasing bite on the palatal cusp (tooth slooth).", "UL6 responds normally to cold, TTP negative.", "UR6, LL6, LR6 O composites: sound.", "Wear facets canines: mild."]],
        ["BPE", ["121/111.", "Bleeding UL sextant."]], ["Radiographs", ["2 × BW.", "Justified: new patient, caries and periodontal assessment.", "Report: UL6 large MOD amalgam close to pulp, no periapical change visible. No caries. Bone levels normal.", "Grade: A."]],
        ["Risk", ["Caries: low. Perio: low. TSL: medium (bruxism). Oral cancer: low."]], ["Diagnosis", ["UL6: cracked tooth (palatal cusp), reversible pulpitis.", "Mild nocturnal bruxism."]],
        ["Treatment options", ["UL6: indirect onlay covering the cusps, crown, or no treatment with risk of cusp fracture.", "Night guard for bruxism."]], ["Consent", ["Options, risks, benefits and costs discussed.", "Patient chose the onlay and a night guard."]],
        ["POI", ["Avoid hard foods on the upper left until the onlay is fitted.", "Return sooner if pain becomes constant."]],
        ["Treatment plan", ["- UL6: e.max onlay £695", "- Upper hard occlusal splint £395", "- Hygienist £95"]], ["Recall", ["9 months (NICE CG19).", "Patient agreed."]]),
      letter: L("", [thanks("first visit"), ["What I found", "Most of your teeth are in good condition. The upper left back tooth (UL6), which has a large old silver filling, has a crack running under one of its cusps (the raised points of the tooth). That's what causes the sharp pain when you bite. The nerve is still healthy, so this is the right time to protect the tooth.", "I also saw some wear on your canine teeth, which suggests you may grind your teeth at night."], ["Your options", "Option 1, an onlay. A porcelain cap is made in a laboratory and bonded over the top of the tooth. It holds the cracked cusp together and keeps more of your natural tooth than a crown does.", "Option 2, a crown. This covers the whole tooth, but more tooth has to be removed to fit it.", "Option 3, no treatment. The crack is likely to spread, and the cusp may break off or the nerve may become inflamed, which could then need root canal treatment.", "You chose the onlay, which I agree is the best balance here, along with a night guard to protect your teeth from grinding."], ["Until your next visit", "Please avoid biting hard foods on the upper left, and let us know straight away if the pain becomes constant or keeps you awake."], ["Next steps", "We'll book you in to prepare the onlay and take a mould for the night guard at the same visit."], close],
        [{ option: "Your treatment plan", items: [{ item: "UL6 porcelain (e.max) onlay", fee: 695 }, { item: "Upper night guard (hard occlusal splint)", fee: 395 }, { item: "Hygienist appointment", fee: 95 }] }], 3) },
    { id: "d03", t: "exam_recall", days: 1, at: "10:10", score: 85, head: "Recall: LR7 caries, composite planned",
      text: N(["C/O", ["Routine recall.", "Food trapping lower right."]], ["MH", ["Checked: no changes.", "Ramipril 5 mg for hypertension.", "NKDA."]], ["SH", ["Ex-smoker (stopped 5 years ago).", "Alcohol: 10 units/week."]],
        ["E/O", ["NAD.", "Lymph nodes not palpable."]], ["I/O", ["Soft tissues healthy.", "Oral cancer screen: clear.", "Hard tissues: LR7 D caries (radiographic), food trap LR6/7.", "UR7 MO composite: sound."]],
        ["BPE", ["222/222.", "Supragingival calculus lower anteriors."]], ["Radiographs", ["2 × BW.", "Justified: 18 months since last BWs, food trapping.", "Report: LR7 distal caries into outer third of dentine. No other caries. Bone levels normal.", "Grade: A."]],
        ["Risk", ["Caries: medium. Perio: medium. TSL: low. Oral cancer: low."]], ["Diagnosis", ["LR7 D: caries into dentine (BW).", "Plaque-induced gingivitis."]],
        ["Treatment options", ["LR7: composite restoration, or no treatment with likely progression."]], ["Consent", ["Patient agreed to composite restoration."]],
        ["Treatment", ["S&P."]], ["POI", ["OHI: interdental brushes LR6/7 (red 0.5 mm).", "5,000 ppm fluoride toothpaste prescribed."]],
        ["Treatment plan", ["- LR7 DO: composite restoration £195", "- Hygienist in 6 months £95"]], ["Recall", ["6 months (NICE CG19, medium caries risk).", "Patient agreed."]]),
      letter: L("", [thanks("check-up"), ["What I found", "The X-rays showed a small area of decay between your lower right back teeth (LR7), which is why food has been catching there. It has gone through the outer enamel into the softer layer underneath (the dentine), so it needs a filling to stop it growing.", "Your gums have some mild inflammation, mainly behind the lower front teeth where tartar had built up."], ["What we did today", "We cleaned and polished your teeth."], ["Your treatment", "A tooth-coloured (composite) filling will remove the decay and restore the tooth. If we leave it, the decay is likely to grow towards the nerve, which could mean root canal treatment later."], ["Looking after your teeth", "Use the red interdental brush between the lower right back teeth every day, and the high-fluoride toothpaste I've prescribed at bedtime, spitting out without rinsing."], close],
        [{ option: "Your treatment plan", items: [{ item: "LR7 tooth-coloured filling", fee: 195 }, { item: "Hygienist appointment", fee: 95 }] }], 3) },
    { id: "d04", t: "exam_recall", days: 2, at: "10:50", score: 83, head: "Recall: stable, whitening discussed",
      text: N(["C/O", ["Routine recall.", "Would like whiter teeth before a wedding."]], ["MH", ["Checked: no changes.", "NKDA."]], ["SH", ["Non-smoker.", "Tea: 4 cups daily."]],
        ["E/O", ["NAD."]], ["I/O", ["Soft tissues healthy.", "Oral cancer screen: clear.", "Hard tissues: extrinsic tea staining.", "UR1, UL1 composites: sound, shade A2.", "No caries."]],
        ["BPE", ["111/111."]], ["Risk", ["Caries: low. Perio: low. TSL: low. Oral cancer: low."]], ["Diagnosis", ["Extrinsic staining.", "Dentally fit."]],
        ["Treatment options", ["Home whitening with custom trays, or scale and polish only.", "UR1, UL1 composites may need replacing to match after whitening."]], ["Consent", ["Patient would like home whitening; consent form to be signed at the impressions visit."]],
        ["Treatment", ["S&P, stain removal."]], ["Treatment plan", ["- Home whitening (upper and lower trays) £350", "- UR1, UL1: replace composites to match after whitening, if needed £150 each"]], ["Recall", ["12 months (NICE CG19, low risk).", "Patient agreed."]]),
      letter: L("", [thanks("check-up"), ["What I found", "Your teeth and gums are healthy, with no decay. The darker colour is mainly surface staining from tea, which we polished away today."], ["Whitening", "Home whitening uses thin, custom-made trays and a gentle whitening gel that you wear for a set time each day for two to three weeks. It's safe and doesn't remove any tooth.", "Some sensitivity during treatment is common and settles when you stop. The two white fillings on your front teeth won't change colour, so they may need replacing afterwards to match your new shade."], ["Next steps", "We'll book a short visit to take moulds for your trays, and go through the consent form together then."], close],
        [{ option: "Home whitening", items: [{ item: "Upper and lower whitening trays with gel", fee: 350 }, { item: "Replace front filling to match (UR1), if needed", fee: 150 }, { item: "Replace front filling to match (UL1), if needed", fee: 150 }] }], 2) },
    { id: "d05", t: "exam_recall", days: 2, at: "11:30", score: 80, head: "Recall: BPE 3 UR, 6PPC and hygienist",
      text: N(["C/O", ["Routine recall.", "Bleeding gums when brushing."]], ["MH", ["Type 2 diabetes: metformin 500 mg twice daily, HbA1c 52 last month.", "NKDA."]], ["SH", ["Smoker: 10/day for 20 years.", "Very brief advice given; interested in stopping."]],
        ["E/O", ["NAD."]], ["I/O", ["Soft tissues healthy apart from gingival inflammation.", "Oral cancer screen: clear.", "Hard tissues: no caries.", "LL6 O amalgam: sound."]],
        ["BPE", ["322/232.", "6PPC indicated for UR and LL sextants."]], ["Radiographs", ["2 × BW.", "Justified: periodontal assessment, BPE 3.", "Report: horizontal bone loss up to 25% UR and LL molars. No caries.", "Grade: A."]],
        ["Risk", ["Caries: low. Perio: high (smoking, diabetes). TSL: low. Oral cancer: medium (smoking)."]], ["Diagnosis", ["Periodontitis, stage II grade B, currently unstable (pending 6PPC)."]],
        ["Consent", ["Diagnosis and the effect of smoking and diabetes on gum disease explained.", "Patient agreed to the plan."]], ["POI", ["OHI: interdental brushes, electric toothbrush.", "Smoking cessation: referred to local stop-smoking service."]],
        ["Treatment plan", ["- 6-point pocket chart", "- Non-surgical periodontal therapy UR and LL with hygienist (2 visits) £300", "- Re-evaluation at 3 months"]], ["Recall", ["3 months (NICE CG19, high perio risk).", "Patient agreed."]]),
      letter: L("", [thanks("check-up"), ["What I found", "The bleeding you've noticed is a sign of gum disease (periodontitis). In two areas, the upper right and lower left, the gums have come away from the teeth slightly, and the X-rays show a small amount of the bone supporting those teeth has been lost.", "Smoking and diabetes both make gum disease more likely and harder to treat, so stopping smoking and keeping your sugar levels steady will make a real difference."], ["Your treatment", "The next step is a detailed gum measurement, then deep cleaning under the gums in those areas with our hygienist over two visits. We'll check how the gums have healed about three months later.", "Without treatment, gum disease usually gets slowly worse and can eventually loosen teeth."], ["Looking after your gums", "Use an electric toothbrush twice a day and clean between your teeth every day with interdental brushes. The local stop-smoking service will be in touch, and they offer free support."], close],
        [{ option: "Your treatment plan", items: [{ item: "Deep cleaning under the gums, upper right and lower left (2 visits)", fee: 300 }] }], 2) },
    { id: "d06", t: "exam_recall", days: 1, at: "12:10", score: 78, head: "Recall: UL5 sensitivity, desensitise",
      text: N(["C/O", ["Routine recall.", "Sensitivity to cold upper left for 3 weeks."]], ["MH", ["Checked: no changes.", "NKDA."]], ["SH", ["Non-smoker.", "Sparkling water and fruit daily."]],
        ["E/O", ["NAD."]], ["I/O", ["Soft tissues healthy.", "Oral cancer screen: clear.", "Hard tissues: UL4, UL5 buccal recession 2 mm with exposed dentine, sensitive to air.", "Erosive wear upper incisors palatally (BEWE 1)."]],
        ["BPE", ["111/111."]], ["Risk", ["Caries: low. Perio: low. TSL: medium (erosion). Oral cancer: low."]], ["Diagnosis", ["UL4, UL5: dentine hypersensitivity.", "Early erosive tooth wear."]],
        ["Treatment", ["Duraphat varnish UL4, UL5."]], ["POI", ["Diet advice: acidic drinks with meals, through a straw, no brushing for an hour after.", "Sensitive toothpaste, apply to teeth at night."]],
        ["Treatment plan", ["- Review sensitivity in 6 weeks", "- UL4, UL5: composite bonding if still sensitive £120 each"]], ["Recall", ["6 months (NICE CG19, TSL medium).", "Patient agreed."]]),
      letter: L("", [thanks("check-up"), ["What I found", "The sensitivity is coming from two upper left teeth where the gum has shrunk back slightly and exposed the root surface. There's no decay.", "I also saw early signs of acid wear on the back of your front teeth, which is likely to be from the sparkling water and fruit."], ["What we did today", "We painted a fluoride varnish onto the sensitive areas to help block the sensation."], ["What you can do", "Use a sensitive toothpaste twice a day, and rub a little on the area at bedtime without rinsing. Have acidic drinks with meals rather than between them, and wait an hour after them before brushing."], ["Next steps", "I'll check the sensitivity in six weeks. If it hasn't settled, a thin layer of tooth-coloured filling can seal the exposed root surfaces."], close]) },
    { id: "d07", t: "exam_new", days: 3, at: "13:40", score: 76, head: "New patient: anxious, LL6 deep caries, RCT discussed",
      text: N(["C/O", ["New patient.", "Not seen a dentist for 4 years due to anxiety.", "Intermittent ache lower left."]], ["MH", ["Asthma: salbutamol inhaler as needed.", "Allergy: penicillin (rash)."]], ["DH", ["Irregular attender, dental anxiety after a difficult extraction as a child."]], ["SH", ["Non-smoker.", "Energy drinks daily."]],
        ["E/O", ["NAD."]], ["I/O", ["Soft tissues healthy.", "Oral cancer screen: clear.", "Hard tissues: LL6 deep occlusal caries.", "UR7, LR7 occlusal caries.", "LL6: lingering pain to cold, TTP negative."]],
        ["BPE", ["222/222."]], ["Radiographs", ["2 × BW and PA LL6.", "Justified: new patient caries assessment; PA for symptomatic LL6.", "Report: LL6 caries close to the pulp, widened PDL mesial root. UR7, LR7 caries into dentine. Bone levels normal.", "Grade: A."]],
        ["Risk", ["Caries: high. Perio: low. TSL: low. Oral cancer: low."]], ["Diagnosis", ["LL6: irreversible pulpitis.", "UR7, LR7: caries into dentine."]],
        ["Treatment options", ["LL6: root canal treatment and crown, or extraction.", "UR7, LR7: composite restorations."]], ["Consent", ["Options discussed, patient prefers to keep LL6.", "Agreed to RCT."]],
        ["POI", ["Diet: reduce energy drinks.", "Duraphat 5,000 ppm toothpaste."]],
        ["Treatment plan", ["- LL6: root canal treatment £795", "- LL6: crown £895", "- UR7, LR7: composite restorations £195 each"]], ["Recall", ["3 months (NICE CG19, high caries risk).", "Patient agreed."]]),
      letter: L("", [thanks("first visit, and well done for coming in after such a long time"), ["What I found", "The ache in your lower left is coming from a back tooth (LL6) with deep decay that has reached the nerve, which is now inflamed. Two other back teeth (UR7 and LR7) have smaller areas of decay that need fillings."], ["Your options for the painful tooth", "Option 1, root canal treatment, which removes the inflamed nerve and seals the inside of the tooth, followed by a crown to protect it. This keeps your own tooth.", "Option 2, taking the tooth out. This is quicker, but leaves a gap that can affect your bite.", "You'd like to keep the tooth, so we'll start with the root canal treatment. We'll go at your pace, and you can raise your hand to stop at any time."], ["Looking after your teeth", "Cutting down on energy drinks will make the biggest difference, as they're high in sugar and acid. Use the high-fluoride toothpaste twice a day and spit, don't rinse."], close],
        [{ option: "Your treatment plan", items: [{ item: "LL6 root canal treatment", fee: 795 }, { item: "LL6 crown", fee: 895 }, { item: "UR7 tooth-coloured filling", fee: 195 }, { item: "LR7 tooth-coloured filling", fee: 195 }] }], 3) },
    { id: "d08", t: "exam_recall", days: 3, at: "14:20", score: 73, head: "Recall: UR4 crown margin, monitor",
      text: N(["C/O", ["Routine recall.", "No concerns."]], ["MH", ["Checked: no changes.", "Atorvastatin 20 mg.", "NKDA."]], ["SH", ["Non-smoker."]],
        ["E/O", ["NAD."]], ["I/O", ["Soft tissues healthy.", "Oral cancer screen: clear.", "Hard tissues: UR4 PFM crown: margin exposed buccally, no caries detected.", "LR6 MOD amalgam: sound."]],
        ["BPE", ["121/121."]], ["Risk", ["Caries: low. Perio: low. TSL: low. Oral cancer: low."]], ["Diagnosis", ["UR4: gingival recession at crown margin, aesthetic only."]],
        ["Treatment", ["S&P."]], ["Treatment plan", ["- UR4: monitor crown margin", "- Hygienist £95"]], ["Recall", ["12 months (NICE CG19)."]]),
      letter: L("", [thanks("check-up"), ["What I found", "Your teeth and gums are healthy. On the upper right crown (UR4), the gum has shrunk back a little, so the edge of the crown is now visible. There's no decay, and it's a cosmetic change only."], ["What we did today", "We cleaned and polished your teeth."], ["Next steps", "We'll keep an eye on the crown at each check-up. If the edge ever starts to bother you, the crown can be replaced, but there's no need to do anything now."], close]) },
    { id: "d09", t: "exam_recall", days: 1, at: "15:00", score: 71, head: "Recall: UL1 chipped, bonding planned",
      text: N(["C/O", ["Chipped front tooth on a fork 2 weeks ago."]], ["MH", ["Checked: no changes.", "NKDA."]], ["E/O", ["NAD."]],
        ["I/O", ["Soft tissues healthy.", "Oral cancer screen: clear.", "Hard tissues: UL1 enamel fracture mesio-incisal corner, no dentine exposed.", "UL1 responds to cold, TTP negative."]],
        ["BPE", ["111/111."]], ["Risk", ["Caries: low. Perio: low. TSL: low. Oral cancer: low."]], ["Diagnosis", ["UL1: uncomplicated enamel fracture."]],
        ["Treatment options", ["UL1: composite bonding, or smoothing only."]], ["Consent", ["Patient chose composite bonding."]],
        ["Treatment", ["S&P."]], ["Treatment plan", ["- UL1: composite bonding £180"]], ["Recall", ["12 months."]]),
      letter: L("", [thanks("check-up"), ["What I found", "The chip on your upper left front tooth (UL1) only involves the outer enamel. The nerve is healthy and the tooth isn't at risk."], ["Your options", "Option 1, composite bonding. Tooth-coloured filling material is shaped onto the corner to rebuild it, usually with no drilling. It may need polishing or repairing over the years.", "Option 2, smoothing the sharp edge only. This is quick, but the chip would still show.", "You chose bonding, which gives the best appearance."], close],
        [{ option: "Your treatment plan", items: [{ item: "UL1 composite bonding", fee: 180 }] }], 2) },
    { id: "d10", t: "exam_recall", days: 2, at: "15:40", score: 68, head: "Recall: LR8 pericoronitis, OS referral",
      text: N(["C/O", ["Recurrent pain lower right back, three episodes this year."]], ["MH", ["Checked: no changes.", "NKDA."]], ["E/O", ["Right submandibular lymph node slightly tender."]],
        ["I/O", ["Soft tissues: LR8 operculum inflamed.", "Oral cancer screen: clear.", "Hard tissues: LR8 partially erupted, mesioangular."]],
        ["BPE", ["111/112."]], ["Radiographs", ["DPT.", "Justified: recurrent pericoronitis, assess LR8 and the inferior dental canal.", "Report: LR8 mesioangular impaction, roots close to the IDC.", "Grade: A."]],
        ["Diagnosis", ["LR8: recurrent pericoronitis."]], ["Treatment", ["LR8 operculum irrigated with chlorhexidine."]],
        ["POI", ["Warm salt water rinses, chlorhexidine mouthwash 5 days."]], ["Treatment plan", ["- LR8: referral to oral surgery for assessment (CBCT likely)"]], ["Recall", ["12 months."]]),
      letter: L("", [thanks("visit"), ["What I found", "Your lower right wisdom tooth (LR8) has only partly come through, and the gum over it keeps getting infected (pericoronitis). That's the cause of the repeated pain. The X-ray shows the roots sit close to the nerve that gives feeling to your lip and chin."], ["What we did today", "We cleaned under the gum flap with an antiseptic rinse."], ["Next steps", "Because of how close the roots are to the nerve, I've referred you to an oral surgeon, who may take a 3D scan before discussing whether to remove the tooth. Until then, use warm salt-water rinses and the mouthwash for five days."], close]) },
    { id: "d11", t: "exam_recall", days: 3, at: "16:20", score: 66, head: "Recall: UL6 recurrent caries, crown",
      text: N(["C/O", ["Routine recall."]], ["MH", ["Checked: no changes."]], ["E/O", ["NAD."]],
        ["I/O", ["Soft tissues healthy.", "Oral cancer screen: clear.", "Hard tissues: UL6 MODP amalgam: recurrent caries distal margin."]],
        ["BPE", ["221/222."]], ["Radiographs", ["2 × BW.", "Report: UL6 recurrent caries distally under amalgam.", "Grade: A."]],
        ["Diagnosis", ["UL6: recurrent caries."]], ["Treatment options", ["UL6: crown, or replace amalgam."]], ["Consent", ["Patient chose crown."]],
        ["Treatment plan", ["- UL6: e.max crown £950"]], ["Recall", ["6 months."]]),
      letter: L("", [thanks("check-up"), ["What I found", "There's new decay under the edge of the large old filling in your upper left back tooth (UL6). With so little natural tooth left around the filling, it's at risk of cracking."], ["Your options", "Option 1, a crown. This covers and protects the whole tooth and should last many years.", "Option 2, a new filling. This is simpler, but the tooth stays weak and could break.", "You chose the crown."], close],
        [{ option: "Your treatment plan", items: [{ item: "UL6 porcelain (e.max) crown", fee: 950 }] }], 2) },
    { id: "d12", t: "exam_recall", days: 1, at: "17:00", score: 62, head: "Recall: stable, S&P",
      text: N(["C/O", ["Routine recall."]], ["MH", ["No changes."]], ["E/O", ["NAD."]], ["I/O", ["Soft tissues NAD.", "No caries."]],
        ["BPE", ["222/222."]], ["Treatment", ["S&P."]], ["Recall", ["12 months."]]),
      letter: L("", [thanks("check-up"), ["What I found", "Your teeth are healthy, with no decay, and your gums are in good condition."], ["What we did today", "We cleaned and polished your teeth."], ["Next time", "I'll see you again in 12 months."], close]) },
    { id: "d13", t: "exam_recall", days: 3, at: "09:10", score: 87, head: "Recall: child-friendly, FS LL6/LR6",
      text: N(["C/O", ["Routine recall, attended with mother.", "No concerns."]], ["MH", ["Checked with parent: no changes.", "NKDA."]], ["SH", ["Diet: juice at school daily."]],
        ["E/O", ["NAD."]], ["I/O", ["Soft tissues healthy.", "Oral cancer screen: clear.", "Hard tissues: LL6, LR6 deep fissures, newly erupted, caries-free.", "Mixed dentition, no caries."]],
        ["BPE", ["Not indicated (age 9)."]], ["Risk", ["Caries: medium (diet). Perio: low. TSL: low. Oral cancer: low."]], ["Diagnosis", ["Caries-free.", "LL6, LR6: deep fissures."]],
        ["Consent", ["Fissure sealants explained to patient and mother.", "Mother gave consent."]], ["Treatment", ["LL6, LR6: resin fissure sealants.", "Duraphat varnish 22,600 ppm."]],
        ["POI", ["Diet: water or milk at school instead of juice.", "Brush twice daily with 1,450 ppm toothpaste, supervised at night."]], ["Treatment plan", ["- Fluoride varnish every 6 months"]], ["Recall", ["6 months (NICE CG19, medium caries risk).", "Mother agreed."]]),
      letter: L("", [thanks("check-up (and thank you to Mum for coming too)"), ["What I found", "Your teeth are healthy with no decay. The new big teeth at the back of the lower jaw (the first adult molars) have very deep grooves, which can trap food and be hard to clean."], ["What we did today", "We painted a thin protective coating (fissure sealant) into the grooves of those two teeth, and put fluoride varnish on all the teeth to make them stronger."], ["Keeping teeth strong", "Swapping juice at school for water or milk will really help. Brush twice a day with a family fluoride toothpaste, with a grown-up helping at night."], ["Next time", "We'll see you again in six months for another check and fluoride varnish."], close]) },
    { id: "d14", t: "exam_new", days: 4, at: "14:50", score: 72, head: "New patient: missing LL6, implant discussed",
      text: N(["C/O", ["New patient.", "Wants to replace missing lower left tooth."]], ["MH", ["No conditions.", "NKDA."]], ["DH", ["LL6 extracted 2 years ago."]], ["SH", ["Non-smoker."]],
        ["E/O", ["NAD."]], ["I/O", ["Soft tissues healthy.", "Oral cancer screen: clear.", "Hard tissues: LL6 missing, LL7 slight mesial tilt, adequate space.", "UL6 slight over-eruption."]],
        ["BPE", ["111/111."]], ["Radiographs", ["2 × BW.", "Report: no caries. Adequate bone height at LL6 site on BW.", "Grade: A."]],
        ["Risk", ["Caries: low. Perio: low. TSL: low. Oral cancer: low."]], ["Diagnosis", ["LL6: missing tooth, space maintained."]],
        ["Treatment options", ["LL6: implant, bridge, partial denture, or leave the gap."]], ["Consent", ["Patient would like an implant assessment."]],
        ["Treatment plan", ["- LL6: implant assessment with CBCT £250", "- Hygienist £95"]], ["Recall", ["12 months."]]),
      letter: L("", [thanks("first visit"), ["What I found", "Your teeth and gums are healthy. The gap in your lower left has stayed open well, so there's room to replace the missing tooth. The tooth above the gap has started to drop down slightly into the space, which is common."], ["Your options", "Option 1, a dental implant. A titanium post is placed in the jawbone and a crown is fitted on top. It's fixed, looks natural and doesn't involve the neighbouring teeth.", "Option 2, a bridge. A false tooth is fixed to the neighbouring teeth, which usually have to be prepared for crowns.", "Option 3, a partial denture, which is removable.", "Option 4, leaving the gap. The teeth around it may continue to move.", "You'd like to look into an implant, so the next step is a 3D scan to check the bone."], close],
        [{ option: "Next steps", items: [{ item: "Implant assessment with 3D (CBCT) scan", fee: 250 }, { item: "Hygienist appointment", fee: 95 }] }], 3) },
    { id: "d15", t: "exam_recall", days: 4, at: "16:40", score: 64, head: "Recall: LL5 caries, composite",
      text: N(["C/O", ["Routine recall."]], ["MH", ["No changes.", "NKDA."]], ["E/O", ["NAD."]], ["I/O", ["Soft tissues healthy.", "Hard tissues: LL5 D caries."]],
        ["BPE", ["112/221."]], ["Radiographs", ["2 × BW.", "Report: LL5 D caries into dentine.", "Grade: A."]], ["Diagnosis", ["LL5 D: caries."]],
        ["Treatment plan", ["- LL5 DO: composite £180"]], ["Recall", ["6 months."]]),
      letter: L("", [thanks("check-up"), ["What I found", "The X-rays showed a small area of decay on the side of a lower left tooth (LL5) that needs a filling."], ["Your treatment", "A tooth-coloured filling will remove the decay and seal the tooth. If it's left, the decay will grow."], close],
        [{ option: "Your treatment plan", items: [{ item: "LL5 tooth-coloured filling", fee: 180 }] }], 2) },
  ];

  // ---------- 6 treatment sessions: full notes with their SOP versions ----------
  const TREAT = [
    { id: "t01", t: "filling", days: 1, at: "11:15", score: 81, head: "LR7 DO composite (SOP demo)",
      text: N(["C/O", ["LR7 DO composite as planned."]], ["MH", ["Checked: no changes.", "Ramipril 5 mg.", "NKDA."]], ["Consent", ["Procedure, risks (sensitivity, deeper caries, pulpal involvement) and alternatives re-explained.", "Verbal consent given."]],
        ["Treatment", ["LA: articaine 4% 1:100,000, 2.2 ml IANB right, 0.5 ml buccal infiltration LR7, aspirating technique, topical applied first, anaesthesia confirmed.", "Batch per practice log.", "Rubber dam placed, clamp on LR7, latex-free, seal checked.", "LR7 DO: caries removed, caries into outer third of dentine, no pulpal exposure.", "Sectional matrix and wedge placed.", "Selective enamel etch 15 seconds, rinsed, dried.", "Universal bond applied, air-thinned, cured 10 seconds.", "Composite placed incrementally (Filtek Supreme, A3), each layer cured 20 seconds.", "Matrix removed, finished and polished.", "Occlusion checked with articulating paper, adjusted.", "Contact checked with floss: tight, floss passes."]],
        ["POI", ["Numbness for 2 to 3 hours; avoid biting cheek, hot drinks.", "Sensitivity to cold may last a few weeks; return if pain persists."]], ["Treatment plan", ["- Hygienist in 6 months"]]),
      sop: N(["C/O", ["LR7 DO composite as planned."]], ["MH", ["(SOP MH): no changes.", "Ramipril 5 mg.", "NKDA."]], ["Consent", ["(SOP CON): LR7 DO composite, verbal."]],
        ["Treatment", ["SOP LA (articaine): 4% 1:100,000, 2.2 ml IANB right and 0.5 ml buccal infiltration LR7. Batch per practice log.", "Rubber dam (SOP RD): LR7.", "LR7 DO composite (SOP CP): caries into outer third of dentine, no exposure. Filtek Supreme A3. Contact tight."]],
        ["POI", ["As per SOP LA and SOP CP."]], ["Treatment plan", ["- Hygienist in 6 months"]]),
      letter: L("", [["", "Thank you for coming in for your filling today."], ["What we did", "We removed the decay from your lower right back tooth (LR7) and placed a tooth-coloured filling. The decay hadn't reached the nerve, which is good news."], ["Aftercare", "Your lip and tongue will be numb for two to three hours, so avoid hot drinks and take care not to bite your cheek. The tooth may be sensitive to cold for a few weeks while it settles. If it becomes painful, or the bite feels high, let us know and we'll adjust it."], close]) },
    { id: "t02", t: "indirect", days: 2, at: "14:00", score: 74, head: "UL6 onlay prep, scan, provisional (SOP demo)",
      text: N(["C/O", ["UL6 e.max onlay preparation as planned."]], ["MH", ["Checked: no changes.", "NKDA."]], ["Consent", ["Onlay procedure, risks (sensitivity, pulpal symptoms, debond) and alternatives explained, written consent signed."]],
        ["Treatment", ["LA: articaine 4% 1:100,000, 2.2 ml buccal and palatal infiltration UL6, aspirating, effective.", "Shade taken before preparation: A2.", "Old MOD amalgam removed, crack line confirmed mesiopalatal, no caries.", "Core build-up with composite (Filtek Bulk Fill).", "Onlay preparation: cuspal reduction 2 mm, butt-joint margins, smooth internal line angles.", "Retraction not needed, margins supragingival.", "Intraoral scan upper and lower arches, bite scan, checked for margins and clearance.", "Provisional made with Protemp from the pre-op scan index, trimmed, occlusion and contacts adjusted, polished.", "Cemented with TempBond NE, excess removed.", "Lab prescription: e.max onlay, A2, to Smile Lab, return 10 days."]],
        ["POI", ["Avoid sticky and hard foods on the provisional.", "If the provisional comes off, keep it and call."]], ["Treatment plan", ["- UL6: e.max onlay fit in 2 weeks", "- Upper splint impressions at fit visit"]]),
      sop: N(["C/O", ["UL6 e.max onlay preparation as planned."]], ["MH", ["(SOP MH): no changes.", "NKDA."]], ["Consent", ["(SOP CON): UL6 onlay, written."]],
        ["Treatment", ["SOP LA (articaine): 4% 1:100,000, 2.2 ml buccal and palatal infiltration UL6.", "UL6 onlay prep (SOP CRP): e.max onlay. Shade A2. Composite core (Filtek Bulk Fill). Crack line confirmed mesiopalatal, no caries.", "Scan (SOP IMP): upper and lower arches and bite, to Smile Lab, return 10 days.", "Provisional (SOP PROV): Protemp, TempBond NE."]],
        ["Treatment plan", ["- UL6: e.max onlay fit in 2 weeks", "- Upper splint impressions at fit visit"]]),
      letter: L("", [["", "Thank you for coming in today to start your onlay."], ["What we did", "We removed the old silver filling from your upper left back tooth (UL6), confirmed the crack under the cusp, and shaped the tooth for the onlay. We scanned your teeth so the laboratory can make the porcelain onlay to fit exactly, and fitted a temporary to protect the tooth in the meantime."], ["Looking after the temporary", "Avoid sticky or very hard foods on that side. If the temporary comes off, keep it safe and call us, and we'll put it back on."], ["Next steps", "The onlay will be ready in about two weeks, and we'll take a mould for your night guard at the same visit."], close]) },
    { id: "t03", t: "endo", days: 1, at: "09:40", score: 88, head: "LL6 RCT visit 1, extirpation and dressing (SOP demo)",
      text: N(["C/O", ["LL6 RCT first visit.", "Still aching intermittently."]], ["MH", ["Checked: asthma, salbutamol as needed.", "Allergy: penicillin."]], ["Diagnosis", ["LL6: symptomatic irreversible pulpitis, normal apical tissues."]], ["Consent", ["RCT procedure, success rate, risks (flare-up, instrument fracture, perforation, fracture without a crown) and alternatives explained.", "Written consent signed."]],
        ["Treatment", ["Pre-op PA reviewed.", "LA: articaine 4% 1:100,000, 2.2 ml IANB left, 1.1 ml buccal infiltration LL6, aspirating, effective.", "Rubber dam placed, clamp on LL6, seal checked with OraSeal.", "Access cavity, caries removed, pulp chamber de-roofed.", "Canals located: MB, ML, D.", "Working lengths with apex locator: MB 20.5 mm (MB cusp), ML 20.5 mm (ML cusp), D 21.0 mm (DB cusp).", "Shaped with ProTaper Gold to F2 (MB, ML) and F3 (D).", "Irrigated with 3% sodium hypochlorite throughout, 17% EDTA final rinse.", "Canals dried with paper points.", "Non-setting calcium hydroxide dressing placed.", "Coronal seal: sponge and Cavit, 4 mm."]],
        ["POI", ["Tender to bite for a few days; ibuprofen and paracetamol as needed.", "Avoid chewing on the left until the next visit."]], ["Treatment plan", ["- LL6: obturation in 2 weeks", "- LL6: crown after RCT"]]),
      sop: N(["C/O", ["LL6 RCT first visit.", "Still aching intermittently."]], ["MH", ["(SOP MH): asthma, salbutamol as needed.", "Allergy: penicillin."]], ["Diagnosis", ["LL6: symptomatic irreversible pulpitis, normal apical tissues."]], ["Consent", ["(SOP CON): LL6 RCT, written."]],
        ["Treatment", ["SOP LA (articaine): 4% 1:100,000, 2.2 ml IANB left and 1.1 ml buccal infiltration LL6.", "LL6 RCT access and preparation (SOP RCT1): canals MB, ML, D. WL MB 20.5 mm (MB cusp), ML 20.5 mm (ML cusp), D 21.0 mm (DB cusp). ProTaper Gold F2 (MB, ML), F3 (D). 3% NaOCl, 17% EDTA final rinse. Non-setting Ca(OH)2. Sponge and Cavit 4 mm."]],
        ["POI", ["As per SOP RCT1."]], ["Treatment plan", ["- LL6: obturation in 2 weeks", "- LL6: crown after RCT"]]),
      letter: L("", [["", "Thank you for coming in for the first part of your root canal treatment. You did really well."], ["What we did", "We cleaned out the inflamed nerve from inside your lower left back tooth (LL6), cleaned and shaped its three root canals, and put a soothing medicine inside with a temporary filling on top."], ["Aftercare", "The tooth may be tender to bite on for a few days. Ibuprofen and paracetamol together usually help. Try to chew on the other side until your next visit. If you get swelling or severe pain, please call us."], ["Next steps", "In two weeks we'll fill the canals permanently. After that, the tooth will need a crown to protect it from breaking."], close]) },
    { id: "t04", t: "exo", days: 3, at: "15:20", score: 70, head: "UR7 simple extraction (SOP demo)",
      text: N(["C/O", ["UR7 extraction as planned: unrestorable, fractured to the gum line."]], ["MH", ["Checked: no changes.", "No anticoagulants or bisphosphonates.", "NKDA."]], ["Consent", ["Extraction, risks (pain, swelling, bleeding, dry socket, sinus communication, root fracture) and alternatives explained.", "Written consent signed."]],
        ["Treatment", ["Radiograph reviewed: single conical root, not close to the sinus.", "Site confirmed with patient.", "LA: articaine 4% 1:100,000, 2.2 ml buccal and palatal infiltration UR7, aspirating, effective.", "Extracted with luxator and upper molar forceps.", "Tooth intact including apices.", "Socket inspected, no oroantral communication (nose-blow test negative).", "Haemostasis with gauze pack."]],
        ["POI", ["Verbal and written post-op instructions given: bite on gauze 30 minutes, no rinsing for 24 hours, no smoking, soft diet.", "Ibuprofen and paracetamol as needed.", "Urgent contact number given."]], ["Treatment plan", ["- Review if any problems"]]),
      sop: N(["C/O", ["UR7 extraction as planned: unrestorable, fractured to the gum line."]], ["MH", ["(SOP MH): no changes. No anticoagulants or bisphosphonates. NKDA."]], ["Consent", ["(SOP CON): UR7 extraction, written."]],
        ["Treatment", ["SOP LA (articaine): 4% 1:100,000, 2.2 ml buccal and palatal infiltration UR7.", "UR7 extraction (SOP EXT): luxator and forceps. Tooth intact including apices. No OAC (nose-blow test negative). Haemostasis with gauze."]],
        ["Treatment plan", ["- Review if any problems"]]),
      letter: L("", [["", "Thank you for coming in today. The tooth came out smoothly."], ["Aftercare", "Bite firmly on the gauze for 30 minutes. For the next 24 hours, don't rinse your mouth, avoid hot drinks, and don't smoke, as these can disturb the blood clot. Stick to soft food for a day or two.", "Some soreness is normal for a few days. Ibuprofen and paracetamol can be taken together if you're able to take them."], ["When to call us", "If the pain gets worse after two or three days, if bleeding doesn't stop with firm pressure on a clean gauze for 30 minutes, or if you notice swelling, please call the practice, or the urgent number we gave you if we're closed."], close]) },
    { id: "t05", t: "perio", days: 3, at: "10:30", score: 84, head: "RSD UR and LL, 6PPC (SOP demo)",
      text: N(["C/O", ["Non-surgical periodontal therapy UR and LL as planned."]], ["MH", ["Type 2 diabetes, metformin, HbA1c 52.", "NKDA."]], ["SH", ["Smoking reduced to 5/day.", "Working with stop-smoking service."]],
        ["BPE", ["Pocket chart summary: 5 to 6 mm pockets UR6, UR7, LL6, LL7; BOP 34%; plaque 41%."]], ["Diagnosis", ["Periodontitis, stage II grade B, currently unstable."]],
        ["Treatment", ["LA: articaine 4% 1:100,000, 1.7 ml buccal and palatal infiltration UR6 and UR7; lidocaine 2% 1:80,000, 2.2 ml IANB left.", "Subgingival instrumentation UR and LL with ultrasonic (Cavitron) and Gracey curettes.", "Pockets irrigated with saline."]],
        ["POI", ["Sensitivity and gum shrinkage explained.", "Interdental brushes (red 0.5 mm) UR and LL molars, electric toothbrush."]], ["Treatment plan", ["- Re-evaluation with 6PPC in 3 months"]]),
      sop: N(["C/O", ["Non-surgical periodontal therapy UR and LL as planned."]], ["MH", ["Type 2 diabetes, metformin, HbA1c 52.", "NKDA."]], ["SH", ["Smoking reduced to 5/day.", "Working with stop-smoking service."]],
        ["BPE", ["Pocket chart summary: 5 to 6 mm pockets UR6, UR7, LL6, LL7; BOP 34%; plaque 41%."]], ["Diagnosis", ["Periodontitis, stage II grade B, currently unstable."]],
        ["Treatment", ["SOP LA (articaine): 4% 1:100,000, 1.7 ml buccal and palatal infiltration UR6, UR7; lidocaine 2% 1:80,000, 2.2 ml IANB left.", "RSD (SOP RSD): UR and LL sextants. Re-evaluation in 3 months."]],
        ["POI", ["OHI (SOP OHI): red 0.5 mm IDBs UR and LL molars, electric toothbrush."]], ["Treatment plan", ["- Re-evaluation with 6PPC in 3 months"]]),
      letter: L("", [["", "Thank you for coming in for your gum treatment today, and well done on cutting down your smoking. It really does help your gums heal."], ["What we did", "We deep-cleaned under the gums around the upper right and lower left back teeth, where the pockets were deepest, removing the bacteria and hardened deposits from the roots."], ["What to expect", "The teeth may be sensitive to cold for a few weeks, which usually settles. As the gums heal and tighten, they may shrink back a little, so the teeth can look slightly longer. This is a sign of healing."], ["Your part", "Use the red interdental brushes around the back teeth every day, and your electric toothbrush twice a day. We'll measure the gums again in three months to see how well they've healed."], close]) },
    { id: "t06", t: "urgent", days: 4, at: "17:15", score: 63, head: "Emergency: LR6 irreversible pulpitis, extirpation",
      text: N(["C/O", ["Severe throbbing pain lower right for 2 days, keeping patient awake.", "Ibuprofen giving partial relief."]], ["MH", ["Checked: no changes.", "NKDA."]],
        ["Pain history", ["Spontaneous, throbbing, worse lying down, lingers after cold."]], ["Examination & special tests", ["LR6: large distal caries.", "Cold: lingering pain.", "TTP: mild.", "No swelling, no lymphadenopathy."]],
        ["Radiographs", ["PA LR6.", "Justified: symptomatic tooth.", "Report: deep distal caries into the pulp, widened PDL at the mesial root.", "Grade: A."]],
        ["Diagnosis", ["LR6: symptomatic irreversible pulpitis, symptomatic apical periodontitis."]], ["Consent", ["Options: pulpotomy/extirpation then RCT, or extraction.", "Patient chose extirpation, verbal consent."]],
        ["Treatment", ["LA: articaine 4% 1:100,000, 2.2 ml IANB right, 1.1 ml buccal infiltration LR6.", "Rubber dam.", "Access, pulp extirpated, canals irrigated with 3% sodium hypochlorite.", "Ledermix dressing, Cavit."]],
        ["Safety-net advice", ["Call if swelling, fever or difficulty swallowing.", "Analgesia advice given."]], ["Treatment plan", ["- LR6: RCT with crown, quote to follow"]]),
      sop: N(["C/O", ["Severe throbbing pain lower right for 2 days, keeping patient awake.", "Ibuprofen giving partial relief."]], ["MH", ["(SOP MH): no changes. NKDA."]],
        ["Pain history", ["Spontaneous, throbbing, worse lying down, lingers after cold."]], ["Examination & special tests", ["LR6: large distal caries.", "Cold: lingering pain.", "TTP: mild.", "No swelling, no lymphadenopathy."]],
        ["Radiographs", ["PA (SOP PA): LR6. Justified: symptomatic tooth. Report: deep distal caries into the pulp, widened PDL mesial root. Grade: A."]],
        ["Diagnosis", ["LR6: symptomatic irreversible pulpitis, symptomatic apical periodontitis."]], ["Consent", ["(SOP CON): LR6 extirpation, verbal. Extraction offered."]],
        ["Treatment", ["SOP LA (articaine): 4% 1:100,000, 2.2 ml IANB right and 1.1 ml buccal infiltration LR6.", "Rubber dam (SOP RD): LR6.", "Extirpation: 3% NaOCl, Ledermix, Cavit."]],
        ["Safety-net advice", ["Call if swelling, fever or difficulty swallowing.", "Analgesia advice given."]], ["Treatment plan", ["- LR6: RCT with crown, quote to follow"]]),
      letter: L("", [["", "I'm sorry you've been in so much pain. I hope you're feeling more comfortable now."], ["What I found", "The pain was coming from your lower right back tooth (LR6). Deep decay had reached the nerve, which had become badly inflamed."], ["What we did", "We removed the inflamed nerve and put a soothing dressing inside the tooth with a temporary filling. This usually eases the pain within a day or two."], ["Your options from here", "Option 1, completing the root canal treatment and then fitting a crown to protect the tooth, which keeps your own tooth.", "Option 2, taking the tooth out. We'll send you a written quote for the root canal treatment and crown."], ["When to call us", "If you notice swelling, a high temperature or difficulty swallowing, please call us straight away, or NHS 111 if we're closed."], close]) },
  ];

  // ---------- ratings: AI analysis of each consultation (falls through the clinic day) ----------
  const CAT = [["rapport", 15], ["listening", 15], ["questions", 15], ["explaining", 15], ["coverage", 30], ["close", 10]];
  // late in the day, communication slips more than clinical coverage
  function scoresFor(total, hour) {
    const fatigue = Math.max(0, Math.min(1, (hour - 9) / 8));
    const w = { rapport: 1 - 0.18 * fatigue, listening: 1 - 0.28 * fatigue, questions: 1 - 0.1 * fatigue, explaining: 1 - 0.22 * fatigue, coverage: 1 + 0.08 * fatigue, close: 1 - 0.3 * fatigue };
    const base = total / 100, out = {};
    CAT.forEach(([id, max]) => { out[id] = Math.max(0, Math.min(max, Math.round(max * base * w[id]))); });
    // nudge so the parts add up to the total exactly
    let diff = total - CAT.reduce((a, [id]) => a + out[id], 0), i = 0;
    while (diff !== 0 && i < 60) { const [id, max] = CAT[i % CAT.length]; if (diff > 0 && out[id] < max) { out[id]++; diff--; } else if (diff < 0 && out[id] > 0) { out[id]--; diff++; } i++; }
    return out;
  }
  const STRENGTHS = [
    ["You opened by asking about the patient's own concerns before starting the examination.", "Is there anything you'd like me to look at today?"],
    ["You explained each finding in plain language as you went, so the patient understood what you saw.", ""],
    ["You set out the options, including no treatment, with the pros and cons of each, and let the patient decide.", ""],
    ["You checked and updated the medical history thoroughly, including medications and allergies.", ""],
    ["You dictated a clear, complete charting sequence to the nurse.", ""],
  ];
  const LATE = [
    ["Check the patient has understood before moving on.", "Just so I know I've explained that well, could you tell me in your own words what we're going to do?"],
    ["Give the patient a chance to ask questions at the end.", "Before you go, what questions do you have about any of that?"],
    ["Summarise the plan and next steps at the close.", "So to recap: today we cleaned your teeth, and next time we'll do the filling on the lower right."],
    ["Pause after giving information, so the patient can respond.", ""],
  ];
  const EARLY = [["Mention the cost alongside each option, so the patient can weigh them up together.", "The onlay is £695 and the crown would be £950. Would that be helpful to think about?"], ["Ask about the patient's preferences before recommending an option.", "How do you feel about each of those?"]];
  function ratingFor(s) {
    if (s.rating) return { id: "demo-r-" + s.id, demo: true, at: s.at, tpl: s.t, dictation: false, ...s.rating };
    const d = new Date(s.at), hour = d.getHours() + d.getMinutes() / 60, sc = scoresFor(s.score, hour);
    const late = hour >= 14.5;
    return {
      id: "demo-r-" + s.id, demo: true, at: s.at, tpl: s.t, total: s.score, dictation: false, scores: sc,
      summary: late ? "A thorough examination with clear clinical content. Communication was briefer than usual, with fewer checks of understanding and little invitation to ask questions." : "A warm, well-structured consultation: you listened, explained clearly and involved the patient in decisions.",
      strengths: STRENGTHS.slice(late ? 3 : 0, late ? 5 : 3).map(([text]) => ({ text, quote: "" })),
      improvements: (late ? LATE.slice(0, 3) : EARLY).map(([text, tr]) => ({ text, try: tr, quote: "" })),
    };
  }

  // ---------- example 6-point pocket charts (deterministic, so the demo never changes) ----------
  // Each tooth: [distal, mid, mesial] buccal (pdB) and lingual/palatal (pdL), as perio.js stores them.
  const PERIO_TEETH = [18,17,16,15,14,13,12,11,21,22,23,24,25,26,27,28,48,47,46,45,44,43,42,41,31,32,33,34,35,36,37,38];
  function perioChart(seed, o) {
    let x = seed >>> 0; const rnd = () => { x = (x + 0x6D2B79F5) >>> 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const out = {};
    PERIO_TEETH.forEach((n) => {
      if ((o.missing || []).includes(n)) { out[n] = { pdB: [null, null, null], pdL: [null, null, null], recB: [null, null, null], recL: [null, null, null], bopB: [0, 0, 0], bopL: [0, 0, 0], mob: "", furc: "", missing: true }; return; }
      const molar = n % 10 >= 6, deep = (o.deep || {})[n];
      const site = (i) => { const inter = i !== 1; let d = o.base + (inter ? 1 : 0) + (rnd() < o.spread ? 1 : 0) - (!inter && rnd() < 0.4 ? 1 : 0); if (molar && inter && rnd() < o.molar) d += 1; return Math.min(o.cap || 12, Math.max(1, d)); };
      const pdB = deep && deep.b ? deep.b.slice() : [0, 1, 2].map(site);
      const pdL = deep && deep.l ? deep.l.slice() : [0, 1, 2].map(site);
      const pb = (o.bopHi && o.bopHi.teeth.includes(n)) ? o.bopHi.p : o.bop;
      const bop = (d) => (d >= 5 ? (rnd() < 0.85 ? 1 : 0) : d === 4 ? (rnd() < 0.55 ? 1 : 0) : (rnd() < pb ? 1 : 0));
      const rec = (o.rec || {})[n] || {};
      out[n] = { pdB, pdL, recB: rec.b || [0, 0, 0], recL: rec.l || [0, 0, 0], bopB: pdB.map(bop), bopL: pdL.map(bop), mob: (o.mob || {})[n] || "", furc: (o.furc || {})[n] || "", missing: false };
    });
    return out;
  }
  const PERIO = {
    // Healthy recall: shallow sockets, little bleeding, 8s out.
    d01: () => perioChart(101, { base: 1, spread: 0.25, molar: 0.2, bop: 0.03, cap: 3 }),
    // New patient, BPE 121/111: no pockets over 3 mm, bleeding in the upper left.
    d02: () => perioChart(202, { base: 1, spread: 0.3, molar: 0.3, bop: 0.05, cap: 3, bopHi: { teeth: [23, 24, 25, 26, 27], p: 0.6 } }),
    // New patient, LL6 missing (blanked on the chart), healthy otherwise.
    d14: () => perioChart(1414, { base: 1, spread: 0.3, molar: 0.25, bop: 0.04, missing: [36], cap: 3,
      rec: { 37: { b: [0, 1, 0], l: [0, 0, 0] } } }),
    // Periodontitis stage II grade B: 5 to 6 mm pockets UR6, UR7, LL6, LL7, as the note records.
    t05: () => perioChart(505, { base: 2, spread: 0.1, molar: 0.35, bop: 0.3, missing: [18, 28, 38, 48],
      deep: { 17: { b: [6, 4, 5], l: [6, 5, 5] }, 16: { b: [5, 4, 6], l: [6, 4, 5] }, 36: { b: [6, 4, 5], l: [5, 4, 6] }, 37: { b: [5, 4, 6], l: [6, 5, 5] }, 15: { b: [4, 2, 3], l: [4, 3, 3] }, 35: { b: [4, 2, 3], l: [3, 2, 4] } },
      rec: { 16: { b: [1, 1, 1], l: [0, 0, 0] }, 17: { b: [1, 2, 1], l: [0, 1, 0] }, 36: { b: [1, 1, 1], l: [0, 0, 0] }, 37: { b: [1, 1, 2], l: [0, 0, 0] }, 41: { b: [0, 1, 0], l: [0, 0, 0] }, 31: { b: [0, 1, 0], l: [0, 0, 0] } },
      furc: { 16: "1", 36: "1" }, mob: { 37: "1" } }),
  };

  // ---------- The five demo sessions shown on the test profile ----------
  // Realistic, imperfect consultations (fictional patients): each has the transcript, the note dentomic drafts from
  // it (with flags for what wasn't said), and a Rate my consultation analysis that matches what happened in the
  // transcript, quotes included, so the rating is an honest example rather than a perfect score.
  const COV = (s) => s.split(";").map((x) => { const [area, status] = x.split("="); return { area: area.trim(), status: status.trim() }; });
  const DEMO5 = [
    // 1. Recall examination: efficient and clear, but closed questions, alcohol not asked, a rushed close.
    { id: "e01", t: "exam_recall", days: 1, at: "09:10", head: "Recall: UL5 cervical abrasion, sensitivity, gingivitis",
      transcript: `Dentist: Morning, come on in, have a seat. How have you been?
Patient: Not bad, thanks. Busy.
Dentist: Any problems with your teeth since last time?
Patient: There's one at the top on the left that's been sensitive to cold. Maybe three weeks.
Dentist: Okay. Just cold?
Patient: Yeah, cold drinks mostly. It goes quickly.
Dentist: Fine. Any changes to your medical history, any new medicines?
Patient: I'm on amlodipine now, for blood pressure. Started in the summer.
Dentist: Okay, five milligrams?
Patient: I think so, yes.
Dentist: Any allergies?
Patient: No.
Dentist: Do you smoke?
Patient: No.
Dentist: Great. Right, let's have a look. Lie back for me. Amira, extra-oral nothing abnormal, lymph nodes not palpable, TMJ fine. Soft tissues healthy, oral cancer screen clear. BPE two one two, two two two, bleeding upper and lower. Upper right six MOD amalgam sound, lower left seven occlusal composite sound. Upper left five, buccal cervical lesion, looks like abrasion, sensitive to air. No caries clinically.
Dentist: You can sit up. So the tooth that's sensitive, the upper left five, there's a notch worn into it near the gum. Let me show you in the mirror. See that groove? That's usually from brushing too hard, so the root surface is exposed, and that's what feels the cold.
Patient: Oh. I do brush quite hard.
Dentist: Manual or electric?
Patient: Manual, medium.
Dentist: I'd switch to a soft brush, or an electric one with a pressure sensor, and use a sensitive toothpaste with stannous fluoride, twice a day, spit don't rinse. If it's still sensitive in a couple of months, we can put a small tooth-coloured filling over the notch. That's about a hundred and twenty pounds.
Patient: Okay.
Dentist: It's been two years since your last bitewings, so we'll take two today to check between the teeth. Is that okay?
Patient: Sure.
Dentist: Right, bitewings show no decay, bone levels are normal. Your gums bleed a bit, so I'll book you in with the hygienist. Caries risk low, perio medium, wear medium because of the abrasion, oral cancer low. I'll see you in nine months. All good?
Patient: Yeah, I think so.
Dentist: Great, see you then.`,
      text: N(["Team", ["Dental nurse: Amira."]], ["C/O", ["Sensitivity to cold UL5 for 3 weeks, short-lived, mainly cold drinks."]],
        ["MH", ["Checked and updated.", "New: amlodipine 5 mg for hypertension, started summer 2026.", "No known allergies."]], ["SH", ["Non-smoker."]], ["Dental anxiety", ["Low."]],
        ["E/O", ["Nothing abnormal noted.", "TMJ: no abnormality.", "Lymph nodes not palpable."]],
        ["I/O", ["Soft tissues healthy.", "Oral cancer screen: clear.", "UL5: buccal cervical abrasion lesion, sensitive to air.", "UR6 MOD amalgam: sound.", "LL7 O composite: sound.", "No caries clinically."]],
        ["BPE", ["212/222.", "Bleeding on probing, upper and lower."]], ["Radiographs", ["2 BWs: due, 2 years since previous.", "Report: no caries. Bone levels normal."]],
        ["Risk", ["Caries: low.", "Periodontal: medium.", "Tooth surface loss: medium (abrasion).", "Oral cancer: low."]],
        ["Diagnosis", ["UL5: cervical abrasion with dentine hypersensitivity.", "Plaque-induced gingivitis."]],
        ["Treatment options", ["UL5: change brushing technique and desensitising toothpaste first; composite restoration if sensitivity persists (£120)."]],
        ["Advice", ["Soft manual toothbrush, or electric toothbrush with pressure sensor.", "Stannous fluoride desensitising toothpaste twice daily, spit don't rinse."]],
        ["Treatment plan", ["- Hygienist appointment for gingivitis", "- UL5 B: composite restoration if sensitivity persists (£120)"]],
        ["Recall", ["Recall examination in 9 months (in accordance with NICE guidelines)."]]),
      flags: ["Alcohol intake not asked; oral cancer risk recorded as low without it.", "Bitewing quality grade not stated.", "Diet and acid intake not discussed, so erosion can't be excluded as a factor in the UL5 lesion.", "Consent to the plan and agreement to the 9-month recall not stated.", "Hygienist fee not stated."],
      letter: L("", [thanks("check-up"), ["What I found", "Your teeth are in good health with no decay, and the X-rays showed healthy bone levels. The tooth that has been sensitive to cold (your upper left second premolar) has a small notch worn into it near the gum, usually from brushing too hard. This exposes the root surface, which is what feels the cold.", "Your gums bleed a little in places, which is an early sign of gum inflammation (gingivitis). It is reversible with good cleaning."],
        ["What to do now", "Please switch to a soft toothbrush, or an electric toothbrush with a pressure sensor, and use a sensitive toothpaste containing stannous fluoride twice a day. Spit after brushing rather than rinsing, so the toothpaste keeps working.", "If the tooth is still sensitive in a couple of months, we can cover the notch with a small tooth-coloured filling. The fee for this is £120."],
        ["Next steps", "We will book you in with the hygienist for your gums, and I will see you for your next check-up in 9 months."], close]),
      rating: { total: 72, scores: { rapport: 12, listening: 10, questions: 8, explaining: 13, coverage: 24, close: 5 },
        summary: "An efficient recall with a clear, visual explanation of the abrasion on the sensitive tooth. Most questions were closed, alcohol wasn't asked, and the close was a single 'All good?' with no summary or invitation to ask questions.",
        comments: { rapport: "Friendly and relaxed, though brief.", listening: "You acted on the sensitivity but didn't explore it, or reflect back the patient's comment about brushing hard.", questions: "Closed questions throughout; alcohol and diet weren't asked.", explaining: "A clear, visual explanation of abrasion, with a practical first step and the cost of a filling.", coverage: "Most areas covered; alcohol, the radiograph grade and consent were missing.", close: "A quick close with no summary or invitation to ask questions." },
        strengths: [{ text: "You showed the patient the abrasion in the mirror and linked it to their brushing, which made the cause easy to understand.", quote: "Let me show you in the mirror. See that groove?" }, { text: "You gave a practical first step before suggesting a filling, and said what the filling would cost.", quote: "If it's still sensitive in a couple of months, we can put a small tooth-coloured filling over the notch." }, { text: "You explained why bitewings were due and asked before taking them.", quote: "It's been two years since your last bitewings, so we'll take two today" }],
        improvements: [{ theme: "open questions", text: "The history was mostly closed questions, so little was learnt about the sensitivity beyond cold drinks (sweet, biting or night pain, for example).", try: "Tell me more about the sensitivity: what sets it off, and how long does it last?", quote: "Okay. Just cold?" }, { theme: "oral cancer risk", text: "Alcohol wasn't asked, so the oral cancer risk was set without it. Diet and acid weren't asked either, which matters for a wear lesion.", try: "And roughly how many units of alcohol would you have in a typical week? Do you have many fizzy drinks or fruit juices?", quote: "Do you smoke?" }, { theme: "closing the consultation", text: "The close was a single closed question. A short summary and an invitation to ask questions would check the patient has understood the plan.", try: "So: a softer brush, the sensitive toothpaste twice a day, the hygienist for your gums, and I'll see you in nine months. What questions do you have?", quote: "I'll see you in nine months. All good?" }],
        highlight: { text: "Showing the groove in the mirror turned a vague symptom into something the patient could see and act on.", quote: "Let me show you in the mirror." },
        coverage: COV("Reason for attendance=covered;Complaints=covered;Medical history=covered;Oral cancer risk=partly;TMJ exam=covered;Skin/lymph nodes/glands=covered;Cancer screening=covered;BPE=covered;Periodontal condition=covered;Wear risk factor=covered;Perio risk=covered;Caries risk=covered;Radiographs=partly;Caries=covered;Restorations=covered;Diagnosis=covered;Treatment plan=covered;Consent=not heard;Options discussed=covered;Risks=partly;Benefits=partly;Recall=covered") } },

    // 2. New patient examination: a nervous patient put at ease, but the findings were rushed, with jargon, no costs and no smoking advice.
    { id: "e02", t: "exam_new", days: 2, at: "15:50", head: "New patient: anxious, LL6 fractured cusp, periodontitis",
      transcript: `Dentist: Hi, come in. I'm Dr Gazi, and this is Amira, my nurse. Take a seat. How are you feeling about today?
Patient: Honestly, a bit nervous. I haven't been to a dentist in about six years.
Dentist: That's absolutely fine, lots of people feel the same. We'll go at your pace, and if you want me to stop at any point, just raise your hand.
Patient: Okay, thank you.
Dentist: So what brings you in?
Patient: A tooth on the bottom left broke a couple of weeks ago. Food keeps getting stuck and it's sore when I chew.
Dentist: Any pain at night, or throbbing?
Patient: No, just when I eat.
Dentist: Okay. Can I go through your medical history? Any medical conditions?
Patient: Asthma. I use the blue inhaler sometimes.
Dentist: Any allergies?
Patient: Penicillin, I come up in a rash.
Dentist: Do you smoke?
Patient: Yes, about ten a day.
Dentist: And alcohol?
Patient: Weekends mostly. Maybe a bottle of wine over the weekend.
Dentist: Okay. Let's have a look, and I'll tell you what I'm doing as I go. Amira, extra-oral nothing abnormal, lymph nodes not palpable. Soft tissues healthy, oral cancer screen clear. BPE three two three, three three two, generalised calculus, bleeding. Lower left six, distolingual cusp fractured, large MOD amalgam, caries at the margin. Upper right seven, occlusal caries. Lower right six missing. I'd like two bitewings and a periapical of the lower left six.
Patient: Is it okay to have x-rays?
Dentist: Yes, the dose is very low. Just bite on this for me.
Dentist: Right, so the x-rays. The lower left six has decay going quite deep under the old filling, close to the nerve, but there's no sign of infection at the root. The upper right seven has a small area of decay. And there's bone loss around the teeth, about twenty to thirty percent, so you have periodontitis. Grade A on all of them, Amira.
Patient: What does that mean?
Dentist: It's gum disease that has affected the bone holding the teeth in. It's very common and we can stabilise it with deep cleaning. Smoking makes it worse. For the broken tooth, we can rebuild it with a filling that covers the broken cusp, but because the decay is deep there's a chance it'll need root canal treatment later. Or we could take it out. Then we'll fill the upper right seven, I'll do a full gum chart, and you'll see the hygienist for deep cleaning.
Patient: Okay. I'd rather keep the tooth if I can.
Dentist: Sure. I'll put the plan together and reception will give you the costs. Any questions?
Patient: Um, no, I think that's fine.
Dentist: Great, see you soon.`,
      text: N(["Team", ["Dental nurse: Amira."]], ["C/O", ["Broken tooth lower left 2 weeks ago.", "Food trapping and pain on chewing.", "No night pain or throbbing."]],
        ["MH", ["Asthma: salbutamol inhaler as needed.", "Allergy: penicillin (rash)."]], ["DH", ["New patient.", "Last attended 6 years ago."]],
        ["Dental anxiety", ["High: nervous, 6 years since last visit.", "Stop signal agreed (raise hand)."]], ["SH", ["Smoker: 10 cigarettes daily.", "Alcohol: about a bottle of wine at weekends."]],
        ["E/O", ["Nothing abnormal noted.", "Lymph nodes not palpable."]],
        ["I/O", ["Soft tissues healthy.", "Oral cancer screen: clear.", "LL6: fractured distolingual cusp, large MOD amalgam, caries at margin.", "UR7: occlusal caries.", "LR6: missing."]],
        ["BPE", ["323/332.", "Generalised calculus.", "Bleeding on probing."]],
        ["Radiographs", ["2 BWs and PA LL6: new patient assessment, fractured LL6 with pain on chewing.", "Report: LL6 deep caries beneath MOD amalgam, close to pulp; no periapical radiolucency.", "UR7 occlusal caries.", "Generalised horizontal bone loss 20 to 30%.", "Grade: A."]],
        ["Diagnosis", ["LL6: fractured distolingual cusp with deep caries.", "UR7: occlusal caries.", "Generalised periodontitis (stage and grade to be confirmed after six-point pocket chart)."]],
        ["Treatment options", ["LL6: cuspal coverage restoration (root canal treatment may be needed later because the caries is deep), or extraction.", "Patient would prefer to keep LL6."]],
        ["Treatment plan", ["Preventive care:", "- Six-point pocket chart", "- Hygienist: non-surgical periodontal therapy", "Restorative care:", "- LL6: cuspal coverage composite restoration", "- UR7 O: composite restoration"]]),
      flags: ["Smoking cessation advice not given (smoker with periodontitis).", "Costs not discussed; to come from reception.", "Risk assessment (caries, periodontal, tooth surface loss, oral cancer) not stated.", "Consent to the plan not recorded.", "Recall interval not stated.", "Oral hygiene advice not given."],
      letter: L("Your new patient examination", [["", "Thank you for coming in to see me on Monday for your new patient examination (especially as an anxious patient!). You mentioned you had broken your tooth on the lower left and were naturally concerned about it. I wanted to put everything we talked about in writing so you can take your time thinking it over."], ["What I found", "The broken tooth is your lower left first molar (the large back tooth on the lower left). It has a large amalgam (metal) filling. One of the cusps had broken away, and there was decay around the edge of the filling.", "The x-ray showed that the decay goes deep under the old filling, close to (but not yet reaching) the nerve and blood supply in the centre of the tooth. Reassuringly, there was no sign of infection on your x-ray.", "You mentioned that food has been getting stuck and that it hurts when you chew, but there is no pain at night or throbbing. That fits with what I saw. The broken cusp leaves a gap where food collects, and the weakened tooth may flex when you bite. If it is left, the decay is likely to reach the nerve and the tooth may break further, which could make it more difficult or not possible to save.", "Your upper right second molar (the back tooth on the upper right) has decay on the biting surface. It is smaller, but decay of this kind tends to grow, so it is best treated while the cavity is relatively small.", "When I checked your gums, I found calculus (tartar) on the teeth and bleeding when the gums were gently probed. The x-rays showed some bone loss of around 20 to 30 per cent, indicative of gum disease. If left untreated, the bone loss usually carries on, and over time teeth can loosen. The prognosis for the teeth is good if we can stop the gum disease progressing."], ["Your options", "For your lower left first molar, we discussed two ways to approach this, and either is a reasonable choice. You told me you would rather keep the tooth if you can, which is what I have planned.", "Option 1, rebuilding the tooth. I would remove the decay and the old filling and place a large composite filling. This keeps your own tooth, restores chewing on that side and should stop the food trapping. The downside is that, because the decay is so close to the nerve, there is a chance the tooth will need root canal treatment (cleaning and sealing the inside of the root) later on.", "Option 2, removing the tooth. Taking the tooth out would deal with the problem straight away, with no risk of needing root canal treatment in future. The downside is that you would lose a back tooth for good. As your lower right first molar is already missing, you would then have fewer teeth to chew with on both sides, and the teeth around the gap can drift over time.", "Alongside this, I would restore the upper right second molar with a composite (tooth coloured) filling. A more in-depth assessment of your gums can be carried out at your next visit (we take detailed measurements of the gums around every tooth), and you would see the hygienist for some initial cleaning."], ["About cuspal coverage composite fillings", "Composite is a tooth coloured material that is bonded directly onto the tooth. In a cuspal coverage filling it is built over the weakened cusps to help hold the tooth together. It is usually done in one visit and keeps as much of your natural tooth as possible, and if it chips it can often be repaired.", "It does have limitations. Composite is not as strong as natural tooth, so it can chip or wear, and it can stain over time. Like any filling, it will eventually need replacing, and how long it lasts depends on things like your bite and how well the area is kept clean. In your case, the deep decay also means root canal treatment may still be needed later.", "If the tooth settles down, we would recommend a crown (a ceramic cap) over the tooth to give the best long term prognosis, as larger fillings are more likely to chip again.", "Doing nothing is not something I would advise, as the tooth is likely to decay further and break."], ["Before we start", "The first step is the in-depth gum assessment, which will tell us in more detail how your gums are doing and confirm the stage and grade of the gum disease. Your visits with the hygienist for the deep clean are an important part of the plan, because they remove the calculus and the bacteria that build up on and around it, which drive the bone loss.", "Smoking makes periodontitis worse and can reduce how well the gums respond to treatment, so it is worth bearing in mind as we work on stabilising your gums."], ["Your questions answered", "You asked what periodontitis means. It is gum disease that has affected the bone holding the teeth in. It is very common, and in most people it can be stabilised with deep cleaning, careful cleaning at home and regular reviews, although how well it responds varies from person to person."], close]),
      rating: { total: 66, scores: { rapport: 13, listening: 11, questions: 11, explaining: 9, coverage: 19, close: 3 },
        summary: "You put a nervous patient at ease early and agreed a stop signal, and the history covered smoking and alcohol. The findings and options came quickly at the end with some jargon and no costs, smoking advice wasn't given, and the patient left without a summary or a check that they had understood.",
        comments: { rapport: "A warm start that acknowledged the patient's nerves straight away.", listening: "You picked up the anxiety and the wish to keep the tooth, but 'What does that mean?' showed the explanation hadn't landed.", questions: "A good, focused history including smoking and alcohol.", explaining: "Several findings and options came at once, with 'periodontitis' used before it was explained and no costs.", coverage: "Risk assessment, smoking advice, consent and recall were not heard.", close: "A closed 'Any questions?' with no summary of the plan." },
        strengths: [{ text: "You acknowledged the patient's anxiety straight away and agreed a stop signal, which helped them stay in the chair.", quote: "if you want me to stop at any point, just raise your hand" }, { text: "You asked how they were feeling before anything clinical.", quote: "How are you feeling about today?" }, { text: "Your history covered smoking and alcohol, both relevant to their gums and oral cancer risk.", quote: "Do you smoke? ... And alcohol?" }],
        improvements: [{ theme: "smoking cessation advice", text: "The patient smokes and has periodontitis, but only 'Smoking makes it worse' was said. Very brief advice and an offer of support is expected.", try: "Stopping smoking is the single best thing you can do for your gums. Would you like help to stop? I can refer you to the local stop smoking service.", quote: "Smoking makes it worse." }, { theme: "explaining findings", text: "'Periodontitis' was used before it was explained, and three findings and two options came at once.", try: "Let's take this one thing at a time. First, your gums...", quote: "so you have periodontitis." }, { theme: "costs and closing", text: "Costs were left to reception and the close didn't summarise the plan or check understanding for an anxious patient.", try: "So the plan is: a gum chart, deep cleaning with the hygienist, then the two fillings. Which part would you like me to go over again?", quote: "reception will give you the costs. Any questions?" }],
        highlight: { text: "Agreeing a stop signal at the start gave an anxious patient a sense of control.", quote: "just raise your hand" },
        coverage: COV("Reason for attendance=covered;Complaints=covered;Medical history=covered;Dental history=covered;Social history=covered;Oral cancer risk=partly;Skin/lymph nodes/glands=covered;Cancer screening=covered;BPE=covered;Periodontal condition=covered;Radiographs=covered;Caries=covered;Restorations=covered;Risk assessment=not heard;Diagnosis=covered;Options discussed=covered;Risks=partly;Benefits=partly;Costs=not heard;Consent=not heard;Preventive advice=not heard;Recall=not heard") } },

    // 3. Extraction: careful consent and anticoagulant handling, but no written aftercare, no smoking check, no review.
    { id: "e03", t: "exo", days: 1, at: "11:40", head: "LR6 extraction: root fracture, on apixaban",
      transcript: `Dentist: Hello again. So today we're taking out the lower right back tooth we talked about. How has it been?
Patient: Still a bit tender when I bite.
Dentist: Any changes to your health or medication since last time?
Patient: No. I'm still on apixaban, I took it this morning as normal.
Dentist: That's fine. For a single tooth we don't stop it, we'll just take extra care to stop the bleeding with a dressing and stitches. Any allergies?
Patient: No.
Dentist: Just to go over it again: the tooth has a crack down the root, so it can't be saved. We talked about leaving the gap, a bridge, a denture, or an implant later on. You still want to go ahead?
Patient: Yes, I'd like it out.
Dentist: The risks we discussed: bleeding, which is a bit more likely with your blood thinner, swelling, a dry socket, the root could break and need a small surgical approach, and numbness of the lip from the injection, which is usually temporary. Happy to go ahead?
Patient: Yes.
Dentist: Lovely. Amira, lidocaine two percent, one in eighty thousand, right inferior alveolar nerve block, 2.2. And articaine buccal infiltration, 1.1.
Dentist: You'll feel some pressure but nothing sharp. Raise your hand if you need me to stop.
Dentist: Elevating now. Luxator. Forceps. Mesial root has fractured, retrieving with the luxator. That's it out. Socket checked, intact, curetted. Surgicel in, two sutures, Vicryl Rapide four-oh. Bite on the gauze for me.
Dentist: That's out, all of it. You did really well. Bite on that for twenty minutes. Don't rinse today, no hot drinks until the numbness goes, and for pain use paracetamol, not ibuprofen, because of your blood thinner. If it bleeds at home, roll up some gauze and bite firmly for twenty minutes. If it doesn't stop, call us, or out of hours call 111.
Patient: Okay. When do the stitches come out?
Dentist: They dissolve on their own in about two weeks.
Patient: Okay, thank you.`,
      text: N(["Team", ["Dental nurse: Amira."]], ["C/O", ["LR6 extraction as planned.", "Tender to bite."]],
        ["MH", ["Checked: no changes.", "Apixaban: taken this morning as normal; continued (single extraction).", "No known allergies."]],
        ["Consent", ["LR6: vertical root fracture, non-restorable.", "Options reviewed: leave the gap, bridge, denture, implant later.", "Risks discussed: bleeding (increased with apixaban), swelling, dry socket, root fracture with possible surgical approach, temporary lip numbness from the nerve block.", "Verbal consent obtained."]],
        ["LA", ["Lidocaine 2% 1:80,000, 2.2 ml, right inferior alveolar nerve block.", "Articaine, 1.1 ml, buccal infiltration."]],
        ["Treatment", ["LR6 extracted with elevator, luxator and forceps.", "Mesial root fractured; retrieved with luxator.", "Extraction complete; socket checked and intact, curetted."]],
        ["Haemostasis", ["Oxidised cellulose (Surgicel) placed.", "2 sutures, Vicryl Rapide 4-0.", "Patient biting on gauze."]],
        ["POI", ["Verbal post-operative instructions: bite on gauze for 20 minutes; no rinsing today; no hot drinks until numbness wears off.", "Paracetamol for pain; avoid ibuprofen with apixaban.", "If bleeding: rolled gauze, firm pressure for 20 minutes; contact the practice or NHS 111 out of hours.", "Sutures dissolve in about 2 weeks."]]),
      flags: ["Written post-operative instructions not mentioned.", "Smoking status not asked (dry socket risk).", "Haemostasis before the patient left not recorded.", "Articaine concentration not stated.", "No review appointment arranged."],
      letter: L("", [thanks("extraction"), ["Looking after the area", "Keep biting on the gauze for 20 minutes. Don't rinse your mouth today, and avoid hot drinks until the numbness has worn off. From tomorrow, rinse gently with warm salty water after meals.", "For pain, take paracetamol. Please avoid ibuprofen and aspirin, because you take apixaban and they increase the risk of bleeding."],
        ["If it bleeds", "Roll up a clean piece of gauze, place it over the area and bite firmly for 20 minutes. If the bleeding doesn't stop, call us, or NHS 111 out of hours."],
        ["Stitches", "Your stitches will dissolve on their own in about two weeks."], close]),
      rating: { total: 74, scores: { rapport: 12, listening: 11, questions: 8, explaining: 12, coverage: 25, close: 6 },
        summary: "A calm, well-explained extraction: you revisited the options and risks before starting and handled the anticoagulant clearly. Smoking wasn't asked, aftercare was verbal only, and no review was offered.",
        comments: { rapport: "Calm and reassuring, with praise at the end.", listening: "You answered the question about stitches, but didn't check how the patient felt about the gap afterwards.", questions: "Medication and allergies checked; smoking (a dry socket risk) not asked.", explaining: "The risks and the apixaban plan were explained clearly in plain words.", coverage: "Consent, LA, procedure and haemostasis covered; written aftercare and review missing.", close: "Clear verbal aftercare, but no written copy and no check of understanding." },
        strengths: [{ text: "You explained why the apixaban wasn't stopped and what you would do instead, which reassured the patient.", quote: "For a single tooth we don't stop it, we'll just take extra care to stop the bleeding" }, { text: "You revisited the options and the specific risks before starting, so consent was current.", quote: "Just to go over it again: the tooth has a crack down the root, so it can't be saved." }, { text: "Your pain advice was tailored to the anticoagulant.", quote: "use paracetamol, not ibuprofen, because of your blood thinner" }],
        improvements: [{ theme: "written aftercare", text: "The aftercare was all verbal, straight after a numbing injection. A written copy helps the patient remember it at home.", try: "I'll give you all of this written down too, with our number on it.", quote: "Bite on that for twenty minutes." }, { theme: "dry socket risk", text: "Smoking wasn't asked, which affects the dry socket risk and the aftercare advice.", try: "Do you smoke at all? If so, it's best to avoid it for at least 48 hours.", quote: "Any changes to your health or medication since last time?" }, { theme: "follow-up", text: "No review was offered for a patient on an anticoagulant whose root fractured during extraction.", try: "I'd like to see you in a week to check it's healing well. Is that okay?", quote: "They dissolve on their own in about two weeks." }],
        highlight: { text: "Linking the pain relief advice to the patient's anticoagulant showed real attention to their safety.", quote: "paracetamol, not ibuprofen, because of your blood thinner" },
        coverage: COV("Medical history=covered;Anticoagulant plan=covered;Options discussed=covered;Risks=covered;Consent=covered;Local anaesthetic=covered;Procedure=covered;Haemostasis=partly;Post-op instructions=partly;Smoking=not heard;Review=not heard") } },

    // 4. Crown preparation: efficient chairside dictation, but consent not confirmed and little explained to the patient.
    { id: "e04", t: "indirect", days: 2, at: "10:30", head: "UL6 e.max crown prep, root treated, no LA",
      transcript: `Dentist: Morning. So today's the crown preparation on the upper left back tooth. Any changes to your health?
Patient: No, all the same.
Dentist: Great. As it's root treated you shouldn't need an injection, but tell me if you feel anything sharp.
Patient: Okay.
Dentist: Amira, UL6 e.max crown prep, root treated, no LA. Putty index first.
Dentist: Retraction cord in.
Dentist: Scan done. Shade A3 Vita classical, I'll send a photo to the lab. Lab is Densign. Temporary in Luxatemp, TempBond.
Patient: How long will the temporary last?
Dentist: About two weeks, until the crown comes back. Avoid sticky foods on that side, and if it comes off, keep it and give us a call.
Patient: Will it look the same as my other teeth?
Dentist: Yes, we've matched the shade.
Dentist: Bite together for me. Occlusion's fine. Okay, all done, see you in two weeks.`,
      text: N(["Appointment", ["Crown preparation."]], ["Team", ["Dental nurse: Amira."]], ["MH", ["Checked: no changes."]],
        ["Tooth", ["UL6: e.max crown, root treated."]], ["LA", ["No local anaesthetic (root treated)."]],
        ["Procedure", ["Pre-operative putty index.", "Retraction cord placed.", "Tooth prepared for crown.", "Intra-oral scan completed."]],
        ["Lab and shade", ["Lab: Densign.", "Shade: A3 (Vita classical); photograph to be sent to lab."]],
        ["Temporisation", ["Temporary crown: Luxatemp, cemented with TempBond.", "Occlusion checked."]],
        ["POI", ["Avoid sticky foods on the upper left.", "If the temporary comes off, keep it and contact the practice."]],
        ["Next visit", ["Crown fit in about 2 weeks."]]),
      flags: ["Consent to proceed today not stated.", "Risks (e.g. failure of root canal treatment, debond) not discussed today.", "Cleaning instructions for the temporary crown not given."],
      letter: null,
      rating: { total: 68, scores: { rapport: 11, listening: 10, questions: 7, explaining: 10, coverage: 24, close: 6 },
        summary: "An efficient preparation with clear dictation and good answers to the patient's two questions. Consent wasn't confirmed before starting, the patient was told little while you worked, and cleaning around the temporary wasn't covered.",
        comments: { rapport: "Polite and efficient; little conversation with the patient during the procedure.", listening: "You answered both of the patient's questions directly.", questions: "Only medical history checked; consent and any concerns weren't asked.", explaining: "Brief: what was happening wasn't explained as you worked.", coverage: "Procedure, shade, lab and temporary all covered; consent and cleaning advice missing.", close: "Next visit clear; no summary of the temporary care." },
        strengths: [{ text: "You warned the patient they might feel something and invited them to say so, as no anaesthetic was used.", quote: "tell me if you feel anything sharp" }, { text: "You gave clear, practical advice about the temporary crown when asked.", quote: "Avoid sticky foods on that side, and if it comes off, keep it and give us a call." }, { text: "Your chairside dictation was complete: tooth, material, isolation, scan, shade, lab and temporary.", quote: "Shade A3 Vita classical, I'll send a photo to the lab. Lab is Densign." }],
        improvements: [{ theme: "confirming consent", text: "Consent wasn't confirmed before starting, and the risks for a root-treated tooth weren't revisited.", try: "Before we start, just to confirm you're happy to go ahead with the crown we discussed? As the tooth is root treated, there's a small chance the root filling could fail in future.", quote: "So today's the crown preparation on the upper left back tooth." }, { theme: "explaining during treatment", text: "The patient wasn't told what was happening during the putty index, cord and scan.", try: "I'm just placing a thread around the gum now, so the scan picks up the edge of the tooth. You might feel some pressure.", quote: "Retraction cord in." }, { theme: "temporary crown care", text: "Cleaning around the temporary wasn't covered.", try: "Keep brushing it as normal, and when you floss, slide the floss out sideways rather than pulling it up.", quote: "Okay, all done, see you in two weeks." }],
        highlight: { text: "Answering the patient's question about appearance directly helped reassure them.", quote: "Yes, we've matched the shade." },
        coverage: COV("Medical history=covered;Consent=not heard;Risks=not heard;Local anaesthetic=covered;Procedure=covered;Shade=covered;Lab=covered;Temporary=covered;Post-op instructions=partly;Next appointment=covered") } },

    // 5. Cosmetic consultation: patient-led and well explained, but no medical history or soft tissue checks, and no total cost.
    { id: "e05", t: "cosmetic_consult", days: 1, at: "14:20", head: "Cosmetic consult: black triangles after aligners, bonding",
      transcript: `Dentist: Hi, come through. Dr Okafor said you'd like to talk about your lower front teeth?
Patient: Yes. I've been doing aligners with Dr Okafor for fourteen months now. It was meant to be eight. I'm on number nine of the refinements. And these gaps at the bottom, the dark triangles, I hate them. It honestly looks worse than before I started.
Dentist: That's frustrating after so long. Let's have a look. Can you show me what bothers you most?
Patient: These, at the bottom between the front teeth. And the edges of my top front teeth look chipped.
Dentist: Okay. So these are what we call black triangles. Your lower front teeth are quite narrow at the neck, more triangular, so when they straighten, a small space shows near the gum. The upper central incisors have some wear on the edges. The lateral incisors still have their mamelons, these little bumps. Your canines aren't too pointed. Otherwise your teeth look healthy. Let me take some photos.
Patient: Can you close them?
Dentist: Yes. We add tooth-coloured composite to both sides of each tooth, so they stay in proportion, and we leave a tiny space so you can still clean between them. We can also build up the worn edges on your top two front teeth. I wouldn't do veneers or crowns, these are healthy teeth.
Patient: Does it need an injection?
Dentist: Usually not. And the composite can stain with tea and coffee, so keep up your hygienist visits. Who do you see?
Patient: Sophie, every four months.
Dentist: Perfect. The edges on the top teeth are more likely to chip than the bonding between the bottom teeth. If a bit chips, it would just look like it does now, and we can repair it.
Patient: How much is it?
Dentist: It's two hundred and sixty pounds per tooth.
Patient: Okay. And when could we do it? I have a wedding in March.
Dentist: I'd whiten first, so we can match the colour, then bond about two weeks after you finish. Then Dr Okafor can scan for your retainers and fit fixed ones. I'll send you a written plan with the costs.
Patient: Great, thanks.`,
      text: N(["C/O", ["Black triangles between the lower anterior teeth after clear aligner treatment; dislikes the appearance."]],
        ["History of presenting complaint", ["Clear aligner treatment with Dr Okafor for 14 months (expected 8 months).", "Currently on aligner 9 of the refinement set.", "Feels the lower front teeth look worse than before treatment.", "Would like treatment finished before a wedding in March."]],
        ["Goals", ["Close the black triangles.", "Improve the worn edges of the upper front teeth."]],
        ["Dental history", ["Hygienist visits with Sophie every 4 months."]],
        ["Records", ["Clinical photographs collected and added to patient file."]],
        ["Teeth", ["Black triangles LR3 to LL3; lower incisors triangular, tapered towards the gingival margin.", "UR1, UL1: incisal edge wear.", "UR2, UL2: mamelons present.", "Canines not excessively pointed.", "Teeth otherwise healthy."]],
        ["Diagnosis", ["Black triangles, lower anterior teeth.", "Tooth wear, incisal edges UR1, UL1."]],
        ["Options and discussion", ["Composite bonding to reduce the black triangles: composite added to both sides of each tooth to keep proportions, with a small space left for cleaning.", "Composite to restore the UR1, UL1 incisal edges.", "Veneers and crowns not recommended as the teeth are healthy."]],
        ["Risks and advice", ["Local anaesthetic not usually needed.", "Composite can stain with tea and coffee; continue hygienist visits.", "Incisal edge composite more likely to chip than interdental composite; a chip would return the tooth to its present appearance and can be repaired."]],
        ["Treatment plan", ["- Home whitening first, for shade matching", "- Composite bonding lower anterior teeth about 2 weeks after whitening", "- Composite to UR1, UL1 incisal edges", "- Retainer scan and fixed retainers with Dr Okafor", "- Fee: £260 per tooth"]],
        ["Next steps", ["Written treatment plan and estimate to be sent."]]),
      flags: ["Medical history not taken.", "Soft tissue examination, oral cancer screen and BPE not recorded.", "Total cost not given (fee per tooth only); number of teeth not confirmed.", "Timing of the bonding against the March wedding not confirmed."],
      letter: L("", [thanks("cosmetic consultation"), ["What we found", "The dark triangles between your lower front teeth are called black triangles. Your lower front teeth are quite narrow near the gum, so when they straighten, a small space shows there. The edges of your two upper front teeth have some wear. Otherwise your teeth are healthy."],
        ["What we discussed", "We can close the black triangles by adding tooth-coloured composite to both sides of each tooth, so they stay in proportion, leaving a tiny space so you can still clean between them. We can also rebuild the worn edges of your upper front teeth. Veneers or crowns aren't needed, as your teeth are healthy.", "Composite can stain with tea and coffee, so please keep up your hygienist visits. The edges of the upper teeth are more likely to chip than the bonding between the lower teeth; if a piece chips, the tooth would look as it does now and it can be repaired."],
        ["The order of treatment", "Whitening first, so we can match the colour, then bonding about two weeks after you finish whitening. After that, Dr Okafor will scan for your retainers and fit fixed ones."], close],
        [{ option: "Composite bonding", items: [{ item: "Composite bonding, per tooth", fee: 260 }] }], 3),
      rating: { total: 69, scores: { rapport: 13, listening: 12, questions: 8, explaining: 13, coverage: 17, close: 6 },
        summary: "A patient-led consultation: you acknowledged the patient's frustration, explained black triangles and the bonding clearly, and set out the order of treatment. Medical history and soft tissue checks weren't done, the cost was per tooth only, and the March deadline wasn't confirmed.",
        comments: { rapport: "You acknowledged the frustration of a long treatment straight away.", listening: "You let the patient show what bothered them most and built the plan around it.", questions: "Few questions: no medical history, and the budget and number of teeth weren't explored.", explaining: "Clear plain-language explanations of black triangles, the bonding, staining and chipping.", coverage: "Medical history, soft tissues, oral cancer screen and BPE weren't covered.", close: "The next step was clear, but the timeline against the wedding wasn't confirmed." },
        strengths: [{ text: "You acknowledged how the patient felt about the long treatment before looking.", quote: "That's frustrating after so long." }, { text: "You let the patient lead on what bothered them most.", quote: "Can you show me what bothers you most?" }, { text: "You explained why veneers weren't the right option, which keeps the plan minimally invasive.", quote: "I wouldn't do veneers or crowns, these are healthy teeth." }],
        improvements: [{ theme: "medical history and examination", text: "No medical history was taken and the soft tissues, oral cancer screen and gums weren't examined before planning treatment.", try: "Before we plan anything, can I check your medical history and have a quick look at your gums and the rest of your mouth?", quote: "Let's have a look." }, { theme: "total cost", text: "Only the per-tooth fee was given, so the patient couldn't judge the total.", try: "For the six lower teeth and the two upper edges, that would be eight teeth at £260, so about £2,080. Would you like to start with the lower teeth?", quote: "It's two hundred and sixty pounds per tooth." }, { theme: "confirming the timeline", text: "The patient mentioned a March wedding, but the timeline wasn't checked against it.", try: "Whitening takes about two to three weeks, and bonding two weeks after, so we should be finished by early February. Does that work for you?", quote: "I have a wedding in March." }],
        highlight: { text: "Explaining why the black triangles appeared, in plain words, turned the patient's frustration into understanding.", quote: "when they straighten, a small space shows near the gum" },
        coverage: COV("Reason for attendance=covered;History of complaint=covered;Goals=covered;Medical history=not heard;Dental history=covered;Soft tissues and oral cancer screen=not heard;BPE=not heard;Teeth=covered;Photographs=covered;Diagnosis=covered;Options discussed=covered;Risks=covered;Costs=partly;Consent=not heard;Next steps=covered") } },
  ];
  const DEMO_PERIO = {
    // New patient with periodontitis (BPE 323/332): 4 to 6 mm pockets, LR6 missing.
    e02: () => perioChart(2602, { base: 2, spread: 0.35, molar: 0.45, bop: 0.35, missing: [46], cap: 6,
      deep: { 17: { b: [5, 3, 5], l: [5, 4, 6] }, 16: { b: [6, 4, 5], l: [5, 4, 5] }, 36: { b: [5, 4, 6], l: [6, 4, 5] }, 37: { b: [5, 3, 4], l: [5, 4, 5] }, 47: { b: [5, 4, 5], l: [4, 3, 5] } },
      rec: { 31: { b: [0, 1, 0], l: [0, 0, 0] }, 41: { b: [0, 1, 0], l: [0, 0, 0] } }, furc: { 36: "1" } }),
  };

  // ---------- public API ----------
  const isTest = () => typeof profile !== "undefined" && (profile.testProfile === true || (profile.testProfile !== false && /\bgazi\b/i.test(profile.name || "")));
  window.isTestProfile = isTest;
  let cache = null;
  function build() {
    if (cache) return cache;
    const tplName = (id) => (typeof getTpl === "function" ? getTpl(id).name : id);
    // Five demo sessions: recall, new patient, extraction, crown preparation and cosmetic consultation.
    // (The older demo sets above, EXAMS and TREAT, are kept in the file but no longer shown.)
    const all = DEMO5.map((s) => ({ ...s, at: when(s.days, s.at) }));
    cache = {
      sessions: all.map((s) => ({
        id: "demo-" + s.id, demo: true, type: "note", template: s.t, templateName: tplName(s.t), headline: s.head, text: s.text, fields: {}, flags: s.flags || [], transcript: s.transcript || "",
        ...(s.sop ? { alt: { mode: "sop", text: s.sop + "\n\n" + "" } } : {}),
        summary: s.letter, apptDate: s.at.slice(0, 10), createdAt: s.at, updatedAt: s.at, rating: ratingFor(s),
        ...(PERIO[s.id] ? { perio: PERIO[s.id]() } : DEMO_PERIO[s.id] ? { perio: DEMO_PERIO[s.id]() } : {}),
      })),
      ratings: all.map(ratingFor),
    };
    // the SOP versions end with their "SOPs cited" line, like a drafted SOP note
    cache.sessions.forEach((s) => { if (s.alt && window.sopFooter) s.alt.text = sopFooter(s.alt.text.trim()); });
    return cache;
  }
  window.demoSessions = () => (isTest() ? build().sessions : []);
  window.demoRatings = () => (isTest() ? build().ratings : []);
  window.demoRatingFor = (id) => { const s = build().sessions.find((x) => x.id === id); return s ? s.rating : null; };
})();
