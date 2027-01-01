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

  // Simplified Day 1 optional birthdate UX & Settings toggle
  assert(appHtml.includes("Getting to know you better."));
  assert(appHtml.includes("A little more about you can help Lucida explore the patterns that make you unique."));
  assert(appHtml.includes('id="modal-dob-intro"'));
  assert(appHtml.includes('id="toggle-use-birthdate"'));
  assert(!appHtml.includes('id="input-birthdate-card"'), "Birthdate must not be inside check-in input view");
  assert(!appHtml.includes('id="home-inline-birthdate"'), "No birthdate lock/inline prompt on Home view");

  // 1-Tap feedback copy & Chart.js spanGaps: false
  assert(appHtml.includes("That sounds like me."));
  assert(appHtml.includes("Not quite."));
  assert(appHtml.includes("제 이야기 같아요."));
  assert(appHtml.includes("조금 다른 것 같아요."));
  assert(appHtml.includes("spanGaps: false"));
}

console.log("ALL HYBRID PERSONAL INTELLIGENCE & REGRESSION TESTS PASSED (1-7).");
