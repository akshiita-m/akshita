// Plant Doctor AR: stage logic.
// Each run picks random soil readings, so a replay gives students new values to reason about.
// All words shown to students live in TEXT (English, Hindi, Punjabi). The 3D label shows numbers only,
// because A-Frame's built-in font has no Hindi or Punjabi letters.

const DRY_BELOW = 35; // soil moisture % below this counts as dry

// Where things sit on the farm photo (card units, see index.html).
const SICK_AT = "-0.02 -0.03";       // the sick plant
const ROBOT_START = "0.1 -0.61 0";   // bottom of the furrow
const ROBOT_STOP = "0.14 -0.05 0";   // in the furrow, beside the sick plant

// Google Sheet that collects answers. Set in config.js; empty means answers stay on the phone only.
const SHEET_URL = (window.PLANT_DOCTOR_SHEET_URL || "").trim();
// Optional class or school code from the link, e.g. .../plant-doctor/?class=GSSS-Mohali-7B
const CLASS_CODE = new URLSearchParams(location.search).get("class") || "";

const $ = (id) => document.getElementById(id);
const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};

let readings = null; // { moisture, ph, dry, other }
let stage = 0;
let lang = store.get("plantDoctorLang2", "en");
if (!["en", "hi", "pa"].includes(lang)) lang = "en";
let firstTry = [];      // per stage of this run: was the first answer right?
let firstMistake = [];  // per stage of this run: index of the first wrong option chosen, if any
let runId = "";
let shownAt = 0;        // when the current question appeared, to time answers

// ---------- What each wrong answer tells us ----------
// One entry per option, in the same order as the options in TEXT. null = the correct answer.
// The code and label go to the results sheet so a teacher or researcher can count misunderstandings.
const MISTAKES = [
  [["whole-field", "Treats one plant's problem as the whole field's"], null, ["one-cause", "Thinks yellow leaves can only mean disease (one symptom, one cause)"]],
  [["first-reading", "Trusts the first reading without checking"], ["average", "Averages a faulty reading instead of re-measuring"], null],
  [["by-symptom", "Decides by leaf colour instead of the moisture sensor"], null, ["wrong-sensor", "Uses pH to decide about water"], ["droop-thirst", "Assumes drooping always means thirst"]],
  [null, ["overwater", "Would water soil that is already wet"], ["drop-robot", "Gives up on the robot instead of improving its rule"]],
  [["droop-thirst", "Assumes drooping always means thirst"], null, ["wet-healthy", "Thinks wet soil means the plant is healthy"]],
];

// ---------- Words (English, Hindi, Punjabi) ----------
// Functions receive the readings r = { moisture, ph, dry, other } so sentences can include the numbers.
// hints: one per option, shown when that wrong option is picked (null for the right one).
// It points at the clue the student missed, without giving the answer away.

const TEXT = {
  en: {
    appName: "Plant Doctor",
    tagline: "Science on Wheels · Farm robot activity",
    howTo: "Before you start",
    foot: "Runs in the phone's browser. No app to install.",
    resultsLink: "Results on this phone (for teachers)",
    step: "Step",
    dryTag: "DRY", wetTag: "WET",
    phTags: ["ACIDIC", "NEUTRAL", "BASIC"],
    introText: "Meet Doc, a farm robot. Doc looks after a soybean field. At each step, Doc asks you what to do before it acts.",
    step1: "Put the printed farm photo on a table.",
    step2: "Press Start and allow the camera.",
    step3: "Point the camera at the photo.",
    start: "Start",
    scanHint: "Point the camera at the farm photo",
    moisture: "Soil moisture",
    ph: "Soil pH",
    next: "Next",
    tryAgain: (r) => `Try again with ${r.dry ? "wet" : "dry"} soil`,
    notQuite: "Not quite.",
    soundOn: "Sound on", soundOff: "Sound off",
    voiceOn: "Doc reads aloud", voiceOff: "Reading aloud is off",
    noVoice: "This phone has no voice for this language, so Doc can't read aloud.",
    tapToHear: "Tap the bubble to hear it again",
    finish: "See summary",
    summaryTitle: "Run summary",
    firstTry: "Correct on first try",
    score: (n, total) => `${n} / ${total}`,
    outcome: (r) => r.dry
      ? "Result: the sick plant was watered and stands up again."
      : "Result: the sick plant is flagged for the farmer to inspect.",
    ideasTitle: "What you did",
    idea1: "Noticed what was different about one plant",
    idea2: "Measured the soil, and checked again when readings disagreed",
    idea3: "Decided with a rule, then made the rule better",
    thinkTitle: "Something to think about",
    explainTitle: "In your own words",
    explainQ: "Explain to a friend: how does Doc decide whether to water a plant or put a flag?",
    explainHint: "There is no wrong answer. Write or speak in any language, or skip.",
    beforeTitle: "Before we start",
    beforeQ: "Before you meet Doc: how do you think a farm robot could decide whether to water a plant or put a flag for the farmer?",
    beforeHint: "Just guess. There is no wrong answer. Write or speak in any language, or skip.",
    beforePlaceholder: "I think...",
    beforeSave: "Save and start",
    micStart: "Speak", micStop: "Stop",
    offlineReady: "Saved on this phone: works without internet now.",
    explainPlaceholder: "Doc decides by...",
    explainSave: "Save and see summary",
    explainSkip: "Skip",
    stages: [
      {
        name: "Notice",
        title: "Doc spots a drooping plant",
        text: () => "Doc drives along the crop row. Its camera notices one plant with drooping, yellow leaves. The plants next to it look healthy.",
        question: () => "What does this tell me?",
        options: ["The whole field is dry, so water every plant", "This plant or its soil is different, since its neighbours are fine", "It is sick, because yellow leaves always mean disease"],
        hints: ["Look at the plants next to it. If the whole field were dry, would they look healthy?", null, "Leaves can turn yellow for more than one reason, like too little water. Can I be sure without checking?"],
        explain: () => "Right. Its neighbours look fine, so the problem is only at this plant. Yellow leaves can also come from thirst, so Doc should test the soil right here.",
      },
      {
        name: "Gather information",
        title: "Doc tests the soil",
        text: () => "Doc pushes its probe into the soil next to the plant and reads two sensors: moisture (how much water) and pH.",
        question: (r) => `My probe reads ${r.moisture}% moisture. A second reading 10 cm away says ${r.other}%. What should I do?`,
        options: ["Trust the first reading, because it came first", "Use the average of the two readings", "Take a third reading before deciding"],
        hints: ["Coming first doesn't make a reading right. What if the probe hit a stone?", "One of these readings may be wrong. If you average a wrong number with a right one, is the answer right?", null],
        explain: (r) => `Right. When two readings disagree, one may be wrong, for example if the probe hit a stone or a puddle. An average would hide the problem. The third reading is also about ${r.moisture}%, so Doc uses ${r.moisture}%.`,
      },
      {
        name: "Predict",
        title: "What should Doc do?",
        text: (r) => `The plant is drooping. Soil moisture is ${r.moisture}% (below ${DRY_BELOW}% counts as dry).`,
        question: () => "How should I decide what to do with this plant?",
        options: ["Water it if the leaves are yellow, otherwise do nothing", `Compare moisture with the ${DRY_BELOW}% line: water if below, flag if above`, "Water it if the pH is low, flag it if the pH is high", "Always water it, because drooping means thirst"],
        hints: ["Leaf colour doesn't tell me how wet the soil is. Which reading tells me if the plant needs water?", null, "pH tells me how acidic the soil is, not how much water it has. Which reading is about water?", "If the soil is already wet, will more water help? A plant can droop for other reasons too."],
        explain: (r) => `Right. Doc compares ${r.moisture}% with ${DRY_BELOW}%. ` + (r.dry
          ? "It is below the line, so Doc will water the plant. Watch what it does next."
          : "It is above the line, so Doc will flag the plant for the farmer. Watch what it does next."),
      },
      {
        name: "See the decision",
        title: "Doc follows its rules",
        text: (r) => r.dry
          ? `Rule: IF moisture is below ${DRY_BELOW}%, THEN water the plant. Moisture is ${r.moisture}%, so Doc waters it and saves the reading.`
          : `Rule: IF the soil is wet AND the plant droops, THEN flag it for the farmer. Moisture is ${r.moisture}%, so Doc places a flag and saves the reading.`,
        question: () => "The farmer says many plants I flagged were fine by evening. On hot afternoons, plants often droop for a few hours and then recover. Which change to my rule is best?",
        options: ["Recheck flagged plants next morning; flag only those still drooping", "Water every drooping plant instead of flagging it", "Stop flagging plants; the farmer can walk the field"],
        hints: [null, "Some flagged plants are in wet soil. What happens to roots if I water soil that is already wet?", "Then the farmer has to check every plant alone. How can I keep helping but make fewer mistakes?"],
        explain: () => "Right. A morning recheck filters out plants that only drooped in the afternoon heat, so the farmer gets fewer false alarms. Watering wet soil would harm the roots, and dropping flags throws away Doc's help.",
      },
      {
        name: "Apply it elsewhere",
        title: "A new field",
        text: () => "Use what you learned in a new situation.",
        question: () => "In another field, the soil moisture is 70% and three plants side by side are drooping. What should I do?",
        options: ["Water all three, since many plants are thirsty", "Flag them; sick plants close together may mean a spreading disease", "Do nothing; wet soil means the plants are fine"],
        hints: ["The moisture is 70%, far above the 35% line. Are these plants really thirsty?", null, "The plants are drooping even though the soil is wet. What else could make them droop?"],
        explain: () => "Right. Wet soil rules out thirst, and several drooping plants side by side can mean a disease is spreading, so the farmer should check soon.",
      },
    ],
  },

  // Hindi: plain spoken Hindi for Class 6 to 8, using NCERT science words (अम्लीय, उदासीन, क्षारकीय).
  hi: {
    appName: "प्लांट डॉक्टर",
    tagline: "साइंस ऑन व्हील्स · खेत के रोबोट की गतिविधि",
    howTo: "शुरू करने से पहले",
    foot: "यह फ़ोन के ब्राउज़र में चलता है। कोई ऐप डाउनलोड नहीं करना है।",
    resultsLink: "इस फ़ोन के नतीजे (शिक्षकों के लिए)",
    step: "कदम",
    dryTag: "सूखी", wetTag: "गीली",
    phTags: ["अम्लीय", "उदासीन", "क्षारकीय"],
    introText: "यह डॉक है, खेत में काम करने वाला रोबोट। डॉक सोयाबीन के खेत की देखभाल करता है। हर कदम पर, कुछ भी करने से पहले डॉक तुमसे पूछेगा कि उसे क्या करना चाहिए।",
    step1: "खेत की छपी हुई फ़ोटो मेज़ पर रखो।",
    step2: "‘शुरू करो’ दबाओ और कैमरा चलाने की अनुमति दो।",
    step3: "फ़ोन का कैमरा फ़ोटो की तरफ़ करो।",
    start: "शुरू करो",
    scanHint: "कैमरा खेत की फ़ोटो की तरफ़ करो",
    moisture: "मिट्टी में नमी",
    ph: "मिट्टी का pH",
    next: "आगे बढ़ो",
    tryAgain: (r) => `अब ${r.dry ? "गीली" : "सूखी"} मिट्टी के साथ फिर से खेलो`,
    notQuite: "हम्म, यह पूरी तरह सही नहीं है।",
    soundOn: "आवाज़ चालू", soundOff: "आवाज़ बंद",
    voiceOn: "डॉक बोलकर सुनाएगा", voiceOff: "बोलकर सुनाना बंद है",
    noVoice: "इस फ़ोन में हिंदी की आवाज़ नहीं है, इसलिए डॉक बोलकर नहीं सुना सकता।",
    tapToHear: "दोबारा सुनने के लिए बुलबुले को छुओ",
    finish: "नतीजा देखो",
    summaryTitle: "तुम्हारा नतीजा",
    firstTry: "पहली बार में सही जवाब",
    score: (n, total) => `${n} / ${total}`,
    outcome: (r) => r.dry
      ? "बीमार पौधे को पानी मिला और वह फिर से सीधा खड़ा हो गया।"
      : "बीमार पौधे पर झंडा लगा है, ताकि किसान आकर उसे देखे।",
    ideasTitle: "तुमने क्या-क्या किया",
    idea1: "देखा कि एक पौधा बाकी पौधों से अलग क्यों है",
    idea2: "मिट्टी को नापा, और नाप अलग आने पर दोबारा जाँचा",
    idea3: "एक नियम से फ़ैसला किया, फिर नियम को और अच्छा बनाया",
    thinkTitle: "इन बातों पर फिर से सोचो",
    explainTitle: "अपने शब्दों में",
    explainQ: "किसी दोस्त को समझाओ: डॉक कैसे तय करता है कि पौधे को पानी देना है या झंडा लगाना है?",
    explainHint: "इसका कोई गलत जवाब नहीं है। किसी भी भाषा में लिखो या बोलो, या छोड़ दो।",
    beforeTitle: "शुरू करने से पहले",
    beforeQ: "डॉक से मिलने से पहले: तुम्हें क्या लगता है, खेत का रोबोट कैसे तय करेगा कि पौधे को पानी देना है या किसान के लिए झंडा लगाना है?",
    beforeHint: "बस अंदाज़ा लगाओ। इसका कोई गलत जवाब नहीं है। किसी भी भाषा में लिखो या बोलो, या छोड़ दो।",
    beforePlaceholder: "मुझे लगता है...",
    beforeSave: "सेव करो और शुरू करो",
    micStart: "बोलो", micStop: "रुको",
    offlineReady: "इस फ़ोन में सेव है: अब बिना इंटरनेट के भी चलेगा।",
    explainPlaceholder: "डॉक तय करता है...",
    explainSave: "सेव करो और नतीजा देखो",
    explainSkip: "छोड़ो",
    stages: [
      {
        name: "ध्यान से देखो",
        title: "डॉक को एक मुरझाया पौधा दिखा",
        text: () => "डॉक फ़सल की लाइन के साथ-साथ चलता है। उसके कैमरे को एक पौधा दिखता है जिसकी पत्तियाँ पीली हैं और नीचे झुकी हुई हैं। उसके आसपास के पौधे ठीक दिख रहे हैं।",
        question: () => "इससे मुझे क्या पता चलता है?",
        options: ["पूरा खेत सूखा है, इसलिए सारे पौधों को पानी दो", "गड़बड़ सिर्फ़ इस पौधे में या इसकी मिट्टी में है, क्योंकि आसपास के पौधे ठीक हैं", "यह पौधा बीमार है, क्योंकि पीली पत्तियों का मतलब हमेशा बीमारी होता है"],
        hints: ["आसपास के पौधों को देखो। अगर पूरा खेत सूखा होता, तो क्या वे ठीक दिखते?", null, "पत्तियाँ कई वजहों से पीली हो सकती हैं, जैसे पानी की कमी से। बिना जाँचे मैं पक्का कैसे कहूँ?"],
        explain: () => "सही! आसपास के पौधे ठीक हैं, तो गड़बड़ सिर्फ़ इसी जगह पर है। पत्तियाँ पानी की कमी से भी पीली हो सकती हैं, इसलिए पहले यहीं की मिट्टी जाँचनी होगी।",
      },
      {
        name: "जानकारी जुटाओ",
        title: "डॉक मिट्टी जाँचता है",
        text: () => "डॉक पौधे के पास मिट्टी में अपनी सेंसर वाली छड़ (प्रोब) डालता है। यह दो चीज़ें नापती है: मिट्टी में कितना पानी है (नमी), और pH।",
        question: (r) => `मेरी छड़ ने नमी ${r.moisture}% बताई। 10 सेंटीमीटर दूर दूसरी बार नापने पर ${r.other}% आया। अब मैं क्या करूँ?`,
        options: ["पहला नाप सही मानो, क्योंकि वह पहले आया", "दोनों नापों का औसत निकाल लो", "फ़ैसला करने से पहले तीसरी बार नापो"],
        hints: ["पहले आने से कोई नाप सही नहीं हो जाता। अगर छड़ किसी पत्थर से टकरा गई हो तो?", "इनमें से एक नाप गलत हो सकता है। गलत और सही नंबर का औसत क्या सही होगा?", null],
        explain: (r) => `सही! जब दो नाप बहुत अलग हों, तो उनमें से एक गलत हो सकता है, जैसे छड़ किसी पत्थर या पानी से टकरा गई हो। औसत निकालने से यह गलती छिप जाती। तीसरी बार भी लगभग ${r.moisture}% आया, तो डॉक ${r.moisture}% ही मानेगा।`,
      },
      {
        name: "सोचो और बताओ",
        title: "डॉक को क्या करना चाहिए?",
        text: (r) => `पौधा मुरझाया हुआ है। मिट्टी में नमी ${r.moisture}% है। (${DRY_BELOW}% से कम नमी का मतलब है मिट्टी सूखी है।)`,
        question: () => "मैं कैसे तय करूँ कि इस पौधे के लिए क्या करना है?",
        options: ["पत्तियाँ पीली हैं तो पानी दो, नहीं तो कुछ मत करो", `नमी को ${DRY_BELOW}% से मिलाओ: कम हो तो पानी दो, ज़्यादा हो तो झंडा लगाओ`, "pH कम है तो पानी दो, pH ज़्यादा है तो झंडा लगाओ", "हमेशा पानी दो, क्योंकि मुरझाने का मतलब है प्यास"],
        hints: ["पत्तियों के रंग से यह पता नहीं चलता कि मिट्टी कितनी गीली है। कौन-सा नाप बताता है कि पौधे को पानी चाहिए?", null, "pH बताता है कि मिट्टी कितनी अम्लीय है, यह नहीं कि उसमें कितना पानी है। पानी के बारे में कौन-सा नाप बताता है?", "अगर मिट्टी पहले से गीली हो, तो क्या और पानी देने से मदद मिलेगी? पौधा किसी और वजह से भी मुरझा सकता है।"],
        explain: (r) => `सही! डॉक ${r.moisture}% को ${DRY_BELOW}% से मिलाता है। ` + (r.dry
          ? "नमी कम है, इसलिए डॉक पौधे को पानी देगा। देखो अब वह क्या करता है।"
          : "नमी ज़्यादा है, इसलिए डॉक किसान के लिए झंडा लगाएगा। देखो अब वह क्या करता है।"),
      },
      {
        name: "फ़ैसला देखो",
        title: "डॉक अपना नियम मानता है",
        text: (r) => r.dry
          ? `नियम: अगर नमी ${DRY_BELOW}% से कम है, तो पौधे को पानी दो। नमी ${r.moisture}% है, इसलिए डॉक पानी देता है और यह नाप याद रखता है।`
          : `नियम: अगर मिट्टी गीली है फिर भी पौधा मुरझाया है, तो किसान के लिए झंडा लगाओ। नमी ${r.moisture}% है, इसलिए डॉक झंडा लगाता है और यह नाप याद रखता है।`,
        question: () => "किसान ने बताया कि जिन पौधों पर मैंने झंडा लगाया था, उनमें से कई शाम तक अपने आप ठीक हो गए। तेज़ गर्मी वाली दोपहर में पौधे कुछ घंटों के लिए झुक जाते हैं, फिर ठीक हो जाते हैं। मुझे अपना नियम कैसे बदलना चाहिए?",
        options: ["अगली सुबह फिर से देखो, और झंडा सिर्फ़ उन पौधों पर लगाओ जो तब भी झुके हों", "झंडा लगाने के बजाय हर मुरझाए पौधे को पानी दो", "झंडे लगाना बंद कर दो, किसान खुद पूरा खेत देख लेगा"],
        hints: [null, "कुछ झंडे वाले पौधों की मिट्टी पहले से गीली है। गीली मिट्टी में और पानी देने से जड़ों का क्या होगा?", "फिर किसान को हर पौधा खुद देखना पड़ेगा। मैं मदद भी करता रहूँ और गलतियाँ भी कम करूँ, ऐसा कैसे हो?"],
        explain: () => "सही! सुबह दोबारा देखने से वे पौधे छँट जाते हैं जो सिर्फ़ दोपहर की गर्मी से झुके थे। इससे किसान को बेकार में खेत नहीं जाना पड़ेगा। गीली मिट्टी में और पानी देने से जड़ें खराब हो सकती हैं, और झंडे बंद करने से डॉक किसान की मदद नहीं कर पाएगा।",
      },
      {
        name: "नई जगह पर सोचो",
        title: "एक नया खेत",
        text: () => "जो सीखा, उसे एक नई जगह पर आज़माओ।",
        question: () => "दूसरे खेत में मिट्टी की नमी 70% है, और पास-पास लगे तीन पौधे मुरझाए हुए हैं। मुझे क्या करना चाहिए?",
        options: ["तीनों को पानी दो, क्योंकि ये प्यासे हैं", "झंडा लगाओ, क्योंकि पास-पास के कई पौधे बीमार हों तो बीमारी फैल रही हो सकती है", "कुछ मत करो, गीली मिट्टी का मतलब है पौधे ठीक हैं"],
        hints: ["नमी 70% है, जो 35% से बहुत ज़्यादा है। क्या ये पौधे सच में प्यासे हैं?", null, "मिट्टी गीली है, फिर भी पौधे मुरझा रहे हैं। उन्हें और क्या परेशानी हो सकती है?"],
        explain: () => "सही! मिट्टी गीली है, तो पौधे प्यासे नहीं हैं। पास-पास कई पौधे मुरझाए हों तो कोई बीमारी फैल रही हो सकती है, इसलिए किसान को जल्दी देखना चाहिए।",
      },
    ],
  },

  // Punjabi (Gurmukhi): plain spoken Punjabi, ਤੁਸੀਂ form, school science words (ਤੇਜ਼ਾਬੀ, ਉਦਾਸੀਨ, ਖਾਰੀ).
  pa: {
    appName: "ਪਲਾਂਟ ਡਾਕਟਰ",
    tagline: "ਸਾਇੰਸ ਆਨ ਵ੍ਹੀਲਜ਼ · ਖੇਤ ਦੇ ਰੋਬੋਟ ਦੀ ਗਤੀਵਿਧੀ",
    howTo: "ਸ਼ੁਰੂ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ",
    foot: "ਇਹ ਫ਼ੋਨ ਦੇ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਚੱਲਦਾ ਹੈ। ਕੋਈ ਐਪ ਡਾਊਨਲੋਡ ਨਹੀਂ ਕਰਨੀ।",
    resultsLink: "ਇਸ ਫ਼ੋਨ ਦੇ ਨਤੀਜੇ (ਅਧਿਆਪਕਾਂ ਲਈ)",
    step: "ਕਦਮ",
    dryTag: "ਸੁੱਕੀ", wetTag: "ਗਿੱਲੀ",
    phTags: ["ਤੇਜ਼ਾਬੀ", "ਉਦਾਸੀਨ", "ਖਾਰੀ"],
    introText: "ਇਹ ਡਾਕ ਹੈ, ਖੇਤ ਵਿੱਚ ਕੰਮ ਕਰਨ ਵਾਲਾ ਰੋਬੋਟ। ਡਾਕ ਸੋਇਆਬੀਨ ਦੇ ਖੇਤ ਦੀ ਦੇਖਭਾਲ ਕਰਦਾ ਹੈ। ਹਰ ਕਦਮ 'ਤੇ, ਕੁਝ ਵੀ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਡਾਕ ਤੁਹਾਨੂੰ ਪੁੱਛੇਗਾ ਕਿ ਉਸਨੂੰ ਕੀ ਕਰਨਾ ਚਾਹੀਦਾ ਹੈ।",
    step1: "ਖੇਤ ਦੀ ਛਪੀ ਹੋਈ ਫ਼ੋਟੋ ਮੇਜ਼ 'ਤੇ ਰੱਖੋ।",
    step2: "'ਸ਼ੁਰੂ ਕਰੋ' ਦਬਾਓ ਅਤੇ ਕੈਮਰਾ ਚਲਾਉਣ ਦੀ ਇਜਾਜ਼ਤ ਦਿਓ।",
    step3: "ਫ਼ੋਨ ਦਾ ਕੈਮਰਾ ਫ਼ੋਟੋ ਵੱਲ ਕਰੋ।",
    start: "ਸ਼ੁਰੂ ਕਰੋ",
    scanHint: "ਕੈਮਰਾ ਖੇਤ ਦੀ ਫ਼ੋਟੋ ਵੱਲ ਕਰੋ",
    moisture: "ਮਿੱਟੀ ਵਿੱਚ ਨਮੀ",
    ph: "ਮਿੱਟੀ ਦਾ pH",
    next: "ਅੱਗੇ ਚੱਲੋ",
    tryAgain: (r) => `ਹੁਣ ${r.dry ? "ਗਿੱਲੀ" : "ਸੁੱਕੀ"} ਮਿੱਟੀ ਨਾਲ ਦੁਬਾਰਾ ਖੇਡੋ`,
    notQuite: "ਹੰਮ, ਇਹ ਪੂਰੀ ਤਰ੍ਹਾਂ ਠੀਕ ਨਹੀਂ।",
    soundOn: "ਆਵਾਜ਼ ਚਾਲੂ", soundOff: "ਆਵਾਜ਼ ਬੰਦ",
    voiceOn: "ਡਾਕ ਬੋਲ ਕੇ ਸੁਣਾਏਗਾ", voiceOff: "ਬੋਲ ਕੇ ਸੁਣਾਉਣਾ ਬੰਦ ਹੈ",
    noVoice: "ਇਸ ਫ਼ੋਨ ਵਿੱਚ ਪੰਜਾਬੀ ਦੀ ਆਵਾਜ਼ ਨਹੀਂ ਹੈ, ਇਸ ਲਈ ਡਾਕ ਬੋਲ ਕੇ ਨਹੀਂ ਸੁਣਾ ਸਕਦਾ।",
    tapToHear: "ਦੁਬਾਰਾ ਸੁਣਨ ਲਈ ਬੁਲਬੁਲੇ ਨੂੰ ਛੂਹੋ",
    finish: "ਨਤੀਜਾ ਦੇਖੋ",
    summaryTitle: "ਤੁਹਾਡਾ ਨਤੀਜਾ",
    firstTry: "ਪਹਿਲੀ ਵਾਰ ਵਿੱਚ ਸਹੀ ਜਵਾਬ",
    score: (n, total) => `${n} / ${total}`,
    outcome: (r) => r.dry
      ? "ਬਿਮਾਰ ਬੂਟੇ ਨੂੰ ਪਾਣੀ ਮਿਲਿਆ ਅਤੇ ਉਹ ਫਿਰ ਤੋਂ ਸਿੱਧਾ ਖੜ੍ਹਾ ਹੋ ਗਿਆ।"
      : "ਬਿਮਾਰ ਬੂਟੇ 'ਤੇ ਝੰਡਾ ਲੱਗਾ ਹੈ, ਤਾਂ ਜੋ ਕਿਸਾਨ ਆ ਕੇ ਉਸਨੂੰ ਦੇਖੇ।",
    ideasTitle: "ਤੁਸੀਂ ਕੀ-ਕੀ ਕੀਤਾ",
    idea1: "ਦੇਖਿਆ ਕਿ ਇੱਕ ਬੂਟਾ ਬਾਕੀਆਂ ਤੋਂ ਵੱਖਰਾ ਕਿਉਂ ਹੈ",
    idea2: "ਮਿੱਟੀ ਨੂੰ ਮਾਪਿਆ, ਅਤੇ ਮਾਪ ਵੱਖਰੇ ਆਉਣ 'ਤੇ ਦੁਬਾਰਾ ਜਾਂਚਿਆ",
    idea3: "ਇੱਕ ਨਿਯਮ ਨਾਲ ਫ਼ੈਸਲਾ ਕੀਤਾ, ਫਿਰ ਨਿਯਮ ਨੂੰ ਹੋਰ ਵਧੀਆ ਬਣਾਇਆ",
    thinkTitle: "ਇਨ੍ਹਾਂ ਗੱਲਾਂ ਬਾਰੇ ਦੁਬਾਰਾ ਸੋਚੋ",
    explainTitle: "ਆਪਣੇ ਸ਼ਬਦਾਂ ਵਿੱਚ",
    explainQ: "ਕਿਸੇ ਦੋਸਤ ਨੂੰ ਸਮਝਾਓ: ਡਾਕ ਕਿਵੇਂ ਤੈਅ ਕਰਦਾ ਹੈ ਕਿ ਬੂਟੇ ਨੂੰ ਪਾਣੀ ਦੇਣਾ ਹੈ ਜਾਂ ਝੰਡਾ ਲਾਉਣਾ ਹੈ?",
    explainHint: "ਇਸਦਾ ਕੋਈ ਗ਼ਲਤ ਜਵਾਬ ਨਹੀਂ। ਕਿਸੇ ਵੀ ਭਾਸ਼ਾ ਵਿੱਚ ਲਿਖੋ ਜਾਂ ਬੋਲੋ, ਜਾਂ ਛੱਡ ਦਿਓ।",
    beforeTitle: "ਸ਼ੁਰੂ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ",
    beforeQ: "ਡਾਕ ਨੂੰ ਮਿਲਣ ਤੋਂ ਪਹਿਲਾਂ: ਤੁਹਾਨੂੰ ਕੀ ਲੱਗਦਾ ਹੈ, ਖੇਤ ਦਾ ਰੋਬੋਟ ਕਿਵੇਂ ਤੈਅ ਕਰੇਗਾ ਕਿ ਬੂਟੇ ਨੂੰ ਪਾਣੀ ਦੇਣਾ ਹੈ ਜਾਂ ਕਿਸਾਨ ਲਈ ਝੰਡਾ ਲਾਉਣਾ ਹੈ?",
    beforeHint: "ਬੱਸ ਅੰਦਾਜ਼ਾ ਲਾਓ। ਇਸਦਾ ਕੋਈ ਗ਼ਲਤ ਜਵਾਬ ਨਹੀਂ। ਕਿਸੇ ਵੀ ਭਾਸ਼ਾ ਵਿੱਚ ਲਿਖੋ ਜਾਂ ਬੋਲੋ, ਜਾਂ ਛੱਡ ਦਿਓ।",
    beforePlaceholder: "ਮੈਨੂੰ ਲੱਗਦਾ ਹੈ...",
    beforeSave: "ਸੇਵ ਕਰੋ ਅਤੇ ਸ਼ੁਰੂ ਕਰੋ",
    micStart: "ਬੋਲੋ", micStop: "ਰੁਕੋ",
    offlineReady: "ਇਸ ਫ਼ੋਨ ਵਿੱਚ ਸੇਵ ਹੈ: ਹੁਣ ਬਿਨਾਂ ਇੰਟਰਨੈੱਟ ਦੇ ਵੀ ਚੱਲੇਗਾ।",
    explainPlaceholder: "ਡਾਕ ਤੈਅ ਕਰਦਾ ਹੈ...",
    explainSave: "ਸੇਵ ਕਰੋ ਅਤੇ ਨਤੀਜਾ ਦੇਖੋ",
    explainSkip: "ਛੱਡੋ",
    stages: [
      {
        name: "ਧਿਆਨ ਨਾਲ ਦੇਖੋ",
        title: "ਡਾਕ ਨੂੰ ਇੱਕ ਮੁਰਝਾਇਆ ਬੂਟਾ ਦਿਸਿਆ",
        text: () => "ਡਾਕ ਫ਼ਸਲ ਦੀ ਕਤਾਰ ਦੇ ਨਾਲ-ਨਾਲ ਚੱਲਦਾ ਹੈ। ਉਸਦੇ ਕੈਮਰੇ ਨੂੰ ਇੱਕ ਬੂਟਾ ਦਿਸਦਾ ਹੈ ਜਿਸਦੇ ਪੱਤੇ ਪੀਲੇ ਹਨ ਅਤੇ ਹੇਠਾਂ ਝੁਕੇ ਹੋਏ ਹਨ। ਉਸਦੇ ਆਲੇ-ਦੁਆਲੇ ਦੇ ਬੂਟੇ ਠੀਕ ਲੱਗਦੇ ਹਨ।",
        question: () => "ਇਸ ਤੋਂ ਮੈਨੂੰ ਕੀ ਪਤਾ ਲੱਗਦਾ ਹੈ?",
        options: ["ਸਾਰਾ ਖੇਤ ਸੁੱਕਾ ਹੈ, ਇਸ ਲਈ ਸਾਰੇ ਬੂਟਿਆਂ ਨੂੰ ਪਾਣੀ ਦਿਓ", "ਗੜਬੜ ਸਿਰਫ਼ ਇਸ ਬੂਟੇ ਵਿੱਚ ਜਾਂ ਇਸਦੀ ਮਿੱਟੀ ਵਿੱਚ ਹੈ, ਕਿਉਂਕਿ ਆਲੇ-ਦੁਆਲੇ ਦੇ ਬੂਟੇ ਠੀਕ ਹਨ", "ਇਹ ਬੂਟਾ ਬਿਮਾਰ ਹੈ, ਕਿਉਂਕਿ ਪੀਲੇ ਪੱਤਿਆਂ ਦਾ ਮਤਲਬ ਹਮੇਸ਼ਾ ਬਿਮਾਰੀ ਹੁੰਦਾ ਹੈ"],
        hints: ["ਆਲੇ-ਦੁਆਲੇ ਦੇ ਬੂਟਿਆਂ ਨੂੰ ਦੇਖੋ। ਜੇ ਸਾਰਾ ਖੇਤ ਸੁੱਕਾ ਹੁੰਦਾ, ਤਾਂ ਕੀ ਉਹ ਠੀਕ ਲੱਗਦੇ?", null, "ਪੱਤੇ ਕਈ ਕਾਰਨਾਂ ਕਰਕੇ ਪੀਲੇ ਹੋ ਸਕਦੇ ਹਨ, ਜਿਵੇਂ ਪਾਣੀ ਦੀ ਕਮੀ। ਬਿਨਾਂ ਜਾਂਚੇ ਮੈਂ ਪੱਕਾ ਕਿਵੇਂ ਕਹਾਂ?"],
        explain: () => "ਸਹੀ! ਆਲੇ-ਦੁਆਲੇ ਦੇ ਬੂਟੇ ਠੀਕ ਹਨ, ਤਾਂ ਗੜਬੜ ਸਿਰਫ਼ ਇਸੇ ਥਾਂ 'ਤੇ ਹੈ। ਪੱਤੇ ਪਾਣੀ ਦੀ ਕਮੀ ਨਾਲ ਵੀ ਪੀਲੇ ਹੋ ਸਕਦੇ ਹਨ, ਇਸ ਲਈ ਪਹਿਲਾਂ ਇੱਥੋਂ ਦੀ ਮਿੱਟੀ ਜਾਂਚਣੀ ਪਵੇਗੀ।",
      },
      {
        name: "ਜਾਣਕਾਰੀ ਇਕੱਠੀ ਕਰੋ",
        title: "ਡਾਕ ਮਿੱਟੀ ਜਾਂਚਦਾ ਹੈ",
        text: () => "ਡਾਕ ਬੂਟੇ ਕੋਲ ਮਿੱਟੀ ਵਿੱਚ ਆਪਣੀ ਸੈਂਸਰ ਵਾਲੀ ਸੋਟੀ (ਪ੍ਰੋਬ) ਪਾਉਂਦਾ ਹੈ। ਇਹ ਦੋ ਚੀਜ਼ਾਂ ਮਾਪਦੀ ਹੈ: ਮਿੱਟੀ ਵਿੱਚ ਕਿੰਨਾ ਪਾਣੀ ਹੈ (ਨਮੀ), ਅਤੇ pH।",
        question: (r) => `ਮੇਰੀ ਸੋਟੀ ਨੇ ਨਮੀ ${r.moisture}% ਦੱਸੀ। 10 ਸੈਂਟੀਮੀਟਰ ਦੂਰ ਦੂਜੀ ਵਾਰ ਮਾਪਣ 'ਤੇ ${r.other}% ਆਇਆ। ਹੁਣ ਮੈਂ ਕੀ ਕਰਾਂ?`,
        options: ["ਪਹਿਲਾ ਮਾਪ ਸਹੀ ਮੰਨੋ, ਕਿਉਂਕਿ ਉਹ ਪਹਿਲਾਂ ਆਇਆ", "ਦੋਵਾਂ ਮਾਪਾਂ ਦੀ ਔਸਤ ਕੱਢ ਲਓ", "ਫ਼ੈਸਲਾ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਤੀਜੀ ਵਾਰ ਮਾਪੋ"],
        hints: ["ਪਹਿਲਾਂ ਆਉਣ ਨਾਲ ਕੋਈ ਮਾਪ ਸਹੀ ਨਹੀਂ ਹੋ ਜਾਂਦਾ। ਜੇ ਸੋਟੀ ਕਿਸੇ ਪੱਥਰ ਨਾਲ ਟਕਰਾ ਗਈ ਹੋਵੇ ਤਾਂ?", "ਇਨ੍ਹਾਂ ਵਿੱਚੋਂ ਇੱਕ ਮਾਪ ਗ਼ਲਤ ਹੋ ਸਕਦਾ ਹੈ। ਗ਼ਲਤ ਅਤੇ ਸਹੀ ਨੰਬਰ ਦੀ ਔਸਤ ਕੀ ਸਹੀ ਹੋਵੇਗੀ?", null],
        explain: (r) => `ਸਹੀ! ਜਦੋਂ ਦੋ ਮਾਪ ਬਹੁਤ ਵੱਖਰੇ ਹੋਣ, ਤਾਂ ਉਨ੍ਹਾਂ ਵਿੱਚੋਂ ਇੱਕ ਗ਼ਲਤ ਹੋ ਸਕਦਾ ਹੈ, ਜਿਵੇਂ ਸੋਟੀ ਕਿਸੇ ਪੱਥਰ ਜਾਂ ਪਾਣੀ ਨਾਲ ਟਕਰਾ ਗਈ ਹੋਵੇ। ਔਸਤ ਕੱਢਣ ਨਾਲ ਇਹ ਗ਼ਲਤੀ ਲੁਕ ਜਾਂਦੀ। ਤੀਜੀ ਵਾਰ ਵੀ ਲਗਭਗ ${r.moisture}% ਆਇਆ, ਇਸ ਲਈ ਡਾਕ ${r.moisture}% ਹੀ ਮੰਨੇਗਾ।`,
      },
      {
        name: "ਸੋਚੋ ਅਤੇ ਦੱਸੋ",
        title: "ਡਾਕ ਨੂੰ ਕੀ ਕਰਨਾ ਚਾਹੀਦਾ ਹੈ?",
        text: (r) => `ਬੂਟਾ ਮੁਰਝਾਇਆ ਹੋਇਆ ਹੈ। ਮਿੱਟੀ ਵਿੱਚ ਨਮੀ ${r.moisture}% ਹੈ। (${DRY_BELOW}% ਤੋਂ ਘੱਟ ਨਮੀ ਦਾ ਮਤਲਬ ਹੈ ਮਿੱਟੀ ਸੁੱਕੀ ਹੈ।)`,
        question: () => "ਮੈਂ ਕਿਵੇਂ ਤੈਅ ਕਰਾਂ ਕਿ ਇਸ ਬੂਟੇ ਲਈ ਕੀ ਕਰਨਾ ਹੈ?",
        options: ["ਪੱਤੇ ਪੀਲੇ ਹਨ ਤਾਂ ਪਾਣੀ ਦਿਓ, ਨਹੀਂ ਤਾਂ ਕੁਝ ਨਾ ਕਰੋ", `ਨਮੀ ਨੂੰ ${DRY_BELOW}% ਨਾਲ ਮਿਲਾਓ: ਘੱਟ ਹੋਵੇ ਤਾਂ ਪਾਣੀ ਦਿਓ, ਵੱਧ ਹੋਵੇ ਤਾਂ ਝੰਡਾ ਲਾਓ`, "pH ਘੱਟ ਹੈ ਤਾਂ ਪਾਣੀ ਦਿਓ, pH ਵੱਧ ਹੈ ਤਾਂ ਝੰਡਾ ਲਾਓ", "ਹਮੇਸ਼ਾ ਪਾਣੀ ਦਿਓ, ਕਿਉਂਕਿ ਮੁਰਝਾਉਣ ਦਾ ਮਤਲਬ ਹੈ ਪਿਆਸ"],
        hints: ["ਪੱਤਿਆਂ ਦੇ ਰੰਗ ਤੋਂ ਇਹ ਪਤਾ ਨਹੀਂ ਲੱਗਦਾ ਕਿ ਮਿੱਟੀ ਕਿੰਨੀ ਗਿੱਲੀ ਹੈ। ਕਿਹੜਾ ਮਾਪ ਦੱਸਦਾ ਹੈ ਕਿ ਬੂਟੇ ਨੂੰ ਪਾਣੀ ਚਾਹੀਦਾ ਹੈ?", null, "pH ਦੱਸਦਾ ਹੈ ਕਿ ਮਿੱਟੀ ਕਿੰਨੀ ਤੇਜ਼ਾਬੀ ਹੈ, ਇਹ ਨਹੀਂ ਕਿ ਉਸ ਵਿੱਚ ਕਿੰਨਾ ਪਾਣੀ ਹੈ। ਪਾਣੀ ਬਾਰੇ ਕਿਹੜਾ ਮਾਪ ਦੱਸਦਾ ਹੈ?", "ਜੇ ਮਿੱਟੀ ਪਹਿਲਾਂ ਹੀ ਗਿੱਲੀ ਹੋਵੇ, ਤਾਂ ਕੀ ਹੋਰ ਪਾਣੀ ਦੇਣ ਨਾਲ ਮਦਦ ਮਿਲੇਗੀ? ਬੂਟਾ ਕਿਸੇ ਹੋਰ ਕਾਰਨ ਕਰਕੇ ਵੀ ਮੁਰਝਾ ਸਕਦਾ ਹੈ।"],
        explain: (r) => `ਸਹੀ! ਡਾਕ ${r.moisture}% ਨੂੰ ${DRY_BELOW}% ਨਾਲ ਮਿਲਾਉਂਦਾ ਹੈ। ` + (r.dry
          ? "ਨਮੀ ਘੱਟ ਹੈ, ਇਸ ਲਈ ਡਾਕ ਬੂਟੇ ਨੂੰ ਪਾਣੀ ਦੇਵੇਗਾ। ਦੇਖੋ ਹੁਣ ਉਹ ਕੀ ਕਰਦਾ ਹੈ।"
          : "ਨਮੀ ਵੱਧ ਹੈ, ਇਸ ਲਈ ਡਾਕ ਕਿਸਾਨ ਲਈ ਝੰਡਾ ਲਾਵੇਗਾ। ਦੇਖੋ ਹੁਣ ਉਹ ਕੀ ਕਰਦਾ ਹੈ।"),
      },
      {
        name: "ਫ਼ੈਸਲਾ ਦੇਖੋ",
        title: "ਡਾਕ ਆਪਣਾ ਨਿਯਮ ਮੰਨਦਾ ਹੈ",
        text: (r) => r.dry
          ? `ਨਿਯਮ: ਜੇ ਨਮੀ ${DRY_BELOW}% ਤੋਂ ਘੱਟ ਹੈ, ਤਾਂ ਬੂਟੇ ਨੂੰ ਪਾਣੀ ਦਿਓ। ਨਮੀ ${r.moisture}% ਹੈ, ਇਸ ਲਈ ਡਾਕ ਪਾਣੀ ਦਿੰਦਾ ਹੈ ਅਤੇ ਇਹ ਮਾਪ ਯਾਦ ਰੱਖਦਾ ਹੈ।`
          : `ਨਿਯਮ: ਜੇ ਮਿੱਟੀ ਗਿੱਲੀ ਹੈ ਫਿਰ ਵੀ ਬੂਟਾ ਮੁਰਝਾਇਆ ਹੈ, ਤਾਂ ਕਿਸਾਨ ਲਈ ਝੰਡਾ ਲਾਓ। ਨਮੀ ${r.moisture}% ਹੈ, ਇਸ ਲਈ ਡਾਕ ਝੰਡਾ ਲਾਉਂਦਾ ਹੈ ਅਤੇ ਇਹ ਮਾਪ ਯਾਦ ਰੱਖਦਾ ਹੈ।`,
        question: () => "ਕਿਸਾਨ ਨੇ ਦੱਸਿਆ ਕਿ ਜਿਨ੍ਹਾਂ ਬੂਟਿਆਂ 'ਤੇ ਮੈਂ ਝੰਡਾ ਲਾਇਆ ਸੀ, ਉਨ੍ਹਾਂ ਵਿੱਚੋਂ ਕਈ ਸ਼ਾਮ ਤੱਕ ਆਪੇ ਠੀਕ ਹੋ ਗਏ। ਤੇਜ਼ ਗਰਮੀ ਵਾਲੀ ਦੁਪਹਿਰ ਨੂੰ ਬੂਟੇ ਕੁਝ ਘੰਟਿਆਂ ਲਈ ਝੁਕ ਜਾਂਦੇ ਹਨ, ਫਿਰ ਠੀਕ ਹੋ ਜਾਂਦੇ ਹਨ। ਮੈਨੂੰ ਆਪਣਾ ਨਿਯਮ ਕਿਵੇਂ ਬਦਲਣਾ ਚਾਹੀਦਾ ਹੈ?",
        options: ["ਅਗਲੀ ਸਵੇਰ ਫਿਰ ਦੇਖੋ, ਅਤੇ ਝੰਡਾ ਸਿਰਫ਼ ਉਨ੍ਹਾਂ ਬੂਟਿਆਂ 'ਤੇ ਲਾਓ ਜੋ ਉਦੋਂ ਵੀ ਝੁਕੇ ਹੋਣ", "ਝੰਡਾ ਲਾਉਣ ਦੀ ਥਾਂ ਹਰ ਮੁਰਝਾਏ ਬੂਟੇ ਨੂੰ ਪਾਣੀ ਦਿਓ", "ਝੰਡੇ ਲਾਉਣੇ ਬੰਦ ਕਰ ਦਿਓ, ਕਿਸਾਨ ਆਪ ਸਾਰਾ ਖੇਤ ਦੇਖ ਲਵੇਗਾ"],
        hints: [null, "ਕੁਝ ਝੰਡੇ ਵਾਲੇ ਬੂਟਿਆਂ ਦੀ ਮਿੱਟੀ ਪਹਿਲਾਂ ਹੀ ਗਿੱਲੀ ਹੈ। ਗਿੱਲੀ ਮਿੱਟੀ ਵਿੱਚ ਹੋਰ ਪਾਣੀ ਦੇਣ ਨਾਲ ਜੜ੍ਹਾਂ ਦਾ ਕੀ ਹੋਵੇਗਾ?", "ਫਿਰ ਕਿਸਾਨ ਨੂੰ ਹਰ ਬੂਟਾ ਆਪ ਦੇਖਣਾ ਪਵੇਗਾ। ਮੈਂ ਮਦਦ ਵੀ ਕਰਦਾ ਰਹਾਂ ਅਤੇ ਗ਼ਲਤੀਆਂ ਵੀ ਘੱਟ ਕਰਾਂ, ਇਹ ਕਿਵੇਂ ਹੋਵੇ?"],
        explain: () => "ਸਹੀ! ਸਵੇਰੇ ਦੁਬਾਰਾ ਦੇਖਣ ਨਾਲ ਉਹ ਬੂਟੇ ਵੱਖ ਹੋ ਜਾਂਦੇ ਹਨ ਜੋ ਸਿਰਫ਼ ਦੁਪਹਿਰ ਦੀ ਗਰਮੀ ਕਰਕੇ ਝੁਕੇ ਸਨ। ਇਸ ਨਾਲ ਕਿਸਾਨ ਨੂੰ ਬੇਕਾਰ ਖੇਤ ਨਹੀਂ ਜਾਣਾ ਪਵੇਗਾ। ਗਿੱਲੀ ਮਿੱਟੀ ਵਿੱਚ ਹੋਰ ਪਾਣੀ ਦੇਣ ਨਾਲ ਜੜ੍ਹਾਂ ਖ਼ਰਾਬ ਹੋ ਸਕਦੀਆਂ ਹਨ, ਅਤੇ ਝੰਡੇ ਬੰਦ ਕਰਨ ਨਾਲ ਡਾਕ ਕਿਸਾਨ ਦੀ ਮਦਦ ਨਹੀਂ ਕਰ ਸਕੇਗਾ।",
      },
      {
        name: "ਨਵੀਂ ਥਾਂ 'ਤੇ ਸੋਚੋ",
        title: "ਇੱਕ ਨਵਾਂ ਖੇਤ",
        text: () => "ਜੋ ਸਿੱਖਿਆ, ਉਸਨੂੰ ਇੱਕ ਨਵੀਂ ਥਾਂ 'ਤੇ ਵਰਤ ਕੇ ਦੇਖੋ।",
        question: () => "ਦੂਜੇ ਖੇਤ ਵਿੱਚ ਮਿੱਟੀ ਦੀ ਨਮੀ 70% ਹੈ, ਅਤੇ ਨਾਲ-ਨਾਲ ਲੱਗੇ ਤਿੰਨ ਬੂਟੇ ਮੁਰਝਾਏ ਹੋਏ ਹਨ। ਮੈਨੂੰ ਕੀ ਕਰਨਾ ਚਾਹੀਦਾ ਹੈ?",
        options: ["ਤਿੰਨਾਂ ਨੂੰ ਪਾਣੀ ਦਿਓ, ਕਿਉਂਕਿ ਇਹ ਪਿਆਸੇ ਹਨ", "ਝੰਡਾ ਲਾਓ, ਕਿਉਂਕਿ ਜੇ ਨਾਲ-ਨਾਲ ਕਈ ਬੂਟੇ ਬਿਮਾਰ ਹੋਣ ਤਾਂ ਬਿਮਾਰੀ ਫੈਲ ਰਹੀ ਹੋ ਸਕਦੀ ਹੈ", "ਕੁਝ ਨਾ ਕਰੋ, ਗਿੱਲੀ ਮਿੱਟੀ ਦਾ ਮਤਲਬ ਹੈ ਬੂਟੇ ਠੀਕ ਹਨ"],
        hints: ["ਨਮੀ 70% ਹੈ, ਜੋ 35% ਤੋਂ ਬਹੁਤ ਵੱਧ ਹੈ। ਕੀ ਇਹ ਬੂਟੇ ਸੱਚਮੁੱਚ ਪਿਆਸੇ ਹਨ?", null, "ਮਿੱਟੀ ਗਿੱਲੀ ਹੈ, ਫਿਰ ਵੀ ਬੂਟੇ ਮੁਰਝਾ ਰਹੇ ਹਨ। ਉਨ੍ਹਾਂ ਨੂੰ ਹੋਰ ਕੀ ਤਕਲੀਫ਼ ਹੋ ਸਕਦੀ ਹੈ?"],
        explain: () => "ਸਹੀ! ਮਿੱਟੀ ਗਿੱਲੀ ਹੈ, ਤਾਂ ਬੂਟੇ ਪਿਆਸੇ ਨਹੀਂ ਹਨ। ਜੇ ਨਾਲ-ਨਾਲ ਕਈ ਬੂਟੇ ਮੁਰਝਾਏ ਹੋਣ ਤਾਂ ਕੋਈ ਬਿਮਾਰੀ ਫੈਲ ਰਹੀ ਹੋ ਸਕਦੀ ਹੈ, ਇਸ ਲਈ ਕਿਸਾਨ ਨੂੰ ਛੇਤੀ ਦੇਖਣਾ ਚਾਹੀਦਾ ਹੈ।",
      },
    ],
  },
};

const t = () => TEXT[lang];

// ---------- Doc, the robot who asks the questions ----------
// The face matches the 3D robot: blue body, dark screen, yellow eyes, red antenna light.
// Its mood (normal, happy, puzzled) is a class on the .doc element.
const DOC_SVG = `<svg viewBox="0 0 48 48" aria-hidden="true">
  <line x1="24" y1="5" x2="24" y2="12" stroke="#455a64" stroke-width="2"/>
  <circle class="light" cx="24" cy="5" r="3" fill="#e53935"/>
  <rect x="8" y="12" width="32" height="24" rx="5" fill="#1e88e5" stroke="#0d47a1" stroke-width="2"/>
  <rect x="13" y="17" width="22" height="13" rx="3" fill="#263238"/>
  <g class="eyes-n" fill="#ffeb3b"><circle cx="19" cy="23.5" r="2.6"/><circle cx="29" cy="23.5" r="2.6"/></g>
  <g class="eyes-h" stroke="#ffeb3b" stroke-width="2.2" stroke-linecap="round" fill="none"><path d="M16.5 25 q2.5 -4 5 0"/><path d="M26.5 25 q2.5 -4 5 0"/></g>
  <g class="eyes-p" stroke="#ffeb3b" stroke-width="2.2" stroke-linecap="round" fill="#ffeb3b"><circle cx="19" cy="23" r="2.2" stroke="none"/><line x1="26.5" y1="24.5" x2="31.5" y2="22.5"/></g>
  <rect x="12" y="36" width="24" height="5" rx="2" fill="#263238"/>
  <circle cx="16" cy="42" r="3.5" fill="#212121"/><circle cx="32" cy="42" r="3.5" fill="#212121"/>
</svg>`;
document.querySelectorAll(".doc").forEach((el) => (el.innerHTML = DOC_SVG));

function docMood(mood) {
  $("docFace").className = "doc " + mood;
}

// The 3D robot does a little hop.
function docHop() {
  const r = $("robot");
  r.removeAttribute("animation__hop");
  r.setAttribute("animation__hop", { property: "scale", from: "0.8 0.8 0.8", to: "0.9 0.9 0.9", dur: 160, dir: "alternate", loop: 2, easing: "easeOutQuad" });
}

// ---------- Sounds ----------
// Made in the browser with the Web Audio API, so there are no sound files to download.
let audio = null;
let soundOn = store.get("plantDoctorSound2", true);

function tone(freq, start, dur, type = "triangle", vol = 0.15) {
  const o = audio.createOscillator(), g = audio.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, audio.currentTime + start);
  g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + start + dur);
  o.connect(g).connect(audio.destination);
  o.start(audio.currentTime + start);
  o.stop(audio.currentTime + start + dur);
}

function splash(start) {
  const n = audio.sampleRate * 0.25, buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  src.buffer = buf;
  f.type = "bandpass"; f.frequency.value = 1400;
  g.gain.value = 0.35;
  src.connect(f).connect(g).connect(audio.destination);
  src.start(audio.currentTime + start);
}

const sfx = {
  hello: () => { tone(520, 0, 0.1); tone(780, 0.12, 0.14); },
  drive: () => tone(90, 0, 2.8, "sawtooth", 0.03),
  beep: () => { tone(1000, 0, 0.08, "square", 0.06); tone(1000, 0.14, 0.08, "square", 0.06); },
  right: () => { tone(660, 0, 0.12); tone(880, 0.12, 0.2); },
  wrong: () => { tone(260, 0, 0.14); tone(200, 0.15, 0.22); },
  water: () => { splash(0); splash(0.9); splash(1.8); },
  flag: () => { tone(523, 0, 0.15); tone(659, 0.12, 0.15); tone(784, 0.24, 0.3); },
};

function play(name) {
  if (soundOn && audio) { try { sfx[name](); } catch (e) {} }
}

function renderSoundBtn() {
  const b = $("soundBtn");
  b.classList.toggle("off", !soundOn);
  b.setAttribute("aria-label", soundOn ? t().soundOn : t().soundOff);
  b.title = soundOn ? t().soundOn : t().soundOff;
}

$("soundBtn").onclick = () => {
  soundOn = !soundOn;
  store.set("plantDoctorSound2", soundOn);
  renderSoundBtn();
};

// ---------- Voice: Doc reads the story and questions aloud ----------
// Uses the phone's own text-to-speech (Web Speech API), so it is free and needs no sound files.
// Android phones with Google's speech engine usually have English (India), Hindi and Punjabi voices.
const VOICE_LANG = { en: "en-IN", hi: "hi-IN", pa: "pa-IN" };
const synth = window.speechSynthesis || null;
let voiceOn = store.get("plantDoctorVoice", true);
let voices = [];

function loadVoices() { if (synth) voices = synth.getVoices(); }
if (synth) {
  loadVoices();
  if (synth.addEventListener) synth.addEventListener("voiceschanged", () => { loadVoices(); renderVoiceBtn(); });
}

function pickVoice(code) {
  const want = VOICE_LANG[code].toLowerCase();
  const base = want.split("-")[0];
  const norm = (v) => v.lang.replace("_", "-").toLowerCase();
  return voices.find((v) => norm(v) === want) || voices.find((v) => norm(v).startsWith(base)) || null;
}

function hasVoice(code) {
  if (!synth) return false;
  if (!voices.length) return code === "en"; // voice list not loaded yet; English is almost always there
  return Boolean(pickVoice(code));
}

function speak(parts) {
  if (!synth || !voiceOn || !hasVoice(lang)) return;
  synth.cancel();
  const text = parts.filter(Boolean).join(" ").replace(/\bpH\b/g, lang === "en" ? "P H" : "पी एच");
  const u = new SpeechSynthesisUtterance(text);
  u.lang = VOICE_LANG[lang];
  const v = pickVoice(lang);
  if (v) u.voice = v;
  u.rate = lang === "en" ? 0.95 : 0.9;
  synth.speak(u);
}

function stopSpeaking() { if (synth) synth.cancel(); }

function renderVoiceBtn() {
  const b = $("voiceBtn");
  const available = hasVoice(lang);
  b.classList.toggle("off", !voiceOn || !available);
  const label = !available ? t().noVoice : voiceOn ? t().voiceOn : t().voiceOff;
  b.setAttribute("aria-label", label);
  b.title = label;
}

$("voiceBtn").onclick = () => {
  if (!hasVoice(lang)) { flashNote(t().noVoice); return; }
  voiceOn = !voiceOn;
  store.set("plantDoctorVoice", voiceOn);
  renderVoiceBtn();
  if (voiceOn) speakStage(); else stopSpeaking();
};

// Tap Doc's bubble to hear the question again.
$("question").onclick = () => speak([$("question").textContent]);

function flashNote(msg) {
  const n = $("note");
  n.textContent = msg;
  n.classList.remove("hidden");
  clearTimeout(flashNote.timer);
  flashNote.timer = setTimeout(() => n.classList.add("hidden"), 3500);
}

function speakStage() {
  const w = t().stages[stage];
  speak([w.title + ".", w.text(readings), w.question ? w.question(readings) : ""]);
}

// ---------- Answer log ----------
// Every answer (not only the first) is kept on the phone and, if config.js has a Sheet URL,
// sent to a Google Sheet. If there is no internet, answers wait in a queue and go later.
const deviceId = store.get("plantDoctorDevice", null) || (() => {
  const id = "d" + Math.random().toString(36).slice(2, 10);
  store.set("plantDoctorDevice", id);
  return id;
})();

function logAnswer(i, attempt, right) {
  const mistake = MISTAKES[stage][i];
  const row = {
    id: `${runId}-${stage + 1}-${attempt}`,
    time: new Date().toISOString(),
    device: deviceId,
    run: runId,
    class: CLASS_CODE,
    lang,
    stage: stage + 1,
    attempt,
    choice: String.fromCharCode(65 + i),
    choiceText: TEXT.en.stages[stage].options[i],
    correct: right,
    mistake: mistake ? mistake[0] : "",
    mistakeLabel: mistake ? mistake[1] : "",
    seconds: Math.round((Date.now() - shownAt) / 100) / 10,
    moisture: readings.moisture,
    ph: readings.ph,
    soil: readings.dry ? "dry" : "wet",
    voice: voiceOn && hasVoice(lang),
    text: "",
  };
  saveRow(row);
}

// The open question: no right answer, the student writes or speaks anything, or skips.
// Asked before the activity (first run after Start, saved as stage 0) and after it (every run, stage 6),
// so the two answers can be compared. Attempt 0, so it never counts in the first-try results.
function logExplain(text, before) {
  saveRow({
    id: `${runId}-${before ? "before" : "after"}`, time: new Date().toISOString(), device: deviceId, run: runId, class: CLASS_CODE, lang,
    stage: before ? 0 : 6, attempt: 0, choice: text ? "written" : "skipped", choiceText: "", correct: "", mistake: "", mistakeLabel: "",
    seconds: Math.round((Date.now() - shownAt) / 100) / 10, moisture: readings.moisture, ph: readings.ph,
    soil: readings.dry ? "dry" : "wet", voice: voiceOn && hasVoice(lang), text,
  });
}

function saveRow(row) {
  const log = store.get("plantDoctorLog", []);
  log.push(row);
  store.set("plantDoctorLog", log.slice(-5000));
  if (SHEET_URL) {
    const q = store.get("plantDoctorQueue", []);
    q.push(row);
    store.set("plantDoctorQueue", q);
    sendQueue();
  }
}

let sending = false;
async function sendQueue() {
  if (!SHEET_URL || sending || !navigator.onLine) return;
  const q = store.get("plantDoctorQueue", []);
  if (!q.length) return;
  sending = true;
  const batch = q.slice(0, 50);
  try {
    // Apps Script does not send CORS headers, so the reply can't be read. A request that
    // reaches the network counts as sent; the script skips rows it already has (same id).
    await fetch(SHEET_URL, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ rows: batch }) });
    const ids = new Set(batch.map((r) => r.id));
    store.set("plantDoctorQueue", store.get("plantDoctorQueue", []).filter((r) => !ids.has(r.id)));
  } catch (e) {
    // offline or blocked: keep the queue and try again later
  }
  sending = false;
  if (store.get("plantDoctorQueue", []).length && navigator.onLine) setTimeout(sendQueue, 2000);
}
window.addEventListener("online", sendQueue);
setInterval(sendQueue, 60000);

function newReadings(dry) {
  const moisture = Math.round(dry ? rand(8, 30) : rand(45, 90));
  const ph = Math.round(rand(4.8, 8.6) * 10) / 10;
  const other = Math.round(dry ? rand(70, 90) : rand(5, 20)); // a faulty second reading that disagrees
  return { moisture, ph, dry, other };
}

// ---------- 3D helpers ----------

function animate(el, name, prop, to, dur) {
  el.removeAttribute("animation__" + name);
  el.setAttribute("animation__" + name, { property: prop, to: to, dur: dur, easing: "easeInOutQuad" });
}

// The sick plant is a cut-out from the photo. Sick: yellow leaves, drooping and swaying.
// Healed: the original green cut-out, standing up again.
function makePlant(el, sick) {
  const img = el.querySelector("a-plane");
  img.setAttribute("material", "src", sick ? "#plantSick" : "#plantHealed");
  el.querySelector(".lean").setAttribute("rotation", sick ? "35 0 0" : "60 0 0");
  if (sick) {
    el.setAttribute("animation__sway", { property: "rotation", from: "0 0 -5", to: "0 0 5", dur: 1400, dir: "alternate", loop: true });
  } else {
    el.removeAttribute("animation__sway");
    el.setAttribute("rotation", "0 0 0");
  }
}

function resetScene() {
  $("robot").setAttribute("position", ROBOT_START);
  $("probe").setAttribute("position", "0.1 0.03 0.07");
  $("water").setAttribute("visible", false);
  $("flag").setAttribute("visible", false);
  $("readingLabel").setAttribute("visible", false);
  $("soilPatch").setAttribute("color", "#6d4c41");
  makePlant($("sickPlant"), true);
}

// The label above the robot is drawn on a canvas, so it needs no font from the internet.
function drawLabel(text) {
  const c = $("labelCanvas"), g = c.getContext("2d");
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = "rgba(255,255,255,0.92)";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#1b5e20";
  g.font = "600 46px 'Roboto Mono', monospace";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const mesh = $("readingText").getObject3D("mesh");
  if (mesh && mesh.material.map) mesh.material.map.needsUpdate = true;
}

function showReadings() {
  const r = readings;
  $("readings").classList.remove("hidden");
  $("moistureFill").style.width = r.moisture + "%";
  $("moistureValue").textContent = r.moisture + "%";
  $("phMarker").style.left = (r.ph / 14) * 100 + "%";
  $("phValue").textContent = r.ph.toFixed(1);
  $("moistureTag").textContent = r.dry ? t().dryTag : t().wetTag;
  $("moistureTag").className = "tag " + (r.dry ? "dry" : "wet");
  $("phTag").textContent = t().phTags[r.ph < 6.5 ? 0 : r.ph <= 7.5 ? 1 : 2];
  // Dry soil looks pale; wet soil looks dark.
  $("soilPatch").setAttribute("color", r.dry ? "#c8a27a" : "#4e342e");
  drawLabel(`${r.moisture}%   |   pH ${r.ph.toFixed(1)}`);
  $("readingLabel").setAttribute("visible", true);
}

// ---------- Stages ----------
// What moves and which answer is right. The words for each stage are in TEXT.

const stages = [
  {
    enter: () => {
      resetScene();
      $("readings").classList.add("hidden");
      animate($("robot"), "drive", "position", ROBOT_STOP, 3000);
      play("drive");
    },
    correct: 1,
  },
  {
    enter: () => {
      animate($("probe"), "down", "position", "0.1 0.08 0.03", 1200);
      setTimeout(() => { showReadings(); play("beep"); }, 1300);
    },
    correct: 2,
  },
  {
    enter: () => {},
    correct: 1,
  },
  {
    enter: () => {
      $("probe").setAttribute("position", "0.1 0.03 0.07");
      if (readings.dry) {
        const w = $("water");
        w.setAttribute("position", `${SICK_AT} 0.25`);
        w.setAttribute("visible", true);
        w.removeAttribute("animation__fall");
        w.setAttribute("animation__fall", { property: "position", from: `${SICK_AT} 0.25`, to: `${SICK_AT} 0.03`, dur: 900, loop: 3 });
        $("soilPatch").setAttribute("color", "#4e342e");
        play("water");
      } else {
        $("flag").setAttribute("visible", true);
        play("flag");
      }
    },
    correct: 0,
  },
  {
    enter: () => {},
    correct: 1,
    replay: true,
  },
];

// ---------- Rendering ----------

function applyStaticText() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t()[el.dataset.i18n];
  });
  document.querySelectorAll("[data-lang]").forEach((b) => b.classList.toggle("on", b.dataset.lang === lang));
  $("question").title = t().tapToHear;
  if (!$("explain").classList.contains("hidden")) renderExplain();
  renderSoundBtn();
  renderVoiceBtn();
}

function renderDots() {
  $("dots").innerHTML = stages
    .map((_, i) => `<span class="dot ${i < stage ? "done" : i === stage ? "now" : ""}"></span>`)
    .join("");
}

// Shows the current stage's words and buttons. runEnter is false when only the language changed,
// so the 3D scene keeps its place.
function render(runEnter = true) {
  const s = stages[stage];
  const w = t().stages[stage];
  renderDots();
  $("stageName").textContent = `${t().step} ${stage + 1}/${stages.length} · ${w.name}`;
  $("title").textContent = w.title;
  $("text").textContent = w.text(readings);
  $("feedback").textContent = "";
  $("feedback").className = "";
  $("options").innerHTML = "";
  $("question").textContent = "";
  if (runEnter) docMood("");
  $("docSays").classList.toggle("hidden", !w.question);

  const next = $("nextBtn");
  next.classList.toggle("hidden", Boolean(w.question));
  next.textContent = s.replay ? t().finish : t().next;

  if (w.question) {
    $("question").textContent = w.question(readings);
    let attempts = 0;
    let solved = false;
    if (runEnter) shownAt = Date.now();
    w.options.forEach((label, i) => {
      const b = document.createElement("button");
      b.textContent = label;
      b.onclick = () => {
        if (solved) return;
        const right = i === s.correct;
        attempts += 1;
        if (attempts === 1) {
          firstTry[stage] = right;
          if (!right) firstMistake[stage] = i;
        }
        logAnswer(i, attempts, right);
        b.className = right ? "right" : "wrong";
        if (right) {
          solved = true;
          $("feedback").textContent = w.explain(readings);
          $("feedback").className = "ok";
          next.classList.remove("hidden");
          docMood("happy");
          docHop();
          play("right");
        } else {
          $("feedback").textContent = `${t().notQuite} ${w.hints[i]}`;
          $("feedback").className = "no";
          docMood("puzzled");
          play("wrong");
        }
        speak([$("feedback").textContent]);
      };
      $("options").appendChild(b);
    });
  }
  if (runEnter) {
    s.enter();
    // Let the drive or probe sound start first, then Doc speaks.
    setTimeout(speakStage, 400);
  }
}

document.querySelectorAll("[data-lang]").forEach((b) => {
  b.onclick = () => {
    if (b.dataset.lang === lang) return;
    lang = b.dataset.lang;
    store.set("plantDoctorLang2", lang);
    stopSpeaking();
    applyStaticText();
    if (readings && !$("panel").classList.contains("hidden")) {
      render(false);
      if (!$("readings").classList.contains("hidden")) showReadings();
    }
    if (!$("finale").classList.contains("hidden")) renderFinale();
    if (!hasVoice(lang) && voiceOn && readings) flashNote(t().noVoice);
  };
});

$("nextBtn").onclick = () => {
  if (stages[stage].replay) {
    showExplain(false);
  } else {
    stage = Math.min(stage + 1, stages.length - 1);
    render();
  }
};

// ---------- Explain in your own words (optional) ----------

let explainBefore = false; // true while the "before" question is showing

function renderExplain() {
  const b = explainBefore;
  $("explainTitle").textContent = b ? t().beforeTitle : t().explainTitle;
  $("explainQ").textContent = b ? t().beforeQ : t().explainQ;
  $("explainHint").textContent = b ? t().beforeHint : t().explainHint;
  $("explainText").placeholder = b ? t().beforePlaceholder : t().explainPlaceholder;
  $("explainSave").textContent = b ? t().beforeSave : t().explainSave;
  $("explainSkip").textContent = t().explainSkip;
  renderMic();
  if (b) $("stageName").textContent = t().beforeTitle;
}

function showExplain(before) {
  explainBefore = before;
  $("panel").classList.add("hidden");
  $("explain").classList.remove("hidden");
  $("explainText").value = "";
  renderExplain();
  shownAt = Date.now();
  speak([$("explainQ").textContent, $("explainHint").textContent]);
}

function finishExplain(text) {
  stopSpeaking();
  stopMic();
  logExplain(text.trim(), explainBefore);
  $("explain").classList.add("hidden");
  if (explainBefore) {
    explainBefore = false;
    $("panel").classList.remove("hidden");
    render();
  } else {
    showFinale();
  }
}

// ---------- Speak instead of typing ----------
// Uses the phone's speech recognition (Chrome on Android). It needs internet; without it,
// or on phones that don't support it, the button stays hidden and students type instead.
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;
let rec = null;

function renderMic() {
  $("micBtn").classList.toggle("hidden", !Recognition || !navigator.onLine);
  $("micBtn").classList.toggle("on", Boolean(rec));
  $("micLabel").textContent = rec ? t().micStop : t().micStart;
}

function stopMic() { if (rec) { rec.stop(); rec = null; renderMic(); } }

$("micBtn").onclick = () => {
  if (rec) { stopMic(); return; }
  stopSpeaking();
  rec = new Recognition();
  rec.lang = VOICE_LANG[lang];
  rec.interimResults = false;
  rec.onresult = (e) => {
    const said = Array.from(e.results).map((x) => x[0].transcript).join(" ").trim();
    const box = $("explainText");
    box.value = (box.value ? box.value.trim() + " " : "") + said;
  };
  rec.onend = () => { rec = null; renderMic(); };
  rec.onerror = () => { rec = null; renderMic(); };
  try { rec.start(); } catch (e) { rec = null; }
  renderMic();
};
$("explainSave").onclick = () => finishExplain($("explainText").value);
$("explainSkip").onclick = () => finishExplain("");

// ---------- Summary ----------

function renderFinale() {
  const n = firstTry.filter(Boolean).length;
  $("finaleScore").textContent = t().score(n, stages.length);
  $("finaleOutcome").textContent = t().outcome(readings);
  $("againBtn").textContent = t().tryAgain(readings);
  // For every question missed on the first try, repeat the hint for the idea the student picked.
  const think = [];
  firstMistake.forEach((i, s) => { if (i !== undefined) think.push(t().stages[s].hints[i]); });
  $("thinkBox").classList.toggle("hidden", think.length === 0);
  $("thinkList").innerHTML = "";
  think.forEach((h) => { const li = document.createElement("li"); li.textContent = h; $("thinkList").appendChild(li); });
}

function showFinale() {
  renderFinale();
  $("panel").classList.add("hidden");
  $("finale").classList.remove("hidden");
  if (readings.dry) makePlant($("sickPlant"), false); // the watered plant recovers
  speak([$("finaleOutcome").textContent, t().firstTry + ":", $("finaleScore").textContent]);
}

function newRun(dry, askBefore = false) {
  readings = newReadings(dry);
  firstTry = [];
  firstMistake = [];
  runId = deviceId + "-" + Date.now().toString(36);
  stage = 0;
  if (askBefore) showExplain(true);
  else render();
}

$("againBtn").onclick = () => {
  $("finale").classList.add("hidden");
  $("panel").classList.remove("hidden");
  newRun(!readings.dry);
};

// ---------- Results on this phone (for teachers and researchers) ----------
// Counts first answers per question and the most common misunderstandings, from the phone's own log.

function csvCell(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function renderResults() {
  const log = store.get("plantDoctorLog", []);
  const first = log.filter((r) => r.attempt === 1);
  const runs = new Set(log.map((r) => r.run)).size;
  const queued = store.get("plantDoctorQueue", []).length;
  let html = `<p class="muted">${runs} run(s), ${log.length} answer(s) on this phone.` +
    (SHEET_URL ? ` ${queued} waiting to upload.` : " Not linked to a Google Sheet yet (see config.js).") + "</p>";
  TEXT.en.stages.forEach((st, s) => {
    const rows = first.filter((r) => r.stage === s + 1);
    const right = rows.filter((r) => r.correct).length;
    const counts = {};
    rows.filter((r) => !r.correct).forEach((r) => { counts[r.mistakeLabel] = (counts[r.mistakeLabel] || 0) + 1; });
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    html += `<div class="res"><div class="res-head"><b>${s + 1}. ${st.name}</b><span>${rows.length ? Math.round((100 * right) / rows.length) : 0}% right first try (${right}/${rows.length})</span></div>`;
    html += top.length ? "<ul>" + top.map(([k, n]) => `<li>${n} × ${k}</li>`).join("") + "</ul>" : `<p class="muted">No mistakes yet.</p>`;
    html += "</div>";
  });
  // Before and after answers in the student's own words, paired by run.
  const esc = (x) => String(x).replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
  const opens = log.filter((r) => r.stage === 0 || r.stage === 6);
  const byRun = {};
  opens.forEach((r) => { (byRun[r.run] = byRun[r.run] || {})[r.stage === 0 ? "before" : "after"] = r.text || ""; });
  const pairs = Object.values(byRun).filter((p) => p.before || p.after);
  const nb = opens.filter((r) => r.stage === 0 && r.text).length, na = opens.filter((r) => r.stage === 6 && r.text).length;
  html += `<div class="res"><div class="res-head"><b>In your own words: before and after</b><span>${nb} before, ${na} after</span></div>`;
  html += pairs.length ? pairs.slice(-8).reverse().map((p) => `<div class="pair"><p><b>Before:</b> ${p.before ? esc(p.before) : "<i>skipped</i>"}</p><p><b>After:</b> ${p.after ? esc(p.after) : "<i>skipped</i>"}</p></div>`).join("") : `<p class="muted">Nothing written yet.</p>`;
  html += "</div>";
  $("resultsBody").innerHTML = html;
}

$("resultsLink").onclick = (e) => { e.preventDefault(); renderResults(); $("results").classList.remove("hidden"); };
$("resultsClose").onclick = () => $("results").classList.add("hidden");
$("resultsCsv").onclick = () => {
  const log = store.get("plantDoctorLog", []);
  if (!log.length) return;
  const cols = [...new Set(log.flatMap((r) => Object.keys(r)))];
  const csv = [cols.join(",")].concat(log.map((r) => cols.map((c) => csvCell(r[c])).join(","))).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
  a.download = `plant-doctor-answers-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
};
$("resultsSend").onclick = () => { sendQueue(); setTimeout(renderResults, 1500); };
$("resultsClear").onclick = () => {
  if ($("resultsClear").dataset.sure !== "1") {
    $("resultsClear").dataset.sure = "1";
    $("resultsClear").textContent = "Tap again to delete";
    return;
  }
  store.set("plantDoctorLog", []);
  $("resultsClear").dataset.sure = "";
  $("resultsClear").textContent = "Delete answers on this phone";
  renderResults();
};

// ---------- Start ----------

applyStaticText();
sendQueue();

const sceneEl = document.querySelector("a-scene");

sceneEl.addEventListener("loaded", () => {
  makePlant($("sickPlant"), true);

  const target = $("target");
  target.addEventListener("targetFound", () => { $("scanHint").classList.add("hidden"); play("hello"); });
  target.addEventListener("targetLost", () => $("scanHint").classList.remove("hidden"));
});

$("startBtn").onclick = () => {
  // Browsers only allow sound after a tap, so the audio starts here.
  try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audio = null; }
  loadVoices();
  renderVoiceBtn();
  $("intro").classList.add("hidden");
  $("topbar").classList.remove("hidden");
  $("panel").classList.remove("hidden");
  $("scanHint").classList.remove("hidden");
  sceneEl.systems["mindar-image-system"].start();
  newRun(Math.random() < 0.5, true);
};

// ---------- Offline ----------
// sw.js stores the app on the phone after the first visit (needs https, e.g. GitHub Pages, or localhost).
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").then(() => navigator.serviceWorker.ready)
    .then(() => $("offlineReady").classList.remove("hidden"))
    .catch(() => {});
}
