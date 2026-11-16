// Plant Doctor: collects students' answers in this Google Sheet.
// Free, no server. Setup (about 10 minutes) is in the README, "Collect answers in a Google Sheet".
//
// Each row is one answer. "attempt" 1 is the student's first try at that question; "correct" is 1 or 0.
// Stages 0 and 6 are the open "in your own words" question, before and after the activity:
// attempt 0, no right answer, the words in "text".
// "mistake" says which misunderstanding a wrong answer shows (see MISTAKES in app.js).

const SHEET = "Answers";
const HEAD = ["id", "time", "device", "run", "class", "lang", "stage", "attempt", "choice", "choiceText",
  "correct", "mistake", "mistakeLabel", "seconds", "moisture", "ph", "soil", "voice", "text"];

// The app sends answers here.
function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = answersSheet();
    const last = sh.getLastRow();
    const seen = new Set(last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues().flat() : []);
    const rows = (data.rows || [])
      .filter((r) => r && r.id && !seen.has(r.id)) // skip answers already saved
      .map((r) => HEAD.map((h) => (h === "correct" && r[h] !== "" ? (r[h] ? 1 : 0) : r[h] === undefined || r[h] === null ? "" : r[h])));
    if (rows.length) sh.getRange(last + 1, 1, rows.length, HEAD.length).setValues(rows);
    return out({ ok: true, added: rows.length });
  } finally {
    lock.releaseLock();
  }
}

// Opening the web app link in a browser just says it is working.
function doGet() {
  return out({ ok: true, rows: Math.max(answersSheet().getLastRow() - 1, 0) });
}

// Run this once from the editor (Run > setup). It makes the Answers tab and a Summary tab
// that counts first-try results and the most common mistakes for each question.
function setup() {
  answersSheet();
  const ss = SpreadsheetApp.getActive();
  const sum = ss.getSheetByName("Summary") || ss.insertSheet("Summary");
  sum.clear();
  sum.getRange("A1").setValue("First try: answers and right answers per question").setFontWeight("bold");
  sum.getRange("A2").setFormula(
    "=QUERY(Answers!A:S, \"select G, count(A), sum(K) where H = 1 group by G label G 'Question', count(A) 'First answers', sum(K) 'Right'\", 1)");
  sum.getRange("E1").setValue("Most common mistakes on the first try").setFontWeight("bold");
  sum.getRange("E2").setFormula(
    "=QUERY(Answers!A:S, \"select G, M, count(A) where H = 1 and K = 0 group by G, M order by G, count(A) desc label G 'Question', M 'Misunderstanding', count(A) 'Students'\", 1)");
  sum.getRange("I1").setValue("Same mistake in more than one question (e.g. droop-thirst in Q3 and Q5)").setFontWeight("bold");
  sum.getRange("I2").setFormula(
    "=QUERY(Answers!A:S, \"select L, count(A) where H = 1 and K = 0 group by L order by count(A) desc label L 'Mistake code', count(A) 'Times'\", 1)");
  sum.getRange("L1").setValue("In your own words, before (0) and after (6), paired by run. Score each 0-2 by hand").setFontWeight("bold");
  sum.getRange("L2").setFormula(
    "=QUERY(Answers!A:S, \"select D, E, F, G, S where (G = 0 or G = 6) and S <> '' order by D, G label D 'Run', E 'Class', F 'Language', G 'Before 0 / After 6', S 'What the student wrote'\", 1)");
}

function answersSheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.appendRow(HEAD);
    sh.setFrozenRows(1);
  }
  return sh;
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
