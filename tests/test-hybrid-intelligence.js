"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const rootDir = path.resolve(__dirname, "..");
const intel = require(path.join(rootDir, "experimental-rhythm.js"));
const {
  ExperimentalRhythmLayer,
  deduplicateByDate,
  computeDiscoveryCalendar,
  computeReadinessTier,
  buildCausalPreCheckinModels,
  selectDailyObservation,
  buildPersonalEnergyHeadline,
  buildProgressiveDiscovery,
  buildYouDecodedReport,
  evaluateShadowLogs
} = intel;

// ---------------------------------------------------------------------------
// 1. Calendar Elapsed Day vs Unique Check-in Days + Missing Null Gaps + Dedup
// ---------------------------------------------------------------------------
{
  // 7 calendar days (Jan 1..Jan 7), only 5 unique check-ins (Jan 3 & Jan 6 skipped) + duplicate Jan 2
  const entries = [
    { id: "e1", dateISO: "2027-01-01", emotionScale: 4, drainTags: [], recoveryTags: ["Nature"] },
    { id: "e2a", dateISO: "2027-01-02", emotionScale: 2, drainTags: ["Workload"], recoveryTags: [] },
    { id: "e2b", dateISO: "2027-01-02", emotionScale: 3, drainTags: ["Workload"], recoveryTags: ["Coffee"] }, // same-day duplicate
    { id: "e4", dateISO: "2027-01-04", emotionScale: 2, drainTags: ["Heavy meetings"], recoveryTags: [] },
    { id: "e5", dateISO: "2027-01-05", emotionScale: 4, drainTags: [], recoveryTags: ["Nature"] },
    { id: "e7", dateISO: "2027-01-07", emotionScale: 3, drainTags: [], recoveryTags: ["Exercise"] }
  ];
  const cal = computeDiscoveryCalendar(entries, new Date(2027, 0, 7));
  assert.equal(cal.calendarDay, 7, "Expected Day 7 of 15");
  assert.equal(cal.uniqueDays, 5, "Duplicate same-day check-in must not inflate uniqueDays");
  assert.equal(cal.missingDays, 2, "Expected 2 skipped calendar days");
  assert.equal(cal.dailySeries.length, 7);
  // Verify skipped days Jan 3 and Jan 6 stay null (never imputed)
  const jan3 = cal.dailySeries.find((d) => d.dateISO === "2027-01-03");
  const jan6 = cal.dailySeries.find((d) => d.dateISO === "2027-01-06");
  const jan2 = cal.dailySeries.find((d) => d.dateISO === "2027-01-02");
  assert.equal(jan3.emotionScale, null);
  assert.equal(jan3.isMissing, true);
  assert.equal(jan6.emotionScale, null);
  assert.equal(jan6.isMissing, true);
  assert.equal(jan2.emotionScale, 3, "Same-day dedup should retain latest score");
  assert.equal(deduplicateByDate(entries).length, 5);
}

// ---------------------------------------------------------------------------
// 2. Tier Graduation by Unique Check-ins + Data Quality (not calendar age alone)
// ---------------------------------------------------------------------------
{
  // Calendar Day 10, but only 3 unique days -> stays Tier 0
  const sparse3 = [
    { dateISO: "2027-01-01", emotionScale: 3, drainTags: ["Workload"], recoveryTags: [] },
    { dateISO: "2027-01-05", emotionScale: 4, drainTags: [], recoveryTags: ["Nature"] },
    { dateISO: "2027-01-10", emotionScale: 2, drainTags: ["Poor sleep"], recoveryTags: [] }
  ];
  const t0 = computeReadinessTier(sparse3, 0, new Date(2027, 0, 10));
  assert.equal(t0.calendarDay, 10);
  assert.equal(t0.uniqueDays, 3);
  assert.equal(t0.tier, 0);
  assert.equal(t0.wInit, 0.30);
  assert.equal(t0.wActual, 0.70);

  // 5 unique days, but only 1 tagged day -> stays Tier 0 (quality gate)
  const lowQuality5 = [1, 2, 3, 4, 5].map((d) => ({
    dateISO: `2027-01-0${d}`,
    emotionScale: 3,
    drainTags: d === 1 ? ["Workload"] : [],
    recoveryTags: []
  }));
  assert.equal(computeReadinessTier(lowQuality5, 0, new Date(2027, 0, 5)).tier, 0);

  // 5 unique days with 3+ tagged days -> Tier 1 (15% / 85%)
  const good5 = [1, 2, 3, 4, 5].map((d) => ({
    dateISO: `2027-01-0${d}`,
    emotionScale: d % 2 ? 4 : 2,
    drainTags: d % 2 ? [] : ["Heavy meetings"],
    recoveryTags: d % 2 ? ["Nature"] : []
  }));
  const t1 = computeReadinessTier(good5, 0, new Date(2027, 0, 5));
  assert.equal(t1.tier, 1);
  assert.equal(t1.wInit, 0.15);
  assert.equal(t1.wActual, 0.85);
  assert.equal(t1.milestoneEn, "Your First Discovery");

  // 10 unique days with 6+ tagged days -> Tier 2 (5% / 95%)
  const good10 = Array.from({ length: 10 }, (_, i) => ({
    dateISO: `2027-01-${String(i + 1).padStart(2, "0")}`,
    emotionScale: i % 2 ? 4 : 2,
    drainTags: i % 2 ? [] : ["Workload"],
    recoveryTags: i % 2 ? ["Nature"] : []
  }));
  const t2 = computeReadinessTier(good10, 0, new Date(2027, 0, 10));
  assert.equal(t2.tier, 2);
  assert.equal(t2.wInit, 0.05);
  assert.equal(t2.wActual, 0.95);
  assert.equal(t2.milestoneEn, "Your Emerging Patterns");

  // 15 unique days -> Tier 3 (0% / 100%)
  const good15 = Array.from({ length: 15 }, (_, i) => ({
    dateISO: `2027-01-${String(i + 1).padStart(2, "0")}`,
    emotionScale: i % 2 ? 4 : 2,
    drainTags: i % 2 ? [] : ["Workload"],
    recoveryTags: i % 2 ? ["Nature"] : []
  }));
  const t3 = computeReadinessTier(good15, 0, new Date(2027, 0, 15));
  assert.equal(t3.tier, 3);
  assert.equal(t3.wInit, 0.0);
  assert.equal(t3.wActual, 1.0);
  assert.equal(t3.hasSufficientEvidence, true);
  assert.equal(t3.milestoneEn, "Your Personal Insights");

  // 15 unique days with flat identical scores & no tags -> Tier 3 but hasSufficientEvidence = false (no fabrication)
  const flat15 = Array.from({ length: 15 }, (_, i) => ({
    dateISO: `2027-01-${String(i + 1).padStart(2, "0")}`,
    emotionScale: 3,
    drainTags: [],
    recoveryTags: []
  }));
  assert.equal(computeReadinessTier(flat15, 0, new Date(2027, 0, 15)).hasSufficientEvidence, false);
}

// ---------------------------------------------------------------------------
// 3. ExperimentalRhythmLayer Isolation, Zero Default DOB & Zero Biorhythm Jargon
// ---------------------------------------------------------------------------
{
  assert.equal(ExperimentalRhythmLayer.computeRhythm("", new Date(2027, 0, 1)), null);
  assert.equal(ExperimentalRhythmLayer.computeRhythm(null, new Date(2027, 0, 1)), null);
  assert.equal(ExperimentalRhythmLayer.computeRhythm("not-a-date", new Date(2027, 0, 1)), null);

  const r = ExperimentalRhythmLayer.computeRhythm("1991-06-04", new Date(2027, 0, 5));
  assert(r && r.phys >= -100 && r.phys <= 100);
  assert(r.pred_score >= 1 && r.pred_score <= 5);

  for (const lang of ["en", "ko"]) {
    const topic = ExperimentalRhythmLayer.buildExploratoryTopic(r, lang);
    assert(topic && topic.headline && topic.body && topic.tip);
    assert(!/biorhythm|바이오리듬/i.test(topic.headline + topic.body + topic.tip));
  }
}

// ---------------------------------------------------------------------------
// 4. Feature Flags (hybrid / shadow / off) & Settings Birthdate Usage Toggle
// ---------------------------------------------------------------------------
{
  const day1Entry = [{ dateISO: "2027-01-05", emotionScale: 3, drainTags: [], recoveryTags: [] }];
  const refDate = new Date(2027, 0, 5);

  // Hybrid + birthdate + enabled -> exploratory topic eligible on neutral Day 1
  const obsHybrid = selectDailyObservation({
    entries: day1Entry,
    analysis: { boosters: [], triggers: [] },
    recentObservations: [],
    lang: "en",
    mode: "hybrid",
    birthDate: "1991-06-04",
    useBirthdate: true,
    targetDate: refDate
  });
  assert(obsHybrid.headline && obsHybrid.body);

  // Shadow mode -> never exposes rhythm topic in UI, but still computes Model 1 in shadow snapshot
  const obsShadow = selectDailyObservation({
    entries: day1Entry,
    analysis: { boosters: [], triggers: [] },
    recentObservations: [],
    lang: "en",
    mode: "shadow",
    birthDate: "1991-06-04",
    useBirthdate: true,
    targetDate: refDate
  });
  assert.equal(obsShadow.rhythm_exposed, false);

  const shadowPre = buildCausalPreCheckinModels({
    entries: [],
    targetDate: refDate,
    birthDate: "1991-06-04",
    useBirthdate: true,
    mode: "shadow"
  });
  assert(shadowPre.models.experimental_biorhythm !== null);

  // Off mode -> excludes Model 1 completely & works cleanly even with rhythmLayer = null
  const offPre = buildCausalPreCheckinModels({
    entries: [],
    targetDate: refDate,
    birthDate: "1991-06-04",
    useBirthdate: true,
    mode: "off",
    rhythmLayer: null
  });
  assert.equal(offPre.models.experimental_biorhythm, null);

  // Settings toggle OFF (useBirthdate: false) -> excludes future rhythm calculation even if birthdate exists
  const pausedPre = buildCausalPreCheckinModels({
    entries: [],
    targetDate: refDate,
    birthDate: "1991-06-04",
    useBirthdate: false,
    mode: "hybrid"
  });
  assert.equal(pausedPre.models.experimental_biorhythm, null);

  const pausedObs = selectDailyObservation({
    entries: day1Entry,
    analysis: { boosters: [], triggers: [] },
    recentObservations: [],
    lang: "en",
    mode: "hybrid",
    birthDate: "1991-06-04",
    useBirthdate: false,
    targetDate: refDate
  });
  assert.equal(pausedObs.rhythm_exposed, false);

  // Day 15 (Tier 3) -> rhythm influence strictly 0%
  const fifteenDays = Array.from({ length: 15 }, (_, i) => ({
    dateISO: `2027-01-${String(i + 1).padStart(2, "0")}`,
    emotionScale: 3,
    drainTags: [],
    recoveryTags: []
  }));
  const day15Obs = selectDailyObservation({
    entries: fifteenDays,
    analysis: { boosters: [], triggers: [] },
    recentObservations: [],
    lang: "en",
    mode: "hybrid",
    birthDate: "1991-06-04",
    useBirthdate: true,
    targetDate: new Date(2027, 0, 15)
  });
  assert.equal(day15Obs.rhythm_exposed, false);
}

// ---------------------------------------------------------------------------
// 5. Anti-Repetition, Feedback Learning, EN/KR Logic Parity & No Calendar Fabrication
// ---------------------------------------------------------------------------
{
  const twoDays = [
    { dateISO: "2027-01-01", emotionScale: 4, drainTags: [], recoveryTags: ["Nature"] },
    { dateISO: "2027-01-02", emotionScale: 2, drainTags: ["Heavy meetings"], recoveryTags: [] }
  ];
  const obsEn = selectDailyObservation({
    entries: twoDays,
    analysis: { boosters: [], triggers: [] },
    recentObservations: [],
    lang: "en",
    mode: "hybrid",
    birthDate: "",
    useBirthdate: false,
    targetDate: new Date(2027, 0, 2)
  });
  const obsKo = selectDailyObservation({
    entries: twoDays,
    analysis: { boosters: [], triggers: [] },
    recentObservations: [],
    lang: "ko",
    mode: "hybrid",
    birthDate: "",
    useBirthdate: false,
    targetDate: new Date(2027, 0, 2)
  });
  assert.equal(obsEn.template_id, obsKo.template_id, "EN and KO must pick identical logic/template");
  assert.equal(obsEn.topic_key, obsKo.topic_key);
  assert.equal(obsEn.source_type, obsKo.source_type);
  assert(!/Quarterly Presentation|calendar/i.test(obsEn.body));

  // Same-day re-render stability: recording today's observation must NOT cause today's card to flip
  const obsSameDayRerender = selectDailyObservation({
    entries: twoDays,
    analysis: { boosters: [], triggers: [] },
    recentObservations: [{ date_iso: "2027-01-02", template_id: obsEn.template_id, topic_key: obsEn.topic_key, feedback: null }],
    lang: "en",
    mode: "hybrid",
    birthDate: "",
    useBirthdate: false,
    targetDate: new Date(2027, 0, 2)
  });
  assert.equal(obsSameDayRerender.template_id, obsEn.template_id, "Same-day re-render must keep identical observation");

  // Repeat prevention: placing obsEn.template_id on a PRIOR date must pick a DIFFERENT template today
  const obsNext = selectDailyObservation({
    entries: twoDays,
    analysis: { boosters: [], triggers: [] },
    recentObservations: [{ date_iso: "2027-01-01", template_id: obsEn.template_id, topic_key: obsEn.topic_key, feedback: "miss" }],
    lang: "en",
    mode: "hybrid",
    birthDate: "",
    useBirthdate: false,
    targetDate: new Date(2027, 0, 2)
  });
  assert.notEqual(obsNext.template_id, obsEn.template_id, "Anti-repetition must exclude recently used template");

  // Day 5+ Action Card headline is 100% personal data (never depends on birthdate)
  const h1 = buildPersonalEnergyHeadline({
    entries: [
      { dateISO: "2027-01-01", emotionScale: 4 },
      { dateISO: "2027-01-02", emotionScale: 3 },
      { dateISO: "2027-01-03", emotionScale: 2 }
    ],
    analysis: { boosters: [], triggers: [] },
    lang: "en"
  });
  assert(h1.title.includes("last 3 check-ins"));
}

// ---------------------------------------------------------------------------
// 6. Causal Pre-Check-in Snapshot (Zero Data Leakage) & Metric Evaluator
// ---------------------------------------------------------------------------
{
  const entriesWithToday = [
    { dateISO: "2027-01-01", emotionScale: 4, drainTags: [], recoveryTags: ["Nature"] },
    { dateISO: "2027-01-02", emotionScale: 4, drainTags: [], recoveryTags: ["Nature"] },
    { dateISO: "2027-01-03", emotionScale: 1, drainTags: ["Workload"], recoveryTags: [] } // TODAY — must NOT leak!
  ];
  const pre = buildCausalPreCheckinModels({
    entries: entriesWithToday,
    targetDate: new Date(2027, 0, 3),
    birthDate: "1991-06-04",
    useBirthdate: true,
    mode: "hybrid"
  });
  assert.equal(pre.unique_days_before, 2, "Today's entry must be strictly excluded before check-in");
  assert.equal(pre.models.naive_baseline.pred_score, 4, "Naive baseline must equal mean of prior days only (4.0)");
  assert.equal(pre.models.personal_data.pred_score, 4, "Personal model must not leak today's score 1");

  // Missing calendar days must NOT be stitched as next-day rebound in causal personal model
  const gappedEntries = [
    { dateISO: "2027-01-01", emotionScale: 2, drainTags: [], recoveryTags: ["Nature"] },
    { dateISO: "2027-01-04", emotionScale: 5, drainTags: [], recoveryTags: [] }, // 3-day gap!
    { dateISO: "2027-01-05", emotionScale: 3, drainTags: [], recoveryTags: ["Nature"] }
  ];
  const preGapped = buildCausalPreCheckinModels({
    entries: gappedEntries,
    targetDate: new Date(2027, 0, 6),
    birthDate: "",
    useBirthdate: false,
    mode: "hybrid"
  });
  assert(!preGapped.models.personal_data.basis.includes("recovery_rebound"), "Skipped calendar days must not trigger next-day recovery rebound");

  const evalSummary = evaluateShadowLogs([
    {
      day_number: 2,
      actual_score: 2,
      observation: { rhythm_exposed: false },
      models: {
        naive_baseline: { pred_score: 4.0, pred_band: "high" },
        experimental_biorhythm: { pred_score: 2.2, pred_band: "low" },
        personal_data: { pred_score: 2.4, pred_band: "low" }
      }
    },
    {
      day_number: 6,
      actual_score: 4,
      observation: { rhythm_exposed: false },
      models: {
        naive_baseline: { pred_score: 3.0, pred_band: "steady" },
        experimental_biorhythm: { pred_score: 3.1, pred_band: "steady" },
        personal_data: { pred_score: 3.8, pred_band: "high" }
      }
    }
  ]);
  assert.equal(evalSummary.overall.count, 2);
  assert.equal(evalSummary.overall.models.personal_data.dipRecall, 1);
  assert.equal(evalSummary.overall.models.naive_baseline.dipRecall, 0);
  assert(evalSummary.overall.models.personal_data.maeLiftVsNaive > 0);
  assert.equal(evalSummary.byPeriod.day1_4.count, 1);
  assert.equal(evalSummary.byPeriod.day5_9.count, 1);
  assert.equal(evalSummary.byExposure.unexposed_shadow.count, 2);
}

// ---------------------------------------------------------------------------
// 7. app.html & app-config.js Syntax, Brand Language, Simplified DOB UX Checks
// ---------------------------------------------------------------------------
{
  const appHtml = fs.readFileSync(path.join(rootDir, "app.html"), "utf8");
  const cfgJs = fs.readFileSync(path.join(rootDir, "app-config.js"), "utf8");

  // Syntax check inline scripts in app.html
  const re = /<script([^>]*)>([\s\S]*?)<\/script>/g;
  let m;
  let scriptCount = 0;
  while ((m = re.exec(appHtml))) {
    const code = m[2].trim();
    if (code) {
      new vm.Script(code);
      scriptCount += 1;
    }
  }
  assert(scriptCount >= 1);

  // Config check
  assert(cfgJs.includes('biorhythmMode: "hybrid"'));

  // Brand language guardrails (zero corporate/OS/manual jargon in customer UI)
  assert(!appHtml.includes("Personal Operating Manual"), "Personal Operating Manual must be removed from app.html");
  assert(!appHtml.includes("Manual v1.0"), "Manual v1.0 must be removed from app.html");
  assert(!appHtml.includes("나 사용 설명서"), "나 사용 설명서 must be removed from app.html");
  assert(!appHtml.includes("Lucida · Beta Cloud"), "Beta Cloud label must be replaced with Lucida");
  assert(!appHtml.includes("Quarterly Presentation"), "Mock calendar events must not exist");

  // Day 1 Self-Belief + Optional Birthdate UX (zero pre-selection!) & Settings toggle
  assert(appHtml.includes("How well do you know yourself?"));
  assert(appHtml.includes("Start with what you believe works for you."));
  assert(appHtml.includes("Not sure yet"));
  assert(appHtml.includes('id="belief-drain-other-input"'));
  assert(appHtml.includes('id="belief-recovery-other-input"'));
  assert(appHtml.includes('id="modal-dob-intro"'));
  assert(appHtml.includes('id="toggle-use-birthdate"'));
  assert(!appHtml.includes('id="input-birthdate-card"'), "Birthdate must not be inside check-in input view");
  assert(!appHtml.includes('id="home-inline-birthdate"'), "No birthdate lock/inline prompt on Home view");

  // Section 7 Bug Fix Regression Checks
  assert(!appHtml.includes("highMeetingEntries"), "highMeetingEntries ReferenceError bug must be completely removed");
  assert(!appHtml.includes("|| 'Nature'"), "Blind Nature fallback must not exist");
  assert(!appHtml.includes('type="date"'), "Native type=date must not exist anywhere in app.html (use language-aware 3-select picker)");
  assert(appHtml.includes("isSimulating"), "Dev simulator must isolate real user state");
  assert(appHtml.includes('id="btn-exit-sim"'), "Dev toolbar must include Exit Sim button");

  // A-ha 3-button, Closed Loop, You, Decoded., PNG/PDF Export
  assert(appHtml.includes("This is new to me."));
  assert(appHtml.includes("I already knew this."));
  assert(appHtml.includes("This doesn't feel like me."));
  assert(appHtml.includes("You, Decoded."));
  assert(appHtml.includes("Your personal blueprint for living better."));
  assert(appHtml.includes("exportYouDecodedPng"));
  assert(appHtml.includes("@media print"));

  // 1-Tap feedback copy & Chart.js spanGaps: false
  assert(appHtml.includes("That sounds like me."));
  assert(appHtml.includes("Not quite."));
  assert(appHtml.includes("제 이야기 같아요."));
  assert(appHtml.includes("조금 다른 것 같아요."));
  assert(appHtml.includes("spanGaps: false"));
}

// ---------------------------------------------------------------------------
// 8. Day 1-4 Anchor+Lens Fusion, Memo Continuity & Closed Loop Auto-Detection
// ---------------------------------------------------------------------------
{
  // Closed-loop auto-detection when today's check-in already includes accepted try tag
  const clEntries = [
    { dateISO: "2027-01-01", emotionScale: 2, drainTags: ["Heavy meetings"], recoveryTags: ["Coffee"] },
    { dateISO: "2027-01-02", emotionScale: 4, drainTags: [], recoveryTags: ["Nature"], shortComment: "Walked outside" }
  ];
  const obsAuto = selectDailyObservation({
    entries: clEntries,
    analysis: { boosters: [], triggers: [] },
    recentObservations: [],
    pendingTryAction: { tag: "Nature", acceptedDateISO: "2027-01-01" },
    lang: "en",
    mode: "hybrid",
    birthDate: "",
    useBirthdate: false,
    targetDate: new Date(2027, 0, 2)
  });
  assert.equal(obsAuto.source_type, "closed_loop_auto");
  assert.equal(obsAuto.source_badge, "logs");
  assert.equal(obsAuto.rhythm_exposed, false);

  // Exploratory badge clearly marked whenever hybrid exploratory prompt is used
  const neutralDay1 = [{ dateISO: "2027-01-05", emotionScale: 3, drainTags: [], recoveryTags: [] }];
  const obsExp = selectDailyObservation({
    entries: neutralDay1,
    analysis: { boosters: [], triggers: [] },
    recentObservations: [],
    lang: "en",
    mode: "hybrid",
    birthDate: "1991-06-04",
    useBirthdate: true,
    targetDate: new Date(2027, 0, 5)
  });
  assert.equal(obsExp.source_badge, "exploratory");
  assert.equal(obsExp.rhythm_exposed, true);
}

// ---------------------------------------------------------------------------
// 9. Day 5/10/15 Progressive Discovery, Self-Belief Contrast, A-ha Filtering & No Fabrication
// ---------------------------------------------------------------------------
{
  const contrastEntries = [
    { dateISO: "2027-01-01", emotionScale: 3, drainTags: ["Heavy meetings"], recoveryTags: ["Coffee"] },
    { dateISO: "2027-01-02", emotionScale: 2, drainTags: ["Heavy meetings"], recoveryTags: ["Nature"] },
    { dateISO: "2027-01-03", emotionScale: 4, drainTags: [], recoveryTags: ["Nature"] },
    { dateISO: "2027-01-04", emotionScale: 3, drainTags: ["Workload"], recoveryTags: ["Coffee"] },
    { dateISO: "2027-01-05", emotionScale: 2, drainTags: ["Workload"], recoveryTags: ["Nature"] },
    { dateISO: "2027-01-06", emotionScale: 4, drainTags: [], recoveryTags: ["Nature"] }
  ];
  const readiness = computeReadinessTier(contrastEntries, 0, new Date(2027, 0, 6));
  const progWithBelief = buildProgressiveDiscovery({
    entries: contrastEntries,
    analysis: { readiness, boosters: [{ tag: "Nature", count: 4, avg: 3.0, lift: 0.2 }], triggers: [] },
    selfBelief: { expectedDrain: "Workload", expectedRecovery: "Coffee" },
    ahaHistory: [],
    lang: "en"
  });
  assert(progWithBelief.day5 && progWithBelief.day5.hasDiscovery);
  assert.equal(progWithBelief.day5.kind, "belief_contrast_nextday");
  assert.equal(progWithBelief.day5.comparison.left.title, "Coffee");
  assert.equal(progWithBelief.day5.comparison.right.title, "Nature");
  assert(!/validated/i.test(progWithBelief.day5.evidenceNote), "Must never claim validated on small samples");

  // Skipped Self-Belief (null) must NEVER fabricate "YOU EXPECTED" contrast
  const progSkippedBelief = buildProgressiveDiscovery({
    entries: contrastEntries,
    analysis: { readiness, boosters: [], triggers: [] },
    selfBelief: null,
    ahaHistory: [],
    lang: "en"
  });
  assert(progSkippedBelief.day5 && progSkippedBelief.day5.kind !== "belief_contrast_nextday", "Skipped Self-Belief must never fabricate expectation contrast");

  // A-ha "off" rating must remove dismissed discovery on next evaluation
  const dismissedId = progWithBelief.day5.id;
  const progAfterOff = buildProgressiveDiscovery({
    entries: contrastEntries,
    analysis: { readiness, boosters: [], triggers: [] },
    selfBelief: { expectedDrain: "Workload", expectedRecovery: "Coffee" },
    ahaHistory: [{ discovery_id: dismissedId, tag: "Nature", rating: "off", accuracy: false, novelty: false }],
    lang: "en"
  });
  assert(!progAfterOff.day5 || progAfterOff.day5.id !== dismissedId, "Dismissed A-ha discovery must be excluded");

  // Flat / thin data -> honest no-discovery state (never fabricates)
  const flat5 = [1, 2, 3, 4, 5].map((d) => ({
    dateISO: `2027-01-0${d}`,
    emotionScale: 3,
    drainTags: ["Workload"],
    recoveryTags: ["Coffee"]
  }));
  const progFlat = buildProgressiveDiscovery({
    entries: flat5,
    analysis: { readiness: computeReadinessTier(flat5, 0, new Date(2027, 0, 5)), boosters: [], triggers: [] },
    selfBelief: { expectedDrain: "Workload", expectedRecovery: "Coffee" },
    ahaHistory: [],
    lang: "en"
  });
  assert.equal(progFlat.day5.hasDiscovery, false, "Flat identical data must not fabricate a discovery");

  // Day 10 activeSpotlight MUST prioritize the newest unlocked Day 10 discovery over Day 5
  const rich10 = [
    { dateISO: "2027-01-01", emotionScale: 3, drainTags: ["Heavy meetings"], recoveryTags: ["Coffee"] },
    { dateISO: "2027-01-02", emotionScale: 2, drainTags: ["Heavy meetings", "Overthinking"], recoveryTags: ["Nature"] },
    { dateISO: "2027-01-03", emotionScale: 4, drainTags: [], recoveryTags: ["Nature", "Small win"] },
    { dateISO: "2027-01-04", emotionScale: 3, drainTags: ["Workload"], recoveryTags: ["Coffee"] },
    { dateISO: "2027-01-05", emotionScale: 2, drainTags: ["Heavy meetings"], recoveryTags: ["Nature"] },
    { dateISO: "2027-01-06", emotionScale: 5, drainTags: [], recoveryTags: ["Nature"] },
    { dateISO: "2027-01-07", emotionScale: 2, drainTags: ["Poor sleep"], recoveryTags: ["None"] },
    { dateISO: "2027-01-08", emotionScale: 2, drainTags: ["Workload"], recoveryTags: ["Warm bath"] },
    { dateISO: "2027-01-09", emotionScale: 4, drainTags: [], recoveryTags: ["Exercise"] },
    { dateISO: "2027-01-10", emotionScale: 3, drainTags: ["Heavy meetings"], recoveryTags: ["Coffee"] }
  ];
  const prog10 = buildProgressiveDiscovery({
    entries: rich10,
    analysis: { readiness: computeReadinessTier(rich10, 0, new Date(2027, 0, 10)), boosters: [], triggers: [] },
    selfBelief: { expectedDrain: "Workload", expectedRecovery: "Coffee" },
    ahaHistory: [],
    lang: "en"
  });
  assert(prog10.day5 && prog10.day5.hasDiscovery);
  assert(prog10.day10 && prog10.day10.hasDiscovery);
  assert.notEqual(prog10.day5.id, prog10.day10.id, "Day 10 discovery must be distinct from Day 5");
  assert.equal(prog10.activeSpotlight.milestone, "day10", "Day 10 spotlight must prioritize the newest unlocked Day 10 discovery");
}

// ---------------------------------------------------------------------------
// 10. Day 15 "You, Decoded." Report — 4 Sections, Still Emerging & 0% Biorhythm
// ---------------------------------------------------------------------------
{
  // Sparse data -> Still Emerging (never blind Nature default!)
  const sparse3 = [
    { dateISO: "2027-01-01", emotionScale: 3, drainTags: [], recoveryTags: [] },
    { dateISO: "2027-01-02", emotionScale: 3, drainTags: [], recoveryTags: [] },
    { dateISO: "2027-01-03", emotionScale: 3, drainTags: [], recoveryTags: [] }
  ];
  const sparseReport = buildYouDecodedReport({
    entries: sparse3,
    analysis: { readiness: computeReadinessTier(sparse3, 0, new Date(2027, 0, 3)), boosters: [], triggers: [] },
    lang: "en"
  });
  assert.equal(sparseReport.title, "You, Decoded.");
  assert.equal(sparseReport.biorhythmWeight, 0);
  assert.equal(sparseReport.typeSection.id, "still_emerging");
  assert.equal(sparseReport.discoveries.length, 3);
  assert(sparseReport.discoveries.every((d) => d.status === "insufficient"));

  // Full 15-day report with a 1-day missing gap -> unlocked, 4 complete sections, EN/KR parity
  const rich15 = Array.from({ length: 15 }, (_, i) => {
    const dayNum = i >= 6 ? i + 2 : i + 1; // skip Jan 7 (1 missing day)
    return {
      dateISO: `2027-01-${String(dayNum).padStart(2, "0")}`,
      emotionScale: i % 3 === 0 ? 2 : i % 3 === 1 ? 4 : 5,
      drainTags: i % 3 === 0 ? ["Heavy meetings"] : [],
      recoveryTags: i % 3 === 0 ? ["Nature"] : i % 3 === 1 ? ["Nature", "Small win"] : ["Coffee"]
    };
  });
  const rEn = buildYouDecodedReport({
    entries: rich15,
    analysis: {
      readiness: computeReadinessTier(rich15, 2, new Date(2027, 0, 16)),
      boosters: [{ tag: "Nature", count: 10, avg: 3.6, lift: 0.4 }],
      triggers: [{ tag: "Heavy meetings", count: 5, avg: 2.0, lift: -1.6 }]
    },
    selfBelief: { expectedDrain: "Workload", expectedRecovery: "Coffee" },
    lang: "en"
  });
  const rKo = buildYouDecodedReport({
    entries: rich15,
    analysis: {
      readiness: computeReadinessTier(rich15, 2, new Date(2027, 0, 16)),
      boosters: [{ tag: "Nature", count: 10, avg: 3.6, lift: 0.4 }],
      triggers: [{ tag: "Heavy meetings", count: 5, avg: 2.0, lift: -1.6 }]
    },
    selfBelief: { expectedDrain: "Workload", expectedRecovery: "Coffee" },
    lang: "ko"
  });
  assert.equal(rEn.isUnlocked, true);
  assert.equal(rEn.uniqueDays, 15);
  assert.equal(rEn.missingDays, 1);
  assert.equal(rEn.biorhythmWeight, 0);
  assert.equal(rEn.typeSection.id, rKo.typeSection.id, "EN/KR type classification must match");
  assert.equal(rEn.discoveries.length, 3);
  assert(rEn.formula && rEn.formula.whenDrained && rEn.growth && rEn.growth.leanInto);

  // Custom Self-Belief ("Other" free text) produces honest comparison without fabricating numeric score
  const customDay5 = buildProgressiveDiscovery({
    entries: rich15.slice(0, 6),
    selfBelief: { expectedDrain: null, expectedDrainCustom: "Commuting", expectedRecovery: null, expectedRecoveryCustom: "Music" },
    ahaHistory: [],
    lang: "en"
  });
  assert(customDay5.day5 && customDay5.day5.hasDiscovery);
  assert.equal(customDay5.day5.comparison.left.title, "Music");
  assert.equal(customDay5.day5.comparison.left.metric, "Custom", "Must never fabricate numeric score for custom free-text Self-Belief");

  // Day 1-4 Birthdate Unified Angle-Matrix: single cohesive observation (no glued 2-line stack), varying by birthdate lens
  const day1Conflict = [{ dateISO: "2027-01-02", emotionScale: 2, drainTags: ["Conflict"], recoveryTags: ["Quiet time"] }];
  const obsNoDob = selectDailyObservation({
    entries: day1Conflict,
    analysis: { boosters: [], triggers: [] },
    recentObservations: [],
    mode: "hybrid",
    birthDate: "",
    useBirthdate: false,
    targetDate: new Date(2027, 0, 2),
    lang: "ko"
  });
  const obsClarityDob = selectDailyObservation({
    entries: day1Conflict,
    analysis: { boosters: [], triggers: [] },
    recentObservations: [],
    mode: "hybrid",
    birthDate: "1995-08-19",
    useBirthdate: true,
    targetDate: new Date(2027, 0, 2),
    lang: "ko"
  });
  const obsEmotDob = selectDailyObservation({
    entries: day1Conflict,
    analysis: { boosters: [], triggers: [] },
    recentObservations: [],
    mode: "hybrid",
    birthDate: "1993-02-14",
    useBirthdate: true,
    targetDate: new Date(2027, 0, 2),
    lang: "ko"
  });
  assert.equal(obsNoDob.rhythm_blended, false);
  assert.equal(obsClarityDob.rhythm_blended, true, "Birthdate lens must select unified angle variant");
  assert.equal(obsClarityDob.rhythm_exposed, true);
  assert(!obsClarityDob.body.includes("\n"), "Unified observation must be 1 cohesive observation, not two stacked lines");
  assert.notEqual(obsClarityDob.headline, obsEmotDob.headline, "Different birthdate cycles should surface distinct unified perspectives");
}

console.log("ALL HYBRID PERSONAL INTELLIGENCE, PROGRESSIVE DISCOVERY & YOU DECODED TESTS PASSED (1-10).");
