/* Lucida Hybrid Personal Intelligence & Experimental Rhythm Layer.
 *
 * Architectural boundary:
 * - ExperimentalRhythmLayer is strictly isolated from CorePersonalizationEngine.
 * - Feature flag `mode`: "hybrid" | "shadow" | "off".
 * - Disabling or removing ExperimentalRhythmLayer leaves all core MVP features intact.
 * - Zero DOM or Firebase dependencies; runs identically in browser & Node tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LucidaIntelligence = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const MODEL_VERSION = "rhythm-exp-v1";
  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const NONE_RECOVERY_TAG = "None";

  function clamp(num, min, max) {
    return Math.min(max, Math.max(min, num));
  }

  function round2(num) {
    return Math.round(num * 100) / 100;
  }

  function toBand(score) {
    if (score <= 2.4) return "low";
    if (score >= 3.6) return "high";
    return "steady";
  }

  function toLocalISODate(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function parseISODateLocal(iso) {
    if (typeof iso !== "string" || !ISO_DATE_RE.test(iso)) return null;
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    return dt;
  }

  // =========================================================================
  // 1. ISOLATED EXPERIMENTAL RHYTHM LAYER (23 / 28 / 33-day exploratory cycles)
  //    Never uses a fallback birthdate; never alters actual user scores.
  // =========================================================================
  const ExperimentalRhythmLayer = {
    modelVersion: MODEL_VERSION,

    computeRhythm(birthISO, targetDate) {
      const dob = parseISODateLocal(birthISO);
      if (!dob) return null;
      const ref = targetDate instanceof Date ? targetDate : new Date();
      const today = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
      const diffDays = Math.floor((today.getTime() - dob.getTime()) / (1000 * 60 * 60 * 24));
      if (!Number.isFinite(diffDays) || diffDays < 0) return null;

      const phys = Math.round(Math.sin((2 * Math.PI * diffDays) / 23) * 100);
      const emot = Math.round(Math.sin((2 * Math.PI * diffDays) / 28) * 100);
      const intel = Math.round(Math.sin((2 * Math.PI * diffDays) / 33) * 100);
      const composite = Math.round((phys + emot + intel) / 3);
      const predScore = round2(clamp(3 + (1.5 * composite) / 100, 1, 5));

      let signal = "steady";
      if (Math.abs(phys) < 14 || Math.abs(emot) < 14) signal = "transition";
      else if (phys <= -35) signal = "phys_low";
      else if (emot <= -35) signal = "emot_low";
      else if (intel >= 35) signal = "intel_high";
      else if (composite >= 30) signal = "overall_high";
      else if (composite <= -25) signal = "overall_low";

      return {
        model_version: MODEL_VERSION,
        phys,
        emot,
        intel,
        composite,
        pred_score: predScore,
        pred_band: toBand(predScore),
        signal
      };
    },

    // Exploratory reflection topics only — warm, curious, non-deterministic, zero "biorhythm" jargon
    buildExploratoryTopic(rhythm, lang) {
      if (!rhythm) return null;
      const ko = lang === "ko";
      const strength = rhythm.signal === "steady" ? 0.42 : 0.82;
      const templates = {
        transition: {
          template_id: "exp_rhythm_transition_v1",
          topic_key: "rhythm_pace",
          headline: ko ? "오늘의 자연스러운 속도를 살펴보세요." : "Notice your natural pace.",
          body: ko
            ? "오늘은 흐름이 미묘하게 바뀌는 느낌을 받을 수도 있어요. 어떤 순간은 가볍게 풀리고 어떤 순간은 유독 에너지를 쓰는지 살펴보면, 나에게 맞는 리듬의 힌트가 보일 수 있어요."
            : "Pay attention to which moments feel effortless today, and which ones ask more of you. They might reveal something about how you work best.",
          tip: ko
            ? "일과 일 사이에 3분 정도 짧은 여백을 두고, 컨디션이 어떻게 달라지는지 가볍게 느껴보세요."
            : "Try leaving a brief 3-minute pause between tasks and notice whether your focus feels steadier."
        },
        phys_low: {
          template_id: "exp_rhythm_phys_v1",
          topic_key: "rhythm_stamina",
          headline: ko ? "초반 에너지 배분을 가볍게 관찰해 보세요." : "Notice how your stamina paces itself today.",
          body: ko
            ? "오늘은 몸의 피로가 평소보다 조금 일찍 신호를 보낼 수도 있어요. 무리해서 속도를 내기보다 작은 휴식이 오후 컨디션에 어떤 차이를 만드는지 지켜보는 날로 삼아보세요."
            : "Today may be a good day to notice when fatigue quietly starts to show up, and whether easing your pace earlier changes how the evening feels.",
          tip: ko
            ? "피곤함이 쌓이기 전에 5분만 자리에서 일어나 가볍게 몸을 풀어보세요."
            : "Step away for a 5-minute stretch before tiredness builds up."
        },
        emot_low: {
          template_id: "exp_rhythm_emot_v1",
          topic_key: "rhythm_sensitivity",
          headline: ko ? "사소한 마찰이 마음에 남는 순간을 눈여겨보세요." : "Notice what quietly tugs at your headspace today.",
          body: ko
            ? "비슷한 상황이라도 유독 신경이 쓰이거나 여운이 길게 남는 날이 있어요. 오늘 어떤 대화나 일정이 내 기분에 영향을 주는지 가볍게 관찰해 보세요."
            : "Some days small frictions linger longer than usual. Notice which interactions or tasks feel heavier today—they often point to your real boundaries.",
          tip: ko
            ? "답답한 순간엔 바로 반응하기보다 10분쯤 숨을 고른 뒤 돌아와 보세요."
            : "If something feels tense, give yourself a 10-minute buffer before replying."
        },
        intel_high: {
          template_id: "exp_rhythm_intel_v1",
          topic_key: "rhythm_clarity",
          headline: ko ? "생각이 유독 또렷해지는 시간대를 찾아보세요." : "Watch for your clearest thinking window today.",
          body: ko
            ? "머리가 가볍고 정리가 잘 되는 순간이 오늘 언제 찾아오는지 살펴보세요. 집중이 자연스럽게 열리는 시간대를 알아두면 중요한 일을 배치하기 훨씬 수월해져요."
            : "Notice when ideas click with less effort today. Spotting your natural clarity window makes it easier to protect time for the work that matters most.",
          tip: ko
            ? "집중이 잘 붙는 40분 뒤에 5분 휴식을 붙여 흐름을 지켜보세요."
            : "Pair one focused 40-minute block with a quick 5-minute reset."
        },
        overall_high: {
          template_id: "exp_rhythm_lift_v1",
          topic_key: "rhythm_momentum",
          headline: ko ? "좋은 흐름을 지켜주는 작은 단서를 찾아보세요." : "Notice what sustains your momentum today.",
          body: ko
            ? "컨디션이 괜찮은 날에는 무엇이 그 흐름을 받쳐주고 있는지 놓치기 쉬워요. 오늘 기분을 가볍게 만들어 준 작은 선택 하나를 기억해 두면 바쁜 날의 힌트가 됩니다."
            : "On steadier days, it is easy to overlook what is quietly working in your favor. Notice one small habit today that helps you stay grounded.",
          tip: ko
            ? "오늘 가장 기분 좋았던 5분을 한 줄로 남겨두면 나중에 큰 힌트가 돼요."
            : "Take mental note of one small moment that gave you a lift today."
        },
        overall_low: {
          template_id: "exp_rhythm_rest_v1",
          topic_key: "rhythm_recovery",
          headline: ko ? "덜어냈을 때 더 나아지는 하루인지 살펴보세요." : "Notice whether doing less gives you more back today.",
          body: ko
            ? "모든 일을 같은 속도로 해내려 할 때보다 꼭 필요한 한두 가지에 집중할 때 오히려 균형이 잡히는 날이 있어요. 오늘 나에게 진짜 필요한 회복이 무엇인지 가볍게 살펴보세요."
            : "Some days go smoother when you trim down to one or two essentials instead of pushing at full speed. Notice what kind of rest actually restores you.",
          tip: ko
            ? "오늘 저녁엔 평소보다 20분 일찍 화면에서 눈을 떼고 쉬어보세요."
            : "Try stepping away from screens 20 minutes earlier tonight and see how tomorrow feels."
        },
        steady: {
          template_id: "exp_rhythm_steady_v1",
          topic_key: "rhythm_pace",
          headline: ko ? "오늘의 자연스러운 속도를 살펴보세요." : "Notice your natural pace.",
          body: ko
            ? "큰 기복이 없는 날일수록 평소 습관이 컨디션에 미치는 차이가 또렷하게 보입니다. 어떤 순간이 가장 편안하고 어떤 순간이 에너지를 쓰는지 가볍게 관찰해 보세요."
            : "Pay attention to which moments feel effortless today, and which ones ask more of you. They might reveal something about how you work best.",
          tip: ko
            ? "오후에 5분만 창밖을 보거나 잠깐 걸으며 컨디션 변화를 느껴보세요."
            : "Take a brief 5-minute break mid-afternoon and notice how your energy responds."
        }
      };
      const picked = templates[rhythm.signal] || templates.steady;
      return {
        ...picked,
        source_type: "initial_rhythm_topic",
        is_exploratory: true,
        evidenceStrength: strength,
        evidence_summary: `exploratory_signal:${rhythm.signal}`
      };
    }
  };

  // =========================================================================
  // 2. CORE PERSONALIZATION ENGINE (Zero hard dependency on Experimental Layer)
  // =========================================================================
  // Deduplicate same-day check-ins (keep latest entry per unique dateISO)
  function deduplicateByDate(entries) {
    const byDate = new Map();
    (entries || []).forEach((e, idx) => {
      if (!e || !(e.emotionScale > 0)) return;
      const key = e.dateISO || e.id || `idx_${idx}`;
      byDate.set(key, e);
    });
    return Array.from(byDate.values()).sort((a, b) =>
      String(a.dateISO || "").localeCompare(String(b.dateISO || ""))
    );
  }

  function diffCalendarDays(isoA, isoB) {
    const a = parseISODateLocal(isoA);
    const b = parseISODateLocal(isoB);
    if (!a || !b) return null;
    return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
  }

  // Separate Calendar Elapsed Day vs Unique Check-in Days, preserving missing dates as null (never imputed)
  function computeDiscoveryCalendar(entries, targetDate) {
    const dedup = deduplicateByDate(entries);
    const uniqueDays = dedup.length;
    const refDate = targetDate instanceof Date ? targetDate : new Date();
    const todayISO = toLocalISODate(refDate);

    if (uniqueDays === 0) {
      return {
        startDateISO: null,
        todayISO,
        calendarDay: 0,
        uniqueDays: 0,
        missingDays: 0,
        dedupEntries: [],
        dailySeries: []
      };
    }

    const datedEntries = dedup.filter((e) => Boolean(parseISODateLocal(e.dateISO)));
    const startDateISO = datedEntries.length ? datedEntries[0].dateISO : todayISO;
    const lastEntryISO = datedEntries.length ? datedEntries[datedEntries.length - 1].dateISO : todayISO;
    const endDateISO = lastEntryISO > todayISO ? lastEntryISO : todayISO;

    const elapsed = diffCalendarDays(startDateISO, endDateISO);
    const calendarDay = elapsed !== null && elapsed >= 0 ? elapsed + 1 : uniqueDays;
    const missingDays = Math.max(0, calendarDay - uniqueDays);

    // Build contiguous calendar-day timeline with explicit null for skipped dates (max 20 recent days for chart)
    const entryMap = new Map();
    datedEntries.forEach((e) => entryMap.set(e.dateISO, e));

    const endDt = parseISODateLocal(endDateISO) || refDate;
    const totalSpan = Math.min(20, calendarDay);
    const dailySeries = [];
    for (let offset = totalSpan - 1; offset >= 0; offset--) {
      const dt = new Date(endDt.getFullYear(), endDt.getMonth(), endDt.getDate() - offset);
      const iso = toLocalISODate(dt);
      const found = entryMap.get(iso) || null;
      dailySeries.push({
        dateISO: iso,
        label: dt.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        emotionScale: found ? found.emotionScale : null,
        isMissing: !found,
        entry: found
      });
    }

    return {
      startDateISO,
      todayISO,
      calendarDay,
      uniqueDays,
      missingDays,
      dedupEntries: dedup,
      dailySeries
    };
  }

  function getUniqueDays(entries) {
    return deduplicateByDate(entries).length;
  }

  function getTaggedDays(entries) {
    const dedup = deduplicateByDate(entries);
    let count = 0;
    dedup.forEach((e) => {
      const drains = Array.isArray(e.drainTags) ? e.drainTags : [];
      const recs = Array.isArray(e.recoveryTags) ? e.recoveryTags.filter((t) => t !== NONE_RECOVERY_TAG) : [];
      const legacy = Array.isArray(e.actionTags) ? e.actionTags.filter((t) => t !== NONE_RECOVERY_TAG) : [];
      if (drains.length > 0 || recs.length > 0 || legacy.length > 0) count += 1;
    });
    return count;
  }

  function computeReadinessTier(entries, confirmedCount, targetDate) {
    const dedup = deduplicateByDate(entries);
    const cal = computeDiscoveryCalendar(dedup, targetDate);
    const uniqueDays = cal.uniqueDays;
    const calendarDay = cal.calendarDay;
    const taggedDays = getTaggedDays(dedup);
    const scores = dedup.map((e) => e.emotionScale);
    const scoreSpread = scores.length ? Math.max(...scores) - Math.min(...scores) : 0;
    const confirmed = Number(confirmedCount || 0);

    // Tier graduation considers actual unique check-in count + data quality (not calendar age alone)
    if (uniqueDays >= 15) {
      return {
        tier: 3,
        wInit: 0.0,
        wActual: 1.0,
        uniqueDays,
        calendarDay,
        missingDays: cal.missingDays,
        taggedDays,
        scoreSpread,
        confirmedCount: confirmed,
        hasSufficientEvidence: taggedDays >= 6 && scoreSpread >= 1,
        milestoneEn: "Your Personal Insights",
        milestoneKo: "나만의 인사이트"
      };
    }
    if (uniqueDays >= 10 && (taggedDays >= 6 || confirmed >= 2)) {
      return {
        tier: 2,
        wInit: 0.05,
        wActual: 0.95,
        uniqueDays,
        calendarDay,
        missingDays: cal.missingDays,
        taggedDays,
        scoreSpread,
        confirmedCount: confirmed,
        hasSufficientEvidence: taggedDays >= 5,
        milestoneEn: "Your Emerging Patterns",
        milestoneKo: "드러나기 시작한 패턴"
      };
    }
    if (uniqueDays >= 5 && taggedDays >= 3) {
      return {
        tier: 1,
        wInit: 0.15,
        wActual: 0.85,
        uniqueDays,
        calendarDay,
        missingDays: cal.missingDays,
        taggedDays,
        scoreSpread,
        confirmedCount: confirmed,
        hasSufficientEvidence: taggedDays >= 3,
        milestoneEn: "Your First Discovery",
        milestoneKo: "첫 번째 발견"
      };
    }
    return {
      tier: 0,
      wInit: 0.30,
      wActual: 0.70,
      uniqueDays,
      calendarDay,
      missingDays: cal.missingDays,
      taggedDays,
      scoreSpread,
      confirmedCount: confirmed,
      hasSufficientEvidence: uniqueDays >= 1,
      milestoneEn: "Today's Observation",
      milestoneKo: "오늘의 관찰"
    };
  }

  // Strictly causal pre-check-in model snapshot (uses ONLY entries strictly before targetISO)
  function buildCausalPreCheckinModels({
    entries,
    targetDate,
    birthDate,
    useBirthdate,
    mode = "hybrid",
    rhythmLayer = ExperimentalRhythmLayer
  }) {
    const refDate = targetDate instanceof Date ? targetDate : new Date();
    const targetISO = toLocalISODate(refDate);
    const targetWeekday = refDate.getDay();

    const prior = deduplicateByDate(
      (entries || []).filter((e) => e && e.emotionScale > 0 && (!e.dateISO || e.dateISO < targetISO))
    );

    const uniqueDaysBefore = getUniqueDays(prior);

    // Model 0: Naive Baseline (prior cumulative mean)
    let naiveModel = null;
    if (prior.length > 0) {
      const mean = prior.reduce((s, e) => s + e.emotionScale, 0) / prior.length;
      const pred = round2(clamp(mean, 1, 5));
      naiveModel = {
        pred_score: pred,
        pred_band: toBand(pred),
        basis: "prior_mean",
        sample_days: prior.length
      };
    }

    // Model 1: Experimental Biorhythm (isolated, only if active & user opted in with valid birthdate)
    const allowExp = mode !== "off" && Boolean(useBirthdate) && Boolean(parseISODateLocal(birthDate)) && rhythmLayer;
    const expModel = allowExp ? rhythmLayer.computeRhythm(birthDate, refDate) : null;

    // Model 2: Personal Data Model (recent trend + weekday baseline + prior-day rebound)
    let personalModel = null;
    if (prior.length >= 1) {
      const recent = prior.slice(-3);
      const weights = recent.length === 3 ? [0.2, 0.3, 0.5] : recent.length === 2 ? [0.35, 0.65] : [1.0];
      const trendScore = recent.reduce((s, e, idx) => s + e.emotionScale * weights[idx], 0);

      const sameDayEntries = prior.filter((e) => {
        const dt = parseISODateLocal(e.dateISO);
        return dt && dt.getDay() === targetWeekday;
      });

      const basisParts = ["recent_trend"];
      let combined = trendScore;

      if (sameDayEntries.length >= 2) {
        const wdAvg = sameDayEntries.reduce((s, e) => s + e.emotionScale, 0) / sameDayEntries.length;
        combined = combined * 0.65 + wdAvg * 0.35;
        basisParts.push("weekday_avg");
      }

      // Check historical next-day delta when prior day shared recovery tags
      const lastEntry = prior[prior.length - 1];
      const lastRecs = Array.isArray(lastEntry.recoveryTags)
        ? lastEntry.recoveryTags.filter((t) => t !== NONE_RECOVERY_TAG)
        : [];
      if (lastRecs.length > 0 && prior.length >= 3) {
        const deltas = [];
        for (let i = 0; i < prior.length - 1; i++) {
          const e = prior[i];
          const next = prior[i + 1];
          // Only count true consecutive calendar days (missing days stay null, never stitched across gaps)
          if (diffCalendarDays(e.dateISO, next.dateISO) !== 1) continue;
          const recs = Array.isArray(e.recoveryTags) ? e.recoveryTags : [];
          if (recs.some((r) => lastRecs.includes(r))) {
            deltas.push(next.emotionScale - e.emotionScale);
          }
        }
        if (deltas.length >= 1) {
          const avgDelta = deltas.reduce((a, b) => a + b, 0) / deltas.length;
          combined += clamp(avgDelta * 0.35, -0.6, 0.6);
          basisParts.push("recovery_rebound");
        }
      }

      const pred = round2(clamp(combined, 1, 5));
      personalModel = {
        pred_score: pred,
        pred_band: toBand(pred),
        basis: basisParts.join("+"),
        sample_days: prior.length
      };
    }

    return {
      model_version: MODEL_VERSION,
      experiment_mode: mode,
      use_birthdate: Boolean(useBirthdate),
      has_birthdate: Boolean(parseISODateLocal(birthDate)),
      predicted_at: new Date().toISOString(),
      date_iso: targetISO,
      unique_days_before: uniqueDaysBefore,
      models: {
        naive_baseline: naiveModel,
        experimental_biorhythm: expModel,
        personal_data: personalModel
      }
    };
  }

  function computeNoveltyAndAffinity(candidate, recentObservations) {
    const recent = Array.isArray(recentObservations) ? recentObservations : [];
    const last5 = recent.slice(0, 5);
    const last1 = recent[0] || null;
    const last7 = recent.slice(0, 7);

    let novelty = 1.0;
    if (last5.some((r) => r && r.template_id === candidate.template_id)) {
      novelty = 0.0; // hard cooldown within 5 entries
    } else if (last1 && last1.topic_key === candidate.topic_key) {
      novelty = 0.35; // avoid consecutive same topic
    }

    let affinity = 1.0;
    const topicFeedback = last7.filter((r) => r && r.topic_key === candidate.topic_key && r.feedback);
    if (topicFeedback.length > 0) {
      const latestFb = topicFeedback[0].feedback;
      if (latestFb === "match") affinity = 1.25;
      else if (latestFb === "miss") affinity = 0.45;
    }

    return { novelty, affinity };
  }

  // Daily Observation selector combining Actual Personal Context + (optional, decaying) Exploratory Rhythm Topic
  function selectDailyObservation({
    entries,
    analysis,
    recentObservations = [],
    lang = "en",
    mode = "hybrid",
    birthDate = "",
    useBirthdate = false,
    targetDate = new Date(),
    tagLabelFn = (t) => t,
    calendarContext = null,
    rhythmLayer = ExperimentalRhythmLayer
  }) {
    const ko = lang === "ko";
    const refDate = targetDate instanceof Date ? targetDate : new Date();
    const targetISO = toLocalISODate(refDate);
    // Exclude today's already-recorded entry from cooldown/affinity so same-day re-renders (tab switch, lang toggle, 1-Tap) stay stable
    const priorRecent = (recentObservations || []).filter((r) => r && (!r.date_iso || r.date_iso !== targetISO));
    const valid = deduplicateByDate(entries);
    const confirmedCount = priorRecent.filter((r) => r && r.feedback === "match").length;
    const readiness = computeReadinessTier(valid, confirmedCount, refDate);

    const latest = valid[valid.length - 1] || null;
    const prev = valid.length >= 2 ? valid[valid.length - 2] : null;
    const score = latest ? latest.emotionScale : 3;
    const drains = latest && Array.isArray(latest.drainTags) ? latest.drainTags : [];
    const recoveries = latest && Array.isArray(latest.recoveryTags)
      ? latest.recoveryTags.filter((t) => t !== NONE_RECOVERY_TAG)
      : [];
    const topDrain = drains[0] || null;
    const topRec = recoveries[0] || null;

    const candidates = [];

    // 1) Real calendar context (ONLY when real calendar data is actually present — never fabricated)
    if (calendarContext && calendarContext.backToBackCount >= 2) {
      candidates.push({
        template_id: "cal_back_to_back_v1",
        topic_key: "calendar_load",
        source_type: "calendar_context",
        is_exploratory: false,
        evidenceStrength: 0.96,
        evidence_summary: `calendar_b2b:${calendarContext.backToBackCount}`,
        headline: ko ? "오늘은 일정이 촘촘하게 이어져 있어요." : "A day that asks a lot of you.",
        body: ko
          ? "오후 일정 사이 여유가 거의 없네요. 일의 양 자체보다 잦은 전환이 에너지를 더 빼앗고 있는 건 아닐까요?"
          : "Your afternoon has little space between meetings. Could it be the constant switching, rather than the amount of work, that leaves you feeling drained?",
        tip: ko
          ? "일정 사이 3분만 자리를 비우고 숨을 고르는 것만으로도 전환 피로가 달라질 수 있어요."
          : "Even a 3-minute breather between commitments can soften context-switching fatigue."
      });
    }

    // 2) Repeated Personal Pattern (Day 5+ with real recurring evidence)
    if (readiness.uniqueDays >= 5 && analysis) {
      const topBooster = (analysis.boosters || []).find((b) => b.count >= 2 && b.lift >= 0.35);
      if (topBooster) {
        const bLabel = tagLabelFn(topBooster.tag);
        candidates.push({
          template_id: `repeat_booster_${topBooster.tag.toLowerCase().replace(/\s+/g, "_")}`,
          topic_key: "repeated_recovery",
          source_type: "repeated_pattern",
          is_exploratory: false,
          evidenceStrength: readiness.uniqueDays >= 10 ? 0.96 : 0.88,
          evidence_summary: `booster:${topBooster.tag}:n=${topBooster.count}:lift=${topBooster.lift.toFixed(1)}`,
          headline: ko ? "반복해서 좋아지는 흐름이 보이기 시작해요." : "A helpful pattern is starting to repeat.",
          body: ko
            ? `최근 기록에서 '${bLabel}'이(가) 있었던 날(${topBooster.count}일)은 평소보다 더 나은 체크인으로 이어졌어요. 오늘도 그 흐름이 이어지는지 살펴볼 좋은 기회예요.`
            : `On several recent days, ${bLabel} was followed by a better check-in. Today could be another opportunity to see whether that pattern holds.`,
          tip: ko
            ? `짧게라도 '${bLabel}'을(를) 챙겼을 때 기분 변화를 가볍게 느껴보세요.`
            : `Notice whether even a brief version of ${bLabel} shifts your afternoon energy.`
        });
      }

      const topTrigger = (analysis.triggers || []).find((t) => t.count >= 2 && t.lift <= -0.35);
      if (topTrigger) {
        const tLabel = tagLabelFn(topTrigger.tag);
        candidates.push({
          template_id: `repeat_drain_${topTrigger.tag.toLowerCase().replace(/\s+/g, "_")}`,
          topic_key: "repeated_drain",
          source_type: "repeated_pattern",
          is_exploratory: false,
          evidenceStrength: 0.9,
          evidence_summary: `drain:${topTrigger.tag}:n=${topTrigger.count}:lift=${topTrigger.lift.toFixed(1)}`,
          headline: ko ? "비슷한 상황에서 에너지가 더 쓰이고 있어요." : "A recurring demand is showing up in your logs.",
          body: ko
            ? `최근 체크인에서 '${tLabel}'이(가) 있었던 날(${topTrigger.count}일)은 평소보다 에너지가 더 낮게 기록됐어요. 오늘은 그 사이에 작은 여백을 두면 달라지는지 살펴보세요.`
            : `Your recent check-ins suggest that days with ${tLabel} may be more demanding for you. Notice whether a little extra space makes a difference today.`,
          tip: ko
            ? `'${tLabel}'이(가) 겹치는 날엔 하루 목표를 한 가지 덜어내는 것만으로도 부담이 줄어요.`
            : `On days with ${tLabel}, easing one non-essential task can help protect your baseline.`
        });
      }
    }

    // 3) Day 3+ User Feedback Follow-up (references prior confirmed observation)
    const lastConfirmed = priorRecent.find((r) => r && r.feedback === "match");
    if (readiness.uniqueDays >= 3 && lastConfirmed) {
      candidates.push({
        template_id: `followup_${lastConfirmed.topic_key || "general"}_v1`,
        topic_key: "feedback_followup",
        source_type: "feedback_followup",
        is_exploratory: false,
        evidenceStrength: 0.84,
        evidence_summary: `prior_match:${lastConfirmed.topic_key}`,
        headline: ko ? "이전 관찰이 오늘도 이어지는지 살펴보세요." : "Checking in on what resonated recently.",
        body: ko
          ? (topDrain
              ? `며칠 전 공감하셨던 흐름처럼, 오늘도 '${tagLabelFn(topDrain)}'이(가) 컨디션에 영향을 주고 있네요. 어제와 비교해 어떤 작은 차이가 느껴지나요?`
              : `며칠 전 공감하셨던 관찰 이후로 오늘 체크인은 ${score}/5로 기록됐어요. 비슷한 상황에서도 내 반응이 조금 달라졌는지 살펴보세요.`)
          : (topDrain
              ? `Building on what resonated earlier, ${tagLabelFn(topDrain)} showed up again today (${score}/5). Notice whether a small pause changes how the rest of the day lands.`
              : `Following up on what felt accurate recently, today landed at ${score}/5. Notice what quietly helped—or got in the way—compared to earlier this week.`),
        tip: ko
          ? "지난번과 달라진 한 가지만 떠올려 봐도 나만의 패턴이 훨씬 선명해져요."
          : "Spotting even one small difference from earlier this week sharpens your personal patterns."
      });
    }

    // 4) Current Shift (Day 2+: clear delta from yesterday or 3-day slide/lift)
    if (prev) {
      const delta = score - prev.emotionScale;
      if (delta <= -1) {
        candidates.push({
          template_id: "shift_down_v1",
          topic_key: "energy_shift",
          source_type: "current_shift",
          is_exploratory: false,
          evidenceStrength: delta <= -2 ? 0.94 : 0.78,
          evidence_summary: `delta:${delta}`,
          headline: ko ? "어제보다 에너지가 한 단계 내려왔어요." : "Your energy dipped compared to yesterday.",
          body: ko
            ? (topDrain
                ? `어제(${prev.emotionScale}/5)보다 오늘(${score}/5) 에너지가 내려왔고 '${tagLabelFn(topDrain)}'이(가) 함께 기록됐어요. 무리해서 속도를 유지하기보다 페이스를 낮추는 편이 회복에 도움이 될 수 있어요.`
                : `어제(${prev.emotionScale}/5)보다 오늘(${score}/5) 컨디션이 조금 가라앉았네요. 오늘 하루 중 유독 부담이 컸던 지점이 어디였는지 가볍게 돌아보세요.`)
            : (topDrain
                ? `Today (${score}/5) feels lower than yesterday (${prev.emotionScale}/5), alongside ${tagLabelFn(topDrain)}. Easing your pace early might serve you better than pushing through.`
                : `Today (${score}/5) sits lower than yesterday (${prev.emotionScale}/5). Notice which part of the day quietly asked the most from you.`),
          tip: ko
            ? (topRec ? `오늘 챙긴 '${tagLabelFn(topRec)}'이(가) 내일 반등으로 이어지는지 함께 지켜볼게요.` : "잠시 화면에서 눈을 떼고 5분만 호흡을 고르는 것부터 시작해 보세요.")
            : (topRec ? `We'll watch whether ${tagLabelFn(topRec)} helps your energy rebound tomorrow.` : "Start small—a 5-minute break away from screens can reset the pace.")
        });
      } else if (delta >= 1) {
        candidates.push({
          template_id: "shift_up_v1",
          topic_key: "energy_shift",
          source_type: "current_shift",
          is_exploratory: false,
          evidenceStrength: delta >= 2 ? 0.9 : 0.74,
          evidence_summary: `delta:+${delta}`,
          headline: ko ? "어제보다 한결 가벼운 흐름이에요." : "Your energy lifted from yesterday.",
          body: ko
            ? (topRec
                ? `어제(${prev.emotionScale}/5)보다 오늘(${score}/5) 컨디션이 올라왔고 '${tagLabelFn(topRec)}'이(가) 함께 있었네요. 이런 작은 전환이 내 회복 스위치일지도 몰라요.`
                : `어제(${prev.emotionScale}/5)보다 오늘(${score}/5) 흐름이 좋아졌어요. 어제와 오늘 사이에 달라진 작은 조건 하나가 무엇이었는지 떠올려 보세요.`)
            : (topRec
                ? `Today (${score}/5) moved up from yesterday (${prev.emotionScale}/5), with ${tagLabelFn(topRec)} in the mix. That might be a clue to what reliably lifts you.`
                : `Today (${score}/5) feels brighter than yesterday (${prev.emotionScale}/5). What small shift between yesterday and today might have helped?`),
          tip: ko
            ? "좋아진 날의 작은 조건을 기억해 두면 컨디션이 떨어지는 날에 바로 써먹을 수 있어요."
            : "Noting what helped on an upward day gives you a playbook for heavier days."
        });
      }
    }

    // 5) Current Drain / Recovery Context (real tags chosen today)
    if (topDrain) {
      const dLabel = tagLabelFn(topDrain);
      candidates.push({
        template_id: `ctx_drain_${topDrain.toLowerCase().replace(/\s+/g, "_")}`,
        topic_key: "drain_context",
        source_type: "drain_context",
        is_exploratory: false,
        evidenceStrength: score <= 2 ? 0.86 : 0.62,
        evidence_summary: `today_drain:${topDrain}`,
        headline: ko ? "오늘 에너지를 가장 많이 쓴 지점이 보여요." : "Something quietly asked a lot of you today.",
        body: ko
          ? `'${dLabel}'이(가) 오늘 컨디션(${score}/5)에 부담을 주었네요. 힘든 일 자체보다 그 뒤에 바로 다음 일로 넘어가는 흐름이 피로를 키우는 건 아닐까요?`
          : `${dLabel} showed up alongside today's ${score}/5 check-in. Could it be moving straight to the next demand—without a short reset—that makes it feel heavier?`,
        tip: ko
          ? (topRec ? `오늘 선택한 '${tagLabelFn(topRec)}'을(를) 짧은 회복 루틴으로 다시 써봐도 좋아요.` : "부담이 컸던 일 직후에 딱 5분만 전환 시간을 만들어 보세요.")
          : (topRec ? `See if ${tagLabelFn(topRec)} helps take the edge off before the day wraps up.` : "Try placing a 5-minute transition right after your heaviest block.")
      });
    }

    if (topRec) {
      const rLabel = tagLabelFn(topRec);
      candidates.push({
        template_id: `ctx_rec_${topRec.toLowerCase().replace(/\s+/g, "_")}`,
        topic_key: "recovery_context",
        source_type: "recovery_context",
        is_exploratory: false,
        evidenceStrength: score >= 4 ? 0.78 : 0.56,
        evidence_summary: `today_recovery:${topRec}`,
        headline: ko ? "오늘 나를 받쳐준 작은 회복이 있었네요." : "A small reset showed up in your day.",
        body: ko
          ? `오늘(${score}/5) '${rLabel}'이(가) 하루 흐름에 들어와 있었어요. 이런 짧은 행동이 실제로 내 기분과 집중력을 얼마나 바꿔주는지 며칠간 함께 살펴볼게요.`
          : `${rLabel} was part of your day (${score}/5). Over the next few check-ins, we can see whether it consistently makes a difference for you.`,
        tip: ko
          ? `'${rLabel}'을(를) 바쁜 날에도 5분 버전으로 꺼낼 수 있게 기억해 두세요.`
          : `Keep a 5-minute version of ${rLabel} handy for busier days ahead.`
      });
    }

    // 6) Safe Open Reflection fallback (Always available, grounded & non-prescriptive)
    candidates.push({
      template_id: "open_pace_reflection_v1",
      topic_key: "open_reflection",
      source_type: "open_reflection",
      is_exploratory: false,
      evidenceStrength: 0.34,
      evidence_summary: `baseline_score:${score}`,
      headline: ko ? "오늘의 자연스러운 속도를 살펴보세요." : "Notice your natural pace.",
      body: ko
        ? "오늘 어떤 순간은 힘들이지 않고 흘러갔고, 어떤 순간은 유독 에너지를 썼는지 가볍게 떠올려 보세요. 작은 차이들이 나만의 리듬을 알려주는 첫 단서가 됩니다."
        : "Pay attention to which moments feel effortless today, and which ones ask more of you. They might reveal something about how you work best.",
      tip: ko
        ? "오늘 하루 중 가장 편안했던 10분을 떠올려 보는 것만으로도 충분해요."
        : "Notice one 10-minute stretch today that felt genuinely steady."
    });

    // 7) Optional Experimental Rhythm Exploratory Topic (Hybrid mode only, decaying weight, never Day 15+)
    const allowHybridTopic =
      mode === "hybrid" &&
      Boolean(useBirthdate) &&
      readiness.wInit > 0 &&
      Boolean(parseISODateLocal(birthDate)) &&
      rhythmLayer;

    if (allowHybridTopic) {
      const rhythm = rhythmLayer.computeRhythm(birthDate, targetDate);
      const expTopic = rhythmLayer.buildExploratoryTopic(rhythm, lang);
      if (expTopic) candidates.push(expTopic);
    }

    // Score & pick winning topic deterministically
    const scored = candidates.map((c) => {
      const tierWeight = c.is_exploratory ? readiness.wInit : readiness.wActual;
      const { novelty, affinity } = computeNoveltyAndAffinity(c, priorRecent);
      const rawScore = tierWeight * c.evidenceStrength * affinity;
      const finalScore = rawScore * novelty;
      return { candidate: c, finalScore, rawScore, novelty, affinity, tierWeight };
    });

    scored.sort((a, b) => (b.finalScore - a.finalScore) || (b.rawScore - a.rawScore));
    const winner = scored[0].candidate;

    return {
      headline: winner.headline,
      body: winner.body,
      tip: winner.tip,
      template_id: winner.template_id,
      topic_key: winner.topic_key,
      source_type: winner.source_type,
      rhythm_exposed: Boolean(winner.is_exploratory),
      evidence_summary: winner.evidence_summary,
      readiness
    };
  }

  // Day 5+ Action Card headline: ALWAYS 100% Actual Personal Data (never Experimental Rhythm)
  function buildPersonalEnergyHeadline({ entries, analysis, lang = "en", tagLabelFn = (t) => t }) {
    const ko = lang === "ko";
    const valid = deduplicateByDate(entries);
    const kicker = ko ? "내 데이터 기반 흐름" : "From Your Recent Logs";

    // Check recent 3-day downward trend
    if (valid.length >= 3) {
      const last3 = valid.slice(-3);
      if (last3[2].emotionScale < last3[1].emotionScale && last3[1].emotionScale <= last3[0].emotionScale) {
        return {
          kicker,
          title: ko ? "최근 3일 에너지가 완만히 내려오고 있어요" : "Your energy has eased down over the last 3 check-ins"
        };
      }
    }

    // Check top recurring drain
    const topDrain = analysis && analysis.triggers && analysis.triggers[0];
    const latest = valid[valid.length - 1];
    if (topDrain && latest && Array.isArray(latest.drainTags) && latest.drainTags.includes(topDrain.tag)) {
      return {
        kicker,
        title: ko
          ? `'${tagLabelFn(topDrain.tag)}'이(가) 있었던 날 · 짧은 회복 제안`
          : `After ${tagLabelFn(topDrain.tag)} · A reset worth trying`
      };
    }

    // Check top recovery pair or booster
    const topBooster = analysis && analysis.boosters && analysis.boosters[0];
    if (topBooster && topBooster.count >= 2) {
      return {
        kicker,
        title: ko
          ? `최근 기록에서 반응이 좋았던 회복 흐름`
          : `What has tended to lift your recent days`
      };
    }

    return {
      kicker,
      title: ko ? "누적 기록을 바탕으로 한 오늘의 제안" : "A gentle suggestion from your logs"
    };
  }

  // Offline / QA evaluation metrics for comparing Model 0 / Model 1 / Model 2
  function evaluateShadowLogs(records) {
    const rows = (records || []).filter((r) => r && typeof r.actual_score === "number" && r.models);
    const modelKeys = ["naive_baseline", "experimental_biorhythm", "personal_data"];

    function summarize(subset) {
      const out = { count: subset.length, models: {} };
      for (const mk of modelKeys) {
        const pairs = subset.filter((r) => r.models[mk] && typeof r.models[mk].pred_score === "number");
        if (pairs.length === 0) {
          out.models[mk] = { n: 0, mae: null, dipRecall: null, dipPrecision: null, dipF1: null };
          continue;
        }
        const mae = round2(pairs.reduce((s, r) => s + Math.abs(r.actual_score - r.models[mk].pred_score), 0) / pairs.length);
        let tp = 0, fp = 0, fn = 0;
        pairs.forEach((r) => {
          const actualLow = r.actual_score <= 2;
          const predLow = r.models[mk].pred_band === "low" || r.models[mk].pred_score <= 2.4;
          if (actualLow && predLow) tp++;
          else if (!actualLow && predLow) fp++;
          else if (actualLow && !predLow) fn++;
        });
        const recall = tp + fn > 0 ? round2(tp / (tp + fn)) : null;
        const precision = tp + fp > 0 ? round2(tp / (tp + fp)) : null;
        const f1 = recall !== null && precision !== null && recall + precision > 0
          ? round2((2 * precision * recall) / (precision + recall))
          : null;
        out.models[mk] = { n: pairs.length, mae, dipRecall: recall, dipPrecision: precision, dipF1: f1 };
      }
      // Lift vs naive baseline (positive means better than naive MAE)
      const naiveMae = out.models.naive_baseline.mae;
      if (naiveMae !== null) {
        for (const mk of ["experimental_biorhythm", "personal_data"]) {
          out.models[mk].maeLiftVsNaive = out.models[mk].mae !== null ? round2(naiveMae - out.models[mk].mae) : null;
        }
      }
      return out;
    }

    return {
      overall: summarize(rows),
      byPeriod: {
        day1_4: summarize(rows.filter((r) => (r.day_number || 1) <= 4)),
        day5_9: summarize(rows.filter((r) => (r.day_number || 1) >= 5 && (r.day_number || 1) <= 9)),
        day10_15: summarize(rows.filter((r) => (r.day_number || 1) >= 10))
      },
      byExposure: {
        unexposed_shadow: summarize(rows.filter((r) => !(r.observation && r.observation.rhythm_exposed))),
        rhythm_exposed: summarize(rows.filter((r) => Boolean(r.observation && r.observation.rhythm_exposed)))
      }
    };
  }

  return {
    MODEL_VERSION,
    ExperimentalRhythmLayer,
    deduplicateByDate,
    diffCalendarDays,
    computeDiscoveryCalendar,
    computeReadinessTier,
    buildCausalPreCheckinModels,
    selectDailyObservation,
    buildPersonalEnergyHeadline,
    evaluateShadowLogs
  };
});
