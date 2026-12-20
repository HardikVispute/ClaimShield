import type { AuditedLineItem, AuditReport, LineStatus, SchemeType, StgDocumentCheck } from "@/types/audit";

export type Lang = "en" | "hi";

export const UI_COPY = {
  en: {
    navAudit: "Check Bill",
    navAi: "AI Help",
    navHospitals: "Hospitals",
    navRates: "Price Guide",
    navBills: "Vault",
    navProfile: "Medical ID",
    downloadOfficialPdf: "Download Official PDF",
    generatingPdf: "Preparing PDF...",
    myBills: "Saved bills",
    signIn: "Sign in",
    loading: "Loading...",
    uploadHeroBadge: "Hospital Bill & Claim Checker",
    uploadTitle: "Don't overpay your hospital bill",
    uploadSub:
      "Upload your hospital bill (PDF or photo). In seconds, see what's fair, what's overcharged, and how to get it reduced before you pay.",
    uploadBenefit1Title: "Catches extra & double charges",
    uploadBenefit1Desc:
      "Finds items billed twice, over government price caps, or supplies hospitals shouldn't charge separately.",
    uploadBenefit2Title: "Matches your health cover",
    uploadBenefit2Desc:
      "Checks fair prices for Private Insurance, Ayushman Bharat, or Govt (CGHS) using your daily room limit.",
    uploadBenefit3Title: "Gives you proof & exact words",
    uploadBenefit3Desc:
      "Download an official report PDF and copy a polite message to show at the hospital billing counter.",
    howItWorksTitle: "How ClaimShield works in 3 simple steps",
    howStep1Title: "1. Upload your bill",
    howStep1Desc:
      "Add a PDF, text file, or photo from the hospital billing counter.",
    howStep2Title: "2. Automatic fair-price check",
    howStep2Desc:
      "We compare every line against official price limits, free hospital supplies, and your room limit.",
    howStep3Title: "3. Show proof before paying",
    howStep3Desc:
      "Download the official report PDF or copy the ready message for the billing desk.",
    exploreTitle: "More tools inside ClaimShield",
    exploreHospitalsTitle: "Nearby Hospitals & Cost Map",
    exploreHospitalsDesc:
      "Tell us where it hurts, see the right doctor, and view real nearby hospitals with approx cost and directions.",
    exploreProfileTitle: "Personal Medical ID Card",
    exploreProfileDesc:
      "Save blood group, allergies, medicines, and insurance details once for emergencies and faster care.",
    exploreRatesTitle: "Fair Price Guide",
    exploreRatesDesc:
      "Check official implant price limits and see if a costlier room could cut your insurance claim.",
    exploreBillsTitle: "Bills & Health Files",
    exploreBillsDesc:
      "Keep all checked bills, lab reports, prescriptions, and policy papers ready to download anytime.",
    dropTitle: "Drop your hospital bill here",
    dropSub: "Supports PDF, text file, or photo",
    dropRelease: "Drop it here",
    dragToUploadHint: "Drag and drop your bill PDF or photo, or click to browse",
    fileReadyNote: "Bill attached — starting check...",
    allPapersReady: "All key papers are ready — your claim pack is complete.",
    openDisputeLetter: "Open formal letter",
    modifiedLabel: "modified",
    checkingBtn: "Checking your bill...",
    chooseFileBtn: "Choose file",
    orPaste: "Or paste bill items manually",
    pasteLabel: "Paste hospital bill lines",
    backToUpload: "Back to file upload",
    onePerLine: "One item per line with amount",
    checkBillBtn: "Check bill",
    coverage: "Coverage",
    roomLimit: "Daily room limit",
    noLimit: "No limit",
    perDay: "/ day",
    schemePrivate: "Private health insurance",
    schemePrivateShort: "Private insurance",
    schemePmjay: "Ayushman Bharat",
    schemeCghs: "Government (CGHS)",
    schemeCghsShort: "CGHS",
    reviewingTitle: "Reviewing your hospital bill",
    reviewingSub:
      "Comparing each charge against official limits and standard claim rules.",
    pastedLabel: "Pasted hospital bill",
    analysisSteps: [
      "Reading bill items and amounts",
      "Checking government price limits and fair hospital rates",
      "Scanning for duplicate and non-billable charges",
      "Preparing your savings report and dispute letter",
    ],
    checkAnother: "Check another bill",
    formalLetter: "Formal dispute letter",
    printPdf: "Print / Save PDF",
    chargesReviewed: "charges reviewed",
    updating: "Updating...",
    totalBilled: "Hospital charged you",
    fairEstimate: "Fair price to pay",
    potentialSavings: "You can save",
    ofBill: "of your bill",
    allFairNote: "Good news — every charge looks fair and within standard rates.",
    catCap: "Over govt price limit",
    catOverpriced: "Priced too high",
    catNonPayable: "Should not be billed",
    catDuplicate: "Charged twice",
    itemizedBreakdown: "Line-by-line bill check",
    issueFound: "problem found",
    issuesFound: "problems found",
    ruleDetails: "See official rule",
    hideRule: "Hide rule",
    basis: "Official rule:",
    papersTitle: "Papers needed for insurance",
    papersSub:
      "Tick the papers you already have to watch your approval chance go up.",
    approvalChance: "Claim approval chance",
    ready: "Ready",
    whatToDoNext: "Simple next steps",
    messageForDesk: "Ready message for the billing counter",
    copy: "Copy",
    copied: "Copied",
    letterChrome: "Formal dispute & claim appeal letter",
    letterTitle: "Hospital Billing Dispute & Insurance Claim Submission",
    reference: "Reference:",
    hospital: "Hospital",
    treatment: "Treatment",
    coverageBasis: "Coverage basis",
    billSummary: "Bill summary",
    claimReadiness: "Claim readiness",
    estimatedApproval: "Estimated approval chance:",
    billed: "Billed",
    fair: "Fair",
    disputed: "Disputed",
    disputedItemsHeading: "Disputed line items and governing rules",
    itemCol: "Item",
    ruleBasisCol: "Rule basis",
    supportingRecords: "Supporting medical records",
    attached: "Attached",
    pending: "Pending",
    savedBillsTitle: "Saved bills",
    savedBillsSub:
      "Reopen any checked bill to review savings, attached papers, or chat history.",
    noSavedBills: "No saved bills yet.",
    checkFirstBill: "Check your first bill",
    checkNewBill: "Check a new bill",
    savedSingular: "saved bill",
    savedPlural: "saved bills",
    save: "Save",
    profileTitle: "Your profile",
    createProfileTitle: "Create profile",
    signInTab: "Sign in",
    createTab: "Create profile",
    fullName: "Full name",
    email: "Email",
    password: "Password",
    insurerLabel: "Insurance company (optional)",
    insurerEditLabel: "Insurance company",
    optional: "Optional",
    defaultCoverage: "Default coverage",
    preferredLang: "Preferred language",
    pleaseWait: "Please wait...",
    saving: "Saving...",
    saveChanges: "Save changes",
    profileUpdated: "Profile updated.",
    signOut: "Sign out",
    close: "Close",
  },
  hi: {
    navAudit: "बिल जांचें",
    navAi: "कवच AI",
    navHospitals: "अस्पताल",
    navRates: "कीमत गाइड",
    navBills: "वॉल्ट",
    navProfile: "मेडिकल कार्ड",
    downloadOfficialPdf: "आधिकारिक PDF डाउनलोड करें",
    generatingPdf: "PDF बन रही है...",
    myBills: "मेरे बिल",
    signIn: "साइन इन",
    loading: "लोड हो रहा है...",
    uploadHeroBadge: "अस्पताल बिल और बीमा जांच",
    uploadTitle: "अस्पताल का ज़्यादा बिल न भरें",
    uploadSub:
      "अपना अस्पताल बिल (PDF या फ़ोटो) अपलोड करें। कुछ ही सेकंड में जानें कि कौन सा खर्च सही है, कहाँ ज़्यादा पैसा लगा, और भुगतान से पहले बिल कैसे कम करवाएं।",
    uploadBenefit1Title: "अतिरिक्त और दोहरे चार्ज पकड़ता है",
    uploadBenefit1Desc:
      "दो बार जोड़े गए खर्च, सरकारी सीमा से ज़्यादा कीमत और अलग से न ली जाने वाली सामग्री तुरंत दिखाता है।",
    uploadBenefit2Title: "आपकी बीमा योजना के अनुसार",
    uploadBenefit2Desc:
      "प्राइवेट बीमा, आयुष्मान भारत या CGHS और आपके दैनिक कमरा किराया सीमा के हिसाब से सही तुलना।",
    uploadBenefit3Title: "सबूत और तैयार संदेश देता है",
    uploadBenefit3Desc:
      "आधिकारिक PDF रिपोर्ट डाउनलोड करें और बिलिंग काउंटर पर दिखाने के लिए तैयार संदेश कॉपी करें।",
    howItWorksTitle: "ClaimShield 3 आसान कदमों में काम करता है",
    howStep1Title: "1. अपना बिल अपलोड करें",
    howStep1Desc:
      "अस्पताल काउंटर से मिला PDF, टेक्स्ट फ़ाइल या साफ़ फ़ोटो जोड़ें।",
    howStep2Title: "2. हर खर्च की अपने-आप जांच",
    howStep2Desc:
      "हम हर लाइन की तुलना सरकारी कीमत सीमा, मुफ़्त अस्पताल सामग्री और आपकी कमरा सीमा से करते हैं।",
    howStep3Title: "3. भुगतान से पहले सबूत दिखाएं",
    howStep3Desc:
      "आधिकारिक रिपोर्ट PDF डाउनलोड करें या बिलिंग डेस्क को देने वाला संदेश कॉपी करें।",
    exploreTitle: "ClaimShield के बाकी उपयोगी टूल",
    exploreHospitalsTitle: "नजदीकी अस्पताल और खर्च नक्शा",
    exploreHospitalsDesc:
      "कहाँ दर्द है बताएं, सही डॉक्टर जानें और असली नजदीकी अस्पताल, अनुमानित खर्च व रास्ता देखें।",
    exploreProfileTitle: "मेरा मेडिकल ID कार्ड",
    exploreProfileDesc:
      "ब्लड ग्रुप, एलर्जी, दवाएं और बीमा जानकारी एक बार सहेजें ताकि आपात स्थिति में तुरंत मदद मिले।",
    exploreRatesTitle: "सही कीमत गाइड",
    exploreRatesDesc:
      "इम्प्लांट की सरकारी कीमत सीमा जानें और जांचें कि महंगा कमरा बीमा कटौती तो नहीं करेगा।",
    exploreBillsTitle: "बिल और मेडिकल कागज़",
    exploreBillsDesc:
      "सभी जांचे गए बिल, जांच रिपोर्ट, पर्चे और पॉलिसी कागज़ कभी भी डाउनलोड करें।",
    dropTitle: "अस्पताल का बिल यहाँ डालें",
    dropSub: "PDF, टेक्स्ट फ़ाइल या फ़ोटो समर्थित",
    dropRelease: "यहाँ छोड़ें",
    dragToUploadHint: "बिल PDF या फ़ोटो खींचकर छोड़ें, या चुनने के लिए क्लिक करें",
    fileReadyNote: "बिल जुड़ गया — जांच शुरू हो रही है...",
    allPapersReady: "सभी ज़रूरी कागजात तैयार हैं — आपका क्लेम पैक जमा करने के लिए तैयार है।",
    openDisputeLetter: "औपचारिक पत्र खोलें",
    modifiedLabel: "संशोधित",
    checkingBtn: "बिल की जांच हो रही है...",
    chooseFileBtn: "फ़ाइल चुनें",
    orPaste: "या बिल की जानकारी खुद पेस्ट करें",
    pasteLabel: "अस्पताल बिल की पंक्तियाँ पेस्ट करें",
    backToUpload: "फ़ाइल अपलोड पर वापस जाएं",
    onePerLine: "हर पंक्ति में एक मद और उसकी राशि लिखें",
    checkBillBtn: "बिल जांचें",
    coverage: "बीमा योजना",
    roomLimit: "दैनिक कमरा सीमा",
    noLimit: "कोई सीमा नहीं",
    perDay: "/ दिन",
    schemePrivate: "प्राइवेट स्वास्थ्य बीमा",
    schemePrivateShort: "प्राइवेट बीमा",
    schemePmjay: "आयुष्मान भारत",
    schemeCghs: "सरकारी (CGHS)",
    schemeCghsShort: "CGHS",
    reviewingTitle: "आपके अस्पताल बिल की जांच हो रही है",
    reviewingSub:
      "हर शुल्क की तुलना सरकारी कीमत सीमा और मानक बीमा नियमों से की जा रही है।",
    pastedLabel: "पेस्ट किया गया अस्पताल बिल",
    analysisSteps: [
      "बिल की मदें और राशियाँ पढ़ी जा रही हैं",
      "सरकारी मूल्य सीमा और उचित अस्पताल दरें जांची जा रही हैं",
      "दोहरे और अमान्य शुल्कों की पहचान की जा रही है",
      "आपकी बचत रिपोर्ट और विवाद पत्र तैयार किया जा रहा है",
    ],
    checkAnother: "दूसरा बिल जांचें",
    formalLetter: "औपचारिक विवाद पत्र",
    printPdf: "प्रिंट / PDF सेव करें",
    chargesReviewed: "मदों की जांच हुई",
    updating: "अपडेट हो रहा है...",
    totalBilled: "अस्पताल ने कुल बिल दिया",
    fairEstimate: "उचित बिल राशि",
    potentialSavings: "आप बचा सकते हैं",
    ofBill: "कुल बिल का",
    allFairNote: "अच्छी खबर — सभी शुल्क सही और सामान्य दरों के भीतर हैं।",
    catCap: "सरकारी कीमत से ज़्यादा",
    catOverpriced: "ज़्यादा कीमत लगाई गई",
    catNonPayable: "अलग से नहीं लेना चाहिए",
    catDuplicate: "दो बार जोड़ा गया",
    itemizedBreakdown: "हर खर्च की आसान जांच",
    issueFound: "गड़बड़ी मिली",
    issuesFound: "गड़बड़ियाँ मिलीं",
    ruleDetails: "सरकारी नियम देखें",
    hideRule: "नियम छिपाएं",
    basis: "सरकारी नियम:",
    papersTitle: "बीमा के लिए ज़रूरी कागज़",
    papersSub:
      "जो कागज़ आपके पास हैं उन पर टिक करें और देखें कि क्लेम पास होने के चांस कैसे बढ़ते हैं।",
    approvalChance: "क्लेम पास होने के चांस",
    ready: "तैयार",
    whatToDoNext: "आगे के आसान कदम",
    messageForDesk: "बिलिंग काउंटर पर दिखाने वाला संदेश",
    copy: "कॉपी करें",
    copied: "कॉपी हुआ",
    letterChrome: "औपचारिक बिल विवाद एवं क्लेम अपील पत्र",
    letterTitle: "अस्पताल बिल विवाद एवं बीमा क्लेम आवेदन",
    reference: "संदर्भ:",
    hospital: "अस्पताल",
    treatment: "उपचार",
    coverageBasis: "बीमा योजना आधार",
    billSummary: "बिल सारांश",
    claimReadiness: "क्लेम तैयारी",
    estimatedApproval: "अनुमानित क्लेम पास संभावना:",
    billed: "बिल राशि",
    fair: "उचित राशि",
    disputed: "विवादित राशि",
    disputedItemsHeading: "विवादित मदें और लागू नियम",
    itemCol: "मद",
    ruleBasisCol: "लागू नियम",
    supportingRecords: "सहायक मेडिकल दस्तावेज़",
    attached: "संलग्न",
    pending: "बाकी",
    savedBillsTitle: "सहेजे गए बिल",
    savedBillsSub:
      "बचत, संलग्न कागजात या पिछली चैट देखने के लिए किसी भी बिल को दोबारा खोलें।",
    noSavedBills: "अभी कोई सहेजा गया बिल नहीं है।",
    checkFirstBill: "अपना पहला बिल जांचें",
    checkNewBill: "नया बिल जांचें",
    savedSingular: "सहेजा गया बिल",
    savedPlural: "सहेजे गए बिल",
    save: "बचत",
    profileTitle: "आपकी प्रोफ़ाइल",
    createProfileTitle: "प्रोफ़ाइल बनाएं",
    signInTab: "साइन इन",
    createTab: "प्रोफ़ाइल बनाएं",
    fullName: "पूरा नाम",
    email: "ईमेल",
    password: "पासवर्ड",
    insurerLabel: "बीमा कंपनी (वैकल्पिक)",
    insurerEditLabel: "बीमा कंपनी",
    optional: "वैकल्पिक",
    defaultCoverage: "डिफ़ॉल्ट बीमा योजना",
    preferredLang: "पसंदीदा भाषा",
    pleaseWait: "कृपया प्रतीक्षा करें...",
    saving: "सहेजा जा रहा है...",
    saveChanges: "बदलाव सहेजें",
    profileUpdated: "प्रोफ़ाइल अपडेट हो गई।",
    signOut: "साइन आउट",
    close: "बंद करें",
  },
} as const;

export const PLAIN_STATUS_COPY: Record<
  Lang,
  Record<LineStatus, { label: string; tone: string }>
> = {
  en: {
    CAP_BREACH: { label: "Over govt limit", tone: "text-red-700" },
    IRDAI_NON_PAYABLE: { label: "Should not be billed", tone: "text-red-700" },
    DUPLICATE: { label: "Charged twice", tone: "text-red-700" },
    OVERCHARGED: { label: "Priced too high", tone: "text-amber-700" },
    FAIR: { label: "Looks fair", tone: "text-emerald-700" },
  },
  hi: {
    CAP_BREACH: { label: "सरकारी सीमा से ज़्यादा", tone: "text-red-700" },
    IRDAI_NON_PAYABLE: { label: "अलग से न जोड़ें", tone: "text-red-700" },
    DUPLICATE: { label: "दो बार चार्ज", tone: "text-red-700" },
    OVERCHARGED: { label: "ज़्यादा कीमत", tone: "text-amber-700" },
    FAIR: { label: "सही कीमत", tone: "text-emerald-700" },
  },
};

export function schemeLabel(scheme: SchemeType, lang: Lang): string {
  const c = UI_COPY[lang];
  if (scheme === "PM_JAY") return c.schemePmjay;
  if (scheme === "CGHS") return c.schemeCghsShort;
  return c.schemePrivateShort;
}

export function localizeProcedure(report: AuditReport, lang: Lang): string {
  if (lang === "en") return report.procedure_name;
  if (report.procedure_name_hi) return report.procedure_name_hi;
  const p = report.procedure_name.toLowerCase();
  if (p.includes("angioplasty")) return "कोरोनरी एंजियोप्लास्टी (सिंगल स्टेंट)";
  if (p.includes("dengue")) return "डेंगू बुखार — आईसीयू और वार्ड देखभाल";
  if (p.includes("appendix")) return "लैप्रोस्कोपिक अपेंडिक्स सर्जरी";
  return report.procedure_name;
}

export function localizeExplanation(item: AuditedLineItem, lang: Lang): string {
  if (lang === "en") return item.explanation;
  if (item.explanation_hi) return item.explanation_hi;
  if (item.status === "DUPLICATE") {
    return "यह एक ही सेवा एक ही तारीख को दो बार बिल में जोड़ी गई है।";
  }
  if (item.status === "CAP_BREACH") {
    return `इस वस्तु की सरकारी अधिकतम कीमत ₹${Math.round(item.fair_amount).toLocaleString("en-IN")} तय है।`;
  }
  if (item.status === "IRDAI_NON_PAYABLE") {
    return "सामान्य आपूर्ति और एडमिन शुल्क अलग से नहीं जोड़े जा सकते।";
  }
  if (item.status === "OVERCHARGED") {
    return `मानक दरों के अनुसार इसकी उचित कीमत लगभग ₹${Math.round(item.fair_amount).toLocaleString("en-IN")} होनी चाहिए।`;
  }
  return "सामान्य मानक दर के भीतर है।";
}

export function localizeDocName(doc: StgDocumentCheck, lang: Lang): string {
  if (lang === "en") return doc.document_name;
  return doc.document_name_hi || doc.document_name;
}

export function localizeDocReason(doc: StgDocumentCheck, lang: Lang): string {
  if (lang === "en") return doc.reason;
  return doc.reason_hi || doc.reason;
}
