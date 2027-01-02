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
      if (Math.abs(phys) < 12 || Math.abs(emot) < 12) signal = "transition";
      else if (emot <= -22) signal = "emot_low";
      else if (phys <= -22) signal = "phys_low";
      else if (intel >= 25) signal = "intel_high";
      else if (composite >= 20) signal = "overall_high";
      else if (composite <= -18) signal = "overall_low";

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

    // Exploratory reflection topics only — concise, curious, non-deterministic, zero "biorhythm" jargon
    // Harmonizes softly with today's check-in score (todayScore) so birthdate lens NEVER clashes with a low/tough day
    buildExploratoryTopic(rhythm, lang, todayScore = null) {
      if (!rhythm) return null;
      const ko = lang === "ko";
      const isLowDay = typeof todayScore === "number" && todayScore <= 2;
      const isHighDay = typeof todayScore === "number" && todayScore >= 4;
      const strength = rhythm.signal === "steady" ? 0.42 : 0.82;
      const templates = {
        transition: {
          template_id: "exp_rhythm_transition_v1",
          topic_key: "rhythm_pace",
          headline: ko ? "작은 속도 변화가 유독 크게 느껴질 수 있는 날." : "A subtle shift in pace may stand out today.",
          body: ko
            ? "오늘은 사소한 리듬 변화에도 평소보다 예민하게 반응하기 쉬운 전환 구간일 수 있어요. 어떤 순간이 가볍게 풀렸는지 눈여겨보세요."
            : "Today may be a subtle transition point where small shifts in pace feel more noticeable than usual.",
          lensQuestion: isLowDay
            ? (ko
                ? "특히 오늘은 작은 자극에도 리듬이 쉽게 흔들리는 전환 구간일 수 있어, 평소보다 여백이 더 필요했을 가능성이 커요."
                : "Today may be a sensitive transition point where small demands feel heavier—needing extra margin makes sense.")
            : (ko
                ? "오늘은 사소한 리듬 변화에도 평소보다 예민하게 반응하기 쉬운 전환 구간일 수 있어요."
                : "Today may be a subtle transition point where small shifts in pace feel more noticeable than usual."),
          tip: ko
            ? "일과 일 사이에 3분 정도 짧은 여백을 두고 변화를 느껴보세요."
            : "Try a 3-minute pause between tasks and notice if focus steadies."
        },
        phys_low: {
          template_id: "exp_rhythm_phys_v1",
          topic_key: "rhythm_stamina",
          headline: ko ? "체력이 평소보다 조금 일찍 떨어질 수 있는 날." : "Your stamina may pace a little lower today.",
          body: ko
            ? "특히 오늘은 몸의 에너지가 평소보다 조금 일찍 바닥나기 쉬운 흐름일 수 있어요. 피로가 쌓이기 전에 속도를 살짝 늦춰보세요."
            : "Your physical stamina may dip a bit earlier than usual today—easing off before fatigue builds could help.",
          lensQuestion: isHighDay
            ? (ko
                ? "기분은 괜찮지만 몸의 체력은 평소보다 빨리 소진될 수 있는 흐름이라, 저녁 페이스를 살짝 아껴두면 좋아요."
                : "Mood is steady, yet physical stamina may dip earlier than usual today—saving a little pace for tonight could help.")
            : (ko
                ? "특히 오늘은 몸의 에너지가 평소보다 조금 일찍 바닥나기 쉬운 흐름일 수 있어, 더 무리하지 않는 편이 잘 맞을 거예요."
                : "Your physical stamina may dip a bit earlier than usual today—easing off before fatigue builds could help."),
          tip: ko
            ? "피곤함이 쌓이기 전에 5분만 자리에서 일어나 몸을 풀어보세요."
            : "Step away for a 5-minute stretch before tiredness builds up."
        },
        emot_low: {
          template_id: "exp_rhythm_emot_v1",
          topic_key: "rhythm_sensitivity",
          headline: ko ? "작은 여운이 평소보다 오래 남을 수 있는 날." : "Small frictions may linger a bit longer today.",
          body: ko
            ? "오늘은 사소한 대화나 마찰의 여운이 평소보다 조금 더 오래 남는 날일 수 있어요. 유독 걸리는 지점이 있다면 내 경계선의 힌트일지도 몰라요."
            : "Small frictions or tense moments may linger a little longer in your headspace today—they often point to your real boundaries.",
          lensQuestion: isLowDay
            ? (ko
                ? "특히 오늘은 감정적 여운이 평소보다 오래 남기 쉬운 흐름일 수 있어, 당장 결론을 내리지 않는 편이 편할 수 있어요."
                : "Emotional residue may linger a bit longer today—giving yourself space before deciding anything can help.")
            : (ko
                ? "오늘은 사소한 대화나 마찰의 여운이 평소보다 조금 더 오래 남는 날일 수 있어요."
                : "Small frictions or tense moments may linger a little longer in your headspace today."),
          tip: ko
            ? "답답한 순간엔 바로 반응하기보다 10분쯤 숨을 고른 뒤 돌아와 보세요."
            : "If something feels tense, give yourself a 10-minute buffer before replying."
        },
        intel_high: {
          template_id: "exp_rhythm_intel_v1",
          topic_key: "rhythm_clarity",
          headline: ko ? "생각이 평소보다 또렷하게 정돈되는 흐름." : "Your clarity may feel sharper than usual today.",
          body: ko
            ? "생각과 판단이 평소보다 또렷하게 정돈되는 흐름일 수 있어, 중요한 결정이 의외로 잘 풀릴지도 몰라요."
            : "Your mental clarity may feel sharper than usual today—a good window for decisions that need a clear head.",
          lensQuestion: isLowDay
            ? (ko
                ? "컨디션은 무겁지만 사고력 자체는 비교적 또렷한 구간일 수 있어, 감정이 가라앉고 나면 정리할 실마리가 빨리 보일 거예요."
                : "Even on a heavier day, your thinking clarity may remain sharper than it feels—a short reset could help you see the next step.")
            : (ko
                ? "생각과 판단이 평소보다 또렷하게 정돈되는 흐름일 수 있어, 중요한 결정이 의외로 잘 풀릴지도 몰라요."
                : "Your mental clarity may feel sharper than usual today—a good window for decisions that need a clear head."),
          tip: ko
            ? "집중이 잘 붙는 40분 뒤에 5분 휴식을 붙여 흐름을 지켜보세요."
            : "Pair one focused 40-minute block with a quick 5-minute reset."
        },
        overall_high: {
          template_id: "exp_rhythm_lift_v1",
          topic_key: "rhythm_momentum",
          headline: ko ? "흐름이 비교적 부드럽게 받쳐주는 날." : "Momentum may feel a bit lighter today.",
          body: ko
            ? "전반적인 에너지 흐름이 비교적 부드럽게 받쳐주는 날일 수 있어, 평소보다 가볍게 풀리는 순간이 많을지도 몰라요."
            : "Your overall rhythm may be quietly working in your favor today, making momentum feel a bit lighter.",
          lensQuestion: isLowDay
            ? (ko
                ? "오늘 흐름 자체는 버틸 여력이 남아 있는 구간일 수 있어, 잠깐만 환기해도 생각보다 빠르게 중심을 되찾을 가능성이 있어요."
                : "Even with today's dip, your underlying rhythm may still have room to bounce back—a brief reset could steady you faster than expected.")
            : (ko
                ? "전반적인 에너지 흐름이 비교적 부드럽게 받쳐주는 날일 수 있어, 오늘 잘 풀린 리듬 하나를 기억해 두면 좋아요."
                : "Your overall rhythm may be quietly working in your favor today, making momentum feel a bit lighter."),
          tip: ko
            ? "오늘 가장 기분 좋았던 5분을 기억해 두면 바쁜 날의 힌트가 돼요."
            : "Take mental note of one small moment that gave you a lift today."
        },
        overall_low: {
          template_id: "exp_rhythm_rest_v1",
          topic_key: "rhythm_recovery",
          headline: ko ? "덜어낼수록 균형이 잡히기 쉬운 날." : "Doing less may give more back today.",
          body: ko
            ? "모든 일을 평소 속도로 밀어붙이기보다, 꼭 필요한 한두 가지로 덜어냈을 때 오히려 균형이 잡히는 날일 수 있어요."
            : "Today may be one of those days where trimming down to one or two essentials restores more balance than pushing through.",
          lensQuestion: ko
            ? "모든 일을 평소 속도로 밀어붙이기보다, 꼭 필요한 한두 가지로 덜어냈을 때 오히려 균형이 잡히는 날일 수 있어요."
            : "Today may be one of those days where trimming down to one or two essentials restores more balance than pushing through.",
          tip: ko
            ? "오늘 저녁엔 평소보다 20분 일찍 화면에서 눈을 떼고 쉬어보세요."
            : "Step away from screens 20 minutes earlier tonight and see how tomorrow feels."
        },
        steady: {
          template_id: "exp_rhythm_steady_v1",
          topic_key: "rhythm_pace",
          headline: ko ? "평소 리듬이 그대로 드러나는 안정 구간." : "Your natural baseline may show clearly today.",
          body: ko
            ? "큰 기복 없이 평소 리듬이 그대로 드러나는 날일 수 있어, 무심코 넘긴 작은 습관이 오늘 컨디션을 갈랐을 가능성이 높아요."
            : "Today may reflect your natural baseline closely—small everyday habits likely made the quiet difference.",
          lensQuestion: isLowDay
            ? (ko
                ? "평소 리듬이 안정적인 구간이라, 오늘의 피로는 컨디션 기복보다 방금 겪은 사건 자체의 영향이 컸을 가능성이 높아요."
                : "Because your baseline rhythm looks steady today, this dip is likely tied directly to what happened rather than an off cycle.")
            : (ko
                ? "큰 기복 없이 평소 리듬이 그대로 드러나는 날일 수 있어, 무심코 넘긴 작은 습관이 오늘 컨디션을 갈랐을 가능성이 높아요."
                : "Today may reflect your natural baseline closely—small everyday habits likely made the quiet difference."),
          tip: ko
            ? "오후에 5분만 창밖을 보거나 잠깐 걸으며 컨디션 변화를 느껴보세요."
            : "Take a brief 5-minute break mid-afternoon and notice how your energy responds."
        }
      };
      const picked = templates[rhythm.signal] || templates.steady;
      return {
        ...picked,
        source_type: "initial_rhythm_topic",
        source_badge: "exploratory",
        is_exploratory: true,
        evidenceStrength: strength,
        evidence_summary: `exploratory_signal:${rhythm.signal}`,
        evidence_chips: ko ? ["베타 탐색 질문"] : ["Exploratory Prompt"]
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

  const DRAIN_BUCKETS = {
    social_demand: ["Heavy meetings", "Conflict"],
    cognitive_load: ["Overthinking", "Workload"],
    physical_depletion: ["Poor sleep", "Low stamina"]
  };

  const RECOVERY_BUCKETS = {
    movement_space: ["Nature", "Exercise"],
    sensory_rest: ["Warm bath", "Sweet treat", "Coffee", "Quiet time", "Rest"],
    connection_momentum: ["Time with people", "Meaningful conversation", "Small win"]
  };

  function getDrainBucket(tag) {
    for (const [bucket, list] of Object.entries(DRAIN_BUCKETS)) {
      if (list.includes(tag)) return bucket;
    }
    return null;
  }

  function getRecoveryBucket(tag) {
    for (const [bucket, list] of Object.entries(RECOVERY_BUCKETS)) {
      if (list.includes(tag)) return bucket;
    }
    return null;
  }

  function bucketLabel(bucket, lang) {
    const ko = lang === "ko";
    const map = {
      social_demand: ko ? "대인·일정 소모" : "Social & meeting load",
      cognitive_load: ko ? "인지·업무 과부하" : "Mental & workload strain",
      physical_depletion: ko ? "체력·수면 저하" : "Physical & sleep dip",
      movement_space: ko ? "움직임·바깥 공기" : "Movement & open air",
      sensory_rest: ko ? "감각적 휴식" : "Sensory comfort",
      connection_momentum: ko ? "연결·작은 성취" : "Connection & momentum"
    };
    return map[bucket] || bucket;
  }

  function extractEntryTags(entry) {
    const legacy = Array.isArray(entry && entry.actionTags) ? entry.actionTags : [];
    const allDrains = new Set(["Heavy meetings", "Overthinking", "Conflict", "Poor sleep", "Workload", "Low stamina"]);
    const allRecs = new Set(["Nature", "Exercise", "Warm bath", "Sweet treat", "Coffee", "Time with people", "Meaningful conversation", "Small win"]);
    const drains = Array.isArray(entry && entry.drainTags)
      ? entry.drainTags.filter((t) => allDrains.has(t))
      : legacy.filter((t) => allDrains.has(t));
    const rawRecs = Array.isArray(entry && entry.recoveryTags)
      ? entry.recoveryTags
      : legacy.filter((t) => allRecs.has(t));
    const noRecovery = Boolean(entry && entry.noRecoveryToday) || rawRecs.includes(NONE_RECOVERY_TAG);
    const recoveries = rawRecs.filter((t) => t !== NONE_RECOVERY_TAG && allRecs.has(t));
    return { drains, recoveries, noRecovery };
  }

  function formatSignedDelta(num) {
    if (typeof num !== "number" || !Number.isFinite(num)) return "0.0";
    const fixed = Math.abs(num).toFixed(1);
    if (num > 0.04) return `+${fixed}`;
    if (num < -0.04) return `−${fixed}`;
    return "0.0";
  }

  // Daily Observation selector: Anchor (real personal data) + optional decaying Lens (exploratory prompt)
  function selectDailyObservation({
    entries,
    analysis,
    recentObservations = [],
    selfBelief = null,
    pendingTryAction = null,
    ahaHistory = [],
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
    // Exclude today's already-recorded entry from cooldown/affinity so same-day re-renders stay stable
    const priorRecent = (recentObservations || []).filter((r) => r && (!r.date_iso || r.date_iso !== targetISO));
    const valid = deduplicateByDate(entries);
    const confirmedCount = priorRecent.filter((r) => r && r.feedback === "match").length;
    const readiness = computeReadinessTier(valid, confirmedCount, refDate);

    const latest = valid[valid.length - 1] || null;
    const prev = valid.length >= 2 ? valid[valid.length - 2] : null;
    const score = latest ? latest.emotionScale : 3;
    const latestTags = extractEntryTags(latest);
    const drains = latestTags.drains;
    const recoveries = latestTags.recoveries;
    const topDrain = drains[0] || null;
    const topRec = recoveries[0] || null;
    const latestNote = latest && typeof latest.shortComment === "string" ? latest.shortComment.trim() : "";
    const prevNote = prev && typeof prev.shortComment === "string" ? prev.shortComment.trim() : "";

    const expDrain = selfBelief && selfBelief.expectedDrain ? selfBelief.expectedDrain : null;
    const expRec = selfBelief && selfBelief.expectedRecovery ? selfBelief.expectedRecovery : null;

    const candidates = [];

    // 0) Closed-Loop Auto-Detection (User accepted "Something to try" earlier & logged that tag naturally today)
    if (
      pendingTryAction &&
      pendingTryAction.tag &&
      latest &&
      (!pendingTryAction.acceptedDateISO || pendingTryAction.acceptedDateISO <= (latest.dateISO || targetISO)) &&
      recoveries.includes(pendingTryAction.tag)
    ) {
      const tryLabel = tagLabelFn(pendingTryAction.tag);
      candidates.push({
        template_id: `closed_loop_auto_${pendingTryAction.tag.toLowerCase().replace(/\s+/g, "_")}`,
        topic_key: "closed_loop_auto",
        source_type: "closed_loop_auto",
        source_badge: "logs",
        is_exploratory: false,
        evidenceStrength: 0.99,
        evidence_summary: `auto_tried:${pendingTryAction.tag}:score=${score}`,
        evidence_chips: ko ? [`자연 감지 · ${tryLabel}`, `오늘 ${score}/5`] : [`Logged · ${tryLabel}`, `Today ${score}/5`],
        headline: ko ? `'${tryLabel}'을(를) 직접 시도해 보셨네요.` : `You gave ${tryLabel} a try today.`,
        body: ko
          ? `오늘 체크인(${score}/5)에 자연스럽게 반영됐어요. 내일 컨디션이 어떻게 이어지는지 함께 지켜볼게요.`
          : `It showed up naturally in today's ${score}/5 check-in. We'll watch how tomorrow feels alongside it.`,
        tip: ko
          ? "따로 답하지 않아도 내일 체크인에서 흐름을 자동으로 비교해 드려요."
          : "No extra steps needed—tomorrow's check-in will show whether it carries over."
      });
    }

    // 1) Real calendar context (ONLY when real calendar data is actually present)
    if (calendarContext && calendarContext.backToBackCount >= 2) {
      candidates.push({
        template_id: "cal_back_to_back_v1",
        topic_key: "calendar_load",
        source_type: "calendar_context",
        source_badge: "logs",
        is_exploratory: false,
        evidenceStrength: 0.96,
        evidence_summary: `calendar_b2b:${calendarContext.backToBackCount}`,
        evidence_chips: ko ? [`연속 일정 ${calendarContext.backToBackCount}건`] : [`${calendarContext.backToBackCount} back-to-back`],
        headline: ko ? "오늘은 일정 전환이 촘촘해요." : "A day that asks a lot of you.",
        body: ko
          ? "일의 양보다 미팅 사이의 잦은 전환이 에너지를 더 쓰는 건 아닐까요?"
          : "Could it be the constant switching between meetings, rather than the workload itself, that drains you?",
        tip: ko
          ? "일정 사이 3분만 자리를 비워도 전환 피로가 달라질 수 있어요."
          : "Even a 3-minute breather between commitments can soften switching fatigue."
      });
    }

    // 2) Repeated Personal Pattern (Day 5+ with real recurring evidence, avoiding dismissed A-ha tags)
    const dismissedTags = new Set(
      (ahaHistory || []).filter((h) => h && h.rating === "off" && h.tag).map((h) => h.tag)
    );
    if (readiness.uniqueDays >= 5 && analysis) {
      const topBooster = (analysis.boosters || []).find((b) => b.count >= 2 && b.lift >= 0.35 && !dismissedTags.has(b.tag));
      if (topBooster) {
        const bLabel = tagLabelFn(topBooster.tag);
        candidates.push({
          template_id: `repeat_booster_${topBooster.tag.toLowerCase().replace(/\s+/g, "_")}`,
          topic_key: "repeated_recovery",
          source_type: "repeated_pattern",
          source_badge: "logs",
          is_exploratory: false,
          evidenceStrength: readiness.uniqueDays >= 10 ? 0.95 : 0.88,
          evidence_summary: `booster:${topBooster.tag}:n=${topBooster.count}:lift=${topBooster.lift.toFixed(1)}`,
          evidence_chips: ko ? [`${bLabel} ${topBooster.count}회`, `+${topBooster.lift.toFixed(1)}점`] : [`${bLabel} · ${topBooster.count}d`, `+${topBooster.lift.toFixed(1)} lift`],
          headline: ko ? "반복되는 회복 단서가 보여요." : "A helpful pattern is starting to repeat.",
          body: ko
            ? `'${bLabel}'이(가) 있었던 ${topBooster.count}일은 평소보다 더 나은 체크인으로 이어졌어요. 오늘도 그 흐름이 통하는지 살펴보세요.`
            : `Across ${topBooster.count} recent days, ${bLabel} lined up with stronger check-ins. Worth seeing if that pattern holds today.`,
          tip: ko
            ? `짧게라도 '${bLabel}'을(를) 챙겼을 때 오후 흐름이 달라지는지 느껴보세요.`
            : `Notice whether even a brief version of ${bLabel} shifts your afternoon.`
        });
      }

      const topTrigger = (analysis.triggers || []).find((t) => t.count >= 2 && t.lift <= -0.35);
      if (topTrigger) {
        const tLabel = tagLabelFn(topTrigger.tag);
        candidates.push({
          template_id: `repeat_drain_${topTrigger.tag.toLowerCase().replace(/\s+/g, "_")}`,
          topic_key: "repeated_drain",
          source_type: "repeated_pattern",
          source_badge: "logs",
          is_exploratory: false,
          evidenceStrength: 0.9,
          evidence_summary: `drain:${topTrigger.tag}:n=${topTrigger.count}:lift=${topTrigger.lift.toFixed(1)}`,
          evidence_chips: ko ? [`${tLabel} ${topTrigger.count}회`, `평균 ${topTrigger.avg.toFixed(1)}/5`] : [`${tLabel} · ${topTrigger.count}d`, `avg ${topTrigger.avg.toFixed(1)}/5`],
          headline: ko ? "반복되는 소모 구간이 보여요." : "A recurring demand is showing up.",
          body: ko
            ? `'${tLabel}'이(가) 기록된 ${topTrigger.count}일은 평소보다 에너지가 낮았어요. 일정을 줄이기보다 사이에 작은 여백을 두면 달라질까요?`
            : `Days with ${tLabel} (${topTrigger.count}d) tended to land lower. Notice whether a small buffer around it shifts how the day feels.`,
          tip: ko
            ? `'${tLabel}'이(가) 겹치는 날엔 필수 아닌 일 하나만 덜어내 보세요.`
            : `On ${tLabel} days, dropping one non-essential protects your baseline.`
        });
      }
    }

    // 3) Self-Belief Early Clue (Day 2–4 or early contrast without fabricating certainty)
    if (latest && (expRec || expDrain) && readiness.uniqueDays >= 2) {
      if (expRec && topRec && topRec !== expRec && score >= 4) {
        const expL = tagLabelFn(expRec);
        const obsL = tagLabelFn(topRec);
        candidates.push({
          template_id: `belief_alt_rec_${topRec.toLowerCase().replace(/\s+/g, "_")}`,
          topic_key: "self_belief_clue",
          source_type: "self_belief_clue",
          source_badge: "logs",
          is_exploratory: false,
          evidenceStrength: 0.89,
          evidence_summary: `belief_rec:${expRec}:observed:${topRec}:score=${score}`,
          evidence_chips: ko ? [`예상: ${expL}`, `오늘: ${obsL} (${score}/5)`] : [`Expected: ${expL}`, `Logged: ${obsL} (${score}/5)`],
          headline: ko ? "예상 밖의 회복 단서가 보였어요." : "An unexpected lift showed up today.",
          body: ko
            ? `평소엔 '${expL}'을(를) 떠올리셨지만, 오늘 좋은 컨디션(${score}/5) 곁엔 '${obsL}'이(가) 있었어요. Day 5까지 두 가지를 나란히 지켜볼게요.`
            : `You expected ${expL} to help most, yet today's ${score}/5 landed alongside ${obsL}. We'll compare both as more days come in.`,
          tip: ko
            ? `'${obsL}'이(가) 내일 컨디션까지 이어지는지 같이 확인해 볼게요.`
            : `We'll watch whether ${obsL} carries into tomorrow's energy too.`
        });
      } else if (expRec && recoveries.includes(expRec) && score <= 2) {
        const expL = tagLabelFn(expRec);
        candidates.push({
          template_id: `belief_low_rec_${expRec.toLowerCase().replace(/\s+/g, "_")}`,
          topic_key: "self_belief_clue",
          source_type: "self_belief_clue",
          source_badge: "logs",
          is_exploratory: false,
          evidenceStrength: 0.87,
          evidence_summary: `belief_rec_low:${expRec}:score=${score}`,
          evidence_chips: ko ? [`예상 회복: ${expL}`, `오늘 ${score}/5`] : [`Expected: ${expL}`, `Today ${score}/5`],
          headline: ko ? "익숙한 회복법이 오늘은 덜 통했나요?" : "Did your usual reset feel different today?",
          body: ko
            ? `'${expL}'을(를) 챙겼는데도 에너지가 낮게(${score}/5) 남았어요. 상황별로 잘 맞는 회복이 따로 있는지 지켜볼 단서가 생겼어요.`
            : `${expL} was in your day, yet energy stayed at ${score}/5. It may be an early clue that heavier days need a different reset.`,
          tip: ko
            ? "내일 컨디션이 반등하는지 보면 진짜 효과가 더 선명해져요."
            : "Tomorrow's check-in will help show whether its effect shows up later."
        });
      } else if (expDrain && topDrain && topDrain !== expDrain && score <= 2) {
        const expDL = tagLabelFn(expDrain);
        const obsDL = tagLabelFn(topDrain);
        candidates.push({
          template_id: `belief_alt_drain_${topDrain.toLowerCase().replace(/\s+/g, "_")}`,
          topic_key: "self_belief_clue",
          source_type: "self_belief_clue",
          source_badge: "logs",
          is_exploratory: false,
          evidenceStrength: 0.86,
          evidence_summary: `belief_drain:${expDrain}:observed:${topDrain}`,
          evidence_chips: ko ? [`예상: ${expDL}`, `오늘: ${obsDL}`] : [`Expected: ${expDL}`, `Today: ${obsDL}`],
          headline: ko ? "생각과 다른 소모 요인이 보였어요." : "A different drainer stood out today.",
          body: ko
            ? `평소엔 '${expDL}'이(가) 가장 부담이라고 보셨지만, 오늘 컨디션을 흔든 건 '${obsDL}' 쪽이었어요. 반복되는지 지켜볼게요.`
            : `You expected ${expDL} to weigh most, yet ${obsDL} sat beside today's dip. Worth watching whether it repeats.`,
          tip: ko
            ? "예상과 다른 날의 기록이 모일수록 나도 몰랐던 패턴이 빨리 드러나요."
            : "Moments that break your expectation often surface the sharpest insights."
        });
      }
    }

    // 4) Non-Mirroring Memo Continuity (Day 2+ when user wrote a short note)
    const activeNote = latestNote.length >= 6 ? latestNote : (prevNote.length >= 6 ? prevNote : "");
    if (readiness.uniqueDays >= 2 && activeNote) {
      const fromToday = latestNote.length >= 6;
      candidates.push({
        template_id: fromToday ? "memo_continuity_today_v1" : "memo_continuity_prev_v1",
        topic_key: "memo_continuity",
        source_type: "memo_continuity",
        source_badge: "logs",
        is_exploratory: false,
        evidenceStrength: 0.83,
        evidence_summary: `memo_len:${activeNote.length}`,
        evidence_chips: ko ? [fromToday ? "오늘 메모 반영" : "어제 메모 연결", `오늘 ${score}/5`] : [fromToday ? "From your note" : "Linked to yesterday's note", `Today ${score}/5`],
        headline: ko ? "짧은 메모 속에 단서가 남아 있어요." : "A quiet clue from your recent note.",
        body: ko
          ? (fromToday
              ? "방금 남긴 메모의 상황이 반복될 때, 내 에너지는 늘 같은 방향으로 움직일까요? 다음에도 비슷한 순간을 비교해 볼게요."
              : `어제 남겼던 메모 이후 오늘 컨디션은 ${score}/5로 이어졌어요. 그 여운이 오늘까지 남았는지, 완전히 환기됐는지 살펴보세요.`)
          : (fromToday
              ? "When moments like the one you noted show up again, does your energy always react the same way? We'll track how it repeats."
              : `After what you noted yesterday, today landed at ${score}/5. Notice whether yesterday's momentum carried over or reset cleanly.`),
        tip: ko
          ? "한 줄 메모는 숫자만으로는 안 보이는 상황별 패턴을 찾아주는 핵심 단서예요."
          : "Brief notes help separate what happened from how it actually affected you."
      });
    }

    // 5) Day 3+ User Feedback Follow-up (adapts to match OR miss)
    const lastFeedback = priorRecent.find((r) => r && (r.feedback === "match" || r.feedback === "miss"));
    if (readiness.uniqueDays >= 3 && lastFeedback) {
      const matched = lastFeedback.feedback === "match";
      candidates.push({
        template_id: `followup_${matched ? "match" : "miss"}_${lastFeedback.topic_key || "general"}_v1`,
        topic_key: "feedback_followup",
        source_type: "feedback_followup",
        source_badge: "logs",
        is_exploratory: false,
        evidenceStrength: 0.84,
        evidence_summary: `prior_${lastFeedback.feedback}:${lastFeedback.topic_key}`,
        evidence_chips: ko ? [matched ? "이전 공감 반영" : "이전 피드백 반영", `오늘 ${score}/5`] : [matched ? "Building on your reply" : "Adjusted from your reply", `Today ${score}/5`],
        headline: ko
          ? (matched ? "공감하신 흐름이 오늘도 이어지나요?" : "이전 피드백을 반영해 다른 각도로 봤어요.")
          : (matched ? "Checking if what resonated still holds." : "Shifting angles from your last reply."),
        body: ko
          ? (matched
              ? (topDrain
                  ? `이전 관찰과 맞닿아, 오늘도 '${tagLabelFn(topDrain)}'이(가) 컨디션(${score}/5) 곁에 있었어요. 이번엔 반응이 조금 달랐나요?`
                  : `이전 관찰 이후 오늘은 ${score}/5로 기록됐어요. 이번 주 초반과 달라진 작은 조건 하나가 무엇이었나요?`)
              : `지난 관찰이 조금 다르게 느껴지셨으니, 오늘은 점수(${score}/5) 자체보다 직전 전환 순간에 집중해 볼게요.`)
          : (matched
              ? (topDrain
                  ? `Building on what resonated earlier, ${tagLabelFn(topDrain)} returned beside today's ${score}/5. Did anything make it land differently?`
                  : `Following what felt accurate earlier, today sits at ${score}/5. What small condition shifted compared to earlier this week?`)
              : `Since our last angle felt off, let's look at today (${score}/5) through what happened right before your energy shifted.`),
        tip: ko
          ? "맞다·다르다 한 번의 반응이 다음 관찰을 훨씬 정확하게 만듭니다."
          : "Each quick reaction sharpens what Lucida looks for next."
      });
    }

    // 6) Current Shift (Day 2+: clear delta from yesterday — concise, no mirroring)
    if (prev) {
      const delta = score - prev.emotionScale;
      if (delta <= -1) {
        candidates.push({
          template_id: "shift_down_v1",
          topic_key: "energy_shift",
          source_type: "current_shift",
          source_badge: "logs",
          is_exploratory: false,
          evidenceStrength: delta <= -2 ? 0.93 : 0.78,
          evidence_summary: `delta:${delta}`,
          evidence_chips: ko ? [`어제 대비 ${delta}점`, topDrain ? tagLabelFn(topDrain) : `오늘 ${score}/5`] : [`${delta} vs. yesterday`, topDrain ? tagLabelFn(topDrain) : `Today ${score}/5`],
          headline: ko ? "어제보다 에너지가 내려왔어요." : "Your energy dipped from yesterday.",
          body: ko
            ? (topDrain
                ? `'${tagLabelFn(topDrain)}'과 함께 ${prev.emotionScale}→${score}점으로 내려왔어요. 밀어붙이기보다 페이스를 낮추는 편이 내일 회복에 유리할까요?`
                : `어제(${prev.emotionScale}/5)보다 오늘(${score}/5) 한결 무거워졌네요. 오늘 유독 전환 비용이 컸던 구간이 어디였나요?`)
            : (topDrain
                ? `Moving from ${prev.emotionScale} to ${score}/5 alongside ${tagLabelFn(topDrain)}. Would easing your pace early help tomorrow rebound faster?`
                : `Down from ${prev.emotionScale} to ${score}/5 today. Notice which single stretch quietly asked the most from you.`),
          tip: ko
            ? (topRec ? `'${tagLabelFn(topRec)}'이(가) 내일 반등으로 이어지는지 지켜볼게요.` : "5분만 화면에서 눈을 떼고 호흡을 고르는 것부터 시작해 보세요.")
            : (topRec ? `We'll watch whether ${tagLabelFn(topRec)} helps tomorrow rebound.` : "Start small—a 5-minute break away from screens can reset the pace.")
        });
      } else if (delta >= 1) {
        candidates.push({
          template_id: "shift_up_v1",
          topic_key: "energy_shift",
          source_type: "current_shift",
          source_badge: "logs",
          is_exploratory: false,
          evidenceStrength: delta >= 2 ? 0.9 : 0.74,
          evidence_summary: `delta:+${delta}`,
          evidence_chips: ko ? [`어제 대비 +${delta}점`, topRec ? tagLabelFn(topRec) : `오늘 ${score}/5`] : [`+${delta} vs. yesterday`, topRec ? tagLabelFn(topRec) : `Today ${score}/5`],
          headline: ko ? "어제보다 한결 가벼운 흐름이에요." : "Your energy lifted from yesterday.",
          body: ko
            ? (topRec
                ? `${prev.emotionScale}→${score}점으로 올라오며 '${tagLabelFn(topRec)}'이(가) 함께했어요. 이 조합이 나만의 회복 스위치일까요?`
                : `어제(${prev.emotionScale}/5)보다 오늘(${score}/5) 흐름이 밝아졌어요. 두 날 사이에 달라진 작은 조건 하나는 무엇이었나요?`)
            : (topRec
                ? `Up from ${prev.emotionScale} to ${score}/5 with ${tagLabelFn(topRec)} in the mix. Could that be one of your reliable switches?`
                : `Brighter than yesterday (${prev.emotionScale} → ${score}/5). What small shift between the two days might have helped?`),
          tip: ko
            ? "좋아진 날의 조건 하나를 기억해 두면 힘든 날의 실마리가 됩니다."
            : "Spotting what helped on an upward day builds your playbook for heavier ones."
        });
      }
    }

    // Pre-compute optional Day 1-4 Exploratory Lens (angle selector ONLY — NEVER glued as a 2nd standalone sentence!)
    const allowHybridTopic =
      mode === "hybrid" &&
      Boolean(useBirthdate) &&
      readiness.wInit > 0 &&
      Boolean(parseISODateLocal(birthDate)) &&
      rhythmLayer;

    let expTopic = null;
    let activeLens = null;
    const LENS_CYCLE = ["emotional", "clarity", "physical", "transition", "momentum"];
    if (allowHybridTopic) {
      const rhythm = rhythmLayer.computeRhythm(birthDate, targetDate);
      expTopic = rhythmLayer.buildExploratoryTopic(rhythm, lang, score);
      if (readiness.tier === 0 && rhythm) {
        const signalToLens = {
          emot_low: "emotional",
          phys_low: "physical",
          overall_low: "physical",
          intel_high: "clarity",
          transition: "transition",
          overall_high: "momentum",
          steady: "momentum"
        };
        let candidateLens = signalToLens[rhythm.signal] || "momentum";
        // Respect prior "Not quite." feedback: rotate away from any recently rejected lens
        const rejectedLenses = new Set(
          priorRecent
            .filter((r) => r && r.feedback === "mismatch" && typeof r.topic_key === "string" && r.topic_key.startsWith("lens_"))
            .map((r) => r.topic_key.slice(5))
        );
        if (rejectedLenses.has(candidateLens)) {
          candidateLens = LENS_CYCLE.find((l) => !rejectedLenses.has(l)) || candidateLens;
        }
        activeLens = candidateLens;
      }
    }

    // Helper: pick a single unified observation variant shaped by activeLens (or sharp default when no birthdate)
    const pickAngle = (variants) => {
      if (activeLens && variants[activeLens]) {
        return { ...variants[activeLens], usedLens: activeLens };
      }
      if (activeLens && variants._alt) {
        return { ...variants._alt, usedLens: activeLens };
      }
      return { ...variants.default, usedLens: null };
    };

    // 6.5) Combined Score + Drain + Recovery Pair Insights (Single unified, unexpected reframe — high resonance on Day 1-4!)
    const hasQuietRec = recoveries.includes("Quiet time") || recoveries.includes("Rest");
    const hasDrain = (id) => drains.includes(id);
    const hasRec = (id) => recoveries.includes(id);

    if (hasDrain("Conflict") && hasQuietRec) {
      const picked = pickAngle({
        default: {
          headline: ko ? "갈등은 끝났지만, 감정의 스위치는 아직 꺼지지 않았을 수 있어요." : "The conflict ended, but the replay may still be running.",
          body: ko
            ? "사건 자체보다 '그때 다르게 말할걸' 하는 머릿속 되감기가 에너지를 더 오래 붙잡는 날이 있어요."
            : "After friction, what keeps draining you is often the unspoken second draft in your head—not the moment itself."
        },
        emotional: {
          headline: ko ? "갈등은 끝났지만, 감정의 스위치는 아직 꺼지지 않았을 수 있어요." : "The conflict ended, but the replay may still be running.",
          body: ko
            ? "사건 자체보다 '그때 다르게 말할걸' 하는 머릿속 되감기가 에너지를 더 오래 붙잡는 날이 있어요."
            : "After friction, what keeps draining you is often the unspoken second draft in your head—not the moment itself."
        },
        clarity: {
          headline: ko ? "혼자만의 시간이 회피가 아니라 판단을 되찾는 방식이었을지도 몰라요." : "Stepping away wasn't avoidance—it may be how you regain clarity.",
          body: ko
            ? "감정이 흔들린 직후 거리를 두는 사람은, 관계보다 먼저 내 기준을 정리할 공간이 필요한 경우가 많아요."
            : "Needing quiet right after friction often signals that you process boundaries internally before re-engaging."
        },
        physical: {
          headline: ko ? "관계의 피로라기보다, 얇아진 체력 버퍼 위에 마찰이 겹쳤을 수 있어요." : "A thinner physical buffer may have amplified today's friction.",
          body: ko
            ? "몸의 여력이 떨어져 있을 때는 평소라면 넘겼을 충돌도 두 배로 무겁게 남아, 혼자만의 고요함이 더 절실해지곤 해요."
            : "When physical reserves run thin, ordinary tension lands twice as hard—making solitude feel essential."
        },
        transition: {
          headline: ko ? "감정 충돌 뒤엔 전환할 시간이 평소보다 훨씬 더 필요할 수 있어요." : "Emotional friction may demand a longer reset than busy work.",
          body: ko
            ? "혼자만의 시간으로 모드를 끊어낸 건, 머릿속 잔상을 다음 일정까지 끌고 가지 않으려는 본능적 방어였을지도 몰라요."
            : "Pulling back into quiet space may be how you stop tense moments from bleeding into the rest of your day."
        },
        momentum: {
          headline: ko ? "흔들린 날에도 스스로 중심을 되찾는 스위치를 이미 쓰고 있을지 몰라요." : "Even on a tense day, you reached for your own reset.",
          body: ko
            ? "갈등 뒤 누군가를 찾기보다 조용한 여백을 택했다면, 당신의 회복은 외부 위로보다 내면 정돈에서 시작될 가능성이 커요."
            : "Choosing quiet space over distraction after conflict hints that your real reset starts internally."
        }
      });
      candidates.push({
        template_id: `pair_conflict_quiet_${picked.usedLens || "base"}`,
        topic_key: picked.usedLens ? `lens_${picked.usedLens}` : "pair_conflict_quiet",
        source_type: "drain_context",
        source_badge: picked.usedLens ? "exploratory" : "logs",
        is_exploratory: false,
        lens_blended: Boolean(picked.usedLens),
        evidenceStrength: 0.91,
        evidence_summary: `pair:Conflict+Quiet:${picked.usedLens || "base"}`,
        evidence_chips: ko ? [tagLabelFn("Conflict"), tagLabelFn(topRec), `오늘 ${score}/5`] : [tagLabelFn("Conflict"), tagLabelFn(topRec), `Today ${score}/5`],
        headline: picked.headline,
        body: picked.body,
        tip: ko ? "감정 여운이 잦아드는 시간을 기록해 두면 나만의 회복 패턴이 더 선명해져요." : "Noting how long tension lingers helps map your real emotional boundaries."
      });
    } else if (hasDrain("Heavy meetings") && hasRec("Coffee")) {
      const picked = pickAngle({
        default: {
          headline: ko ? "일이 많아서가 아니라, 역할을 너무 자주 바꿔서 지쳤을 수 있어요." : "It may not be the hours—it's switching roles without a reset.",
          body: ko
            ? "미팅 사이의 커피가 진짜 휴식이 아니라 '다음 모드로 넘어가기 위한 각성'으로 쓰였을지도 몰라요."
            : "Notice whether coffee acted as real recovery today, or simply kept the engine running between calls."
        },
        clarity: {
          headline: ko ? "사람들과 계속 맞추느라, 내 생각을 끝까지 정리할 틈이 없었을 수 있어요." : "Matching others all day leaves little room to finish your own thoughts.",
          body: ko
            ? "연속 미팅 날의 피로는 업무량보다 '내가 주도권을 쥐지 못한 시간'이 길어졌을 때 더 크게 느껴지곤 해요."
            : "Fatigue on meeting-heavy days often comes less from output and more from losing stretches of self-directed thinking."
        },
        emotional: {
          headline: ko ? "대화 내용보다, 계속 표정과 톤을 맞추는 사회적 소모가 컸을 수 있어요." : "Staying socially 'on' may have drained more than the agenda.",
          body: ko
            ? "커피가 잠깐의 각성은 줬을지 몰라도, 대인 긴장이 풀릴 여백까지는 채워주지 못했을 가능성이 있어요."
            : "Coffee can keep attention awake, yet rarely dissolves the quiet fatigue of staying socially tuned in."
        },
        physical: {
          headline: ko ? "각성으로 버틴 피로는 저녁에 한꺼번에 밀려오는 편이에요." : "Borrowing alertness with coffee can mask physical fatigue until later.",
          body: ko
            ? "미팅 사이 커피가 오늘 버팀목이 됐는지, 아니면 내일 아침 피로로 이어지는지 기록이 흥미로운 차이를 보여줄 거예요."
            : "Over the next few logs, we'll see whether coffee genuinely steadies tomorrow or only bridges the afternoon."
        }
      });
      candidates.push({
        template_id: `pair_meetings_coffee_${picked.usedLens || "base"}`,
        topic_key: picked.usedLens ? `lens_${picked.usedLens}` : "pair_meetings_coffee",
        source_type: "drain_context",
        source_badge: picked.usedLens ? "exploratory" : "logs",
        is_exploratory: false,
        lens_blended: Boolean(picked.usedLens),
        evidenceStrength: 0.90,
        evidence_summary: `pair:HeavyMeetings+Coffee:${picked.usedLens || "base"}`,
        evidence_chips: ko ? [tagLabelFn("Heavy meetings"), tagLabelFn("Coffee"), `오늘 ${score}/5`] : [tagLabelFn("Heavy meetings"), tagLabelFn("Coffee"), `Today ${score}/5`],
        headline: picked.headline,
        body: picked.body,
        tip: ko ? "커피와 짧은 무음 휴식 중 어떤 쪽이 내일 컨디션을 더 잘 살리는지 지켜볼게요." : "We'll compare how tomorrow feels after coffee versus a quiet screen-free pause."
      });
    } else if (hasDrain("Overthinking") && hasQuietRec) {
      const picked = pickAngle({
        default: {
          headline: ko ? "몸은 쉬고 있었지만, 머리는 아직 퇴근하지 못했을 수 있어요." : "Your body paused, but your mind may still have an open tab.",
          body: ko
            ? "조용히 쉬는 시간에도 미결된 선택지 하나가 백그라운드에서 계속 에너지를 쓰고 있는 경우가 의외로 많아요."
            : "Even during quiet rest, a single undecided thread in the background can keep energy quietly flat."
        },
        emotional: {
          headline: ko ? "생각이 많았던 게 아니라, 정리 안 된 감정을 머리로 풀려다 지쳤을지도 몰라요." : "You may have been trying to think your way out of a feeling.",
          body: ko
            ? "잡생각이 길어지는 날엔 정보 부족보다 '마음이 아직 납득하지 못한 지점'이 남아 있는 경우가 많아요."
            : "When thoughts loop during quiet time, it's often an unsettled feeling—not a missing answer—keeping the loop alive."
        },
        physical: {
          headline: ko ? "생각이 과열된 날엔 가만히 쉬기보다 몸의 감각으로 내려올 때 풀리기도 해요." : "When your head is loud, stillness alone doesn't always switch it off.",
          body: ko
            ? "조용한 휴식이 잡생각을 잠재워 줬는지, 오히려 생각을 더 키웠는지가 당신만의 중요한 회복 분기점일 수 있어요."
            : "Noticing whether stillness calms overthinking—or amplifies it—could reveal a key rule about how you reset."
        }
      });
      candidates.push({
        template_id: `pair_overthinking_quiet_${picked.usedLens || "base"}`,
        topic_key: picked.usedLens ? `lens_${picked.usedLens}` : "pair_overthinking_quiet",
        source_type: "drain_context",
        source_badge: picked.usedLens ? "exploratory" : "logs",
        is_exploratory: false,
        lens_blended: Boolean(picked.usedLens),
        evidenceStrength: 0.90,
        evidence_summary: `pair:Overthinking+Quiet:${picked.usedLens || "base"}`,
        evidence_chips: ko ? [tagLabelFn("Overthinking"), tagLabelFn(topRec), `오늘 ${score}/5`] : [tagLabelFn("Overthinking"), tagLabelFn(topRec), `Today ${score}/5`],
        headline: picked.headline,
        body: picked.body,
        tip: ko ? "조용한 휴식이 잡생각을 덜어주는지 함께 관찰해 볼게요." : "We'll watch whether quiet rest clears mental loops or leaves them running."
      });
    } else if (hasDrain("Workload") && hasRec("Nature") && score >= 4) {
      const picked = pickAngle({
        default: {
          headline: ko ? "일이 줄어서가 아니라, 시야가 넓어지며 숨통이 트였을 수 있어요." : "Your workload didn't shrink—your frame of reference did.",
          body: ko
            ? "바쁜 날에도 컨디션이 유지된다면, '덜 일할 때'보다 '잠깐 공간을 바꿀 때' 리듬이 살아나는 타입일지도 몰라요."
            : "Staying steady on a busy day often points to someone who resets through a change of space rather than a lighter calendar."
        },
        clarity: {
          headline: ko ? "잠깐 걸으며 머릿속에 얽혀 있던 우선순위가 조용히 제자리를 찾았을지도 몰라요." : "Stepping outside may have untangled your priorities quietly.",
          body: ko
            ? "책상 앞에서 붙잡고 있을 때보다, 바깥 공기를 쐴 때 판단이 더 또렷해지는 흐름일 가능성이 있어요."
            : "Sometimes clarity shows up the moment you stop staring at the list and change your physical view."
        }
      });
      candidates.push({
        template_id: `pair_workload_nature_${picked.usedLens || "base"}`,
        topic_key: picked.usedLens ? `lens_${picked.usedLens}` : "pair_workload_nature",
        source_type: "recovery_context",
        source_badge: picked.usedLens ? "exploratory" : "logs",
        is_exploratory: false,
        lens_blended: Boolean(picked.usedLens),
        evidenceStrength: 0.91,
        evidence_summary: `pair:Workload+Nature:${picked.usedLens || "base"}`,
        evidence_chips: ko ? [tagLabelFn("Workload"), tagLabelFn("Nature"), `오늘 ${score}/5`] : [tagLabelFn("Workload"), tagLabelFn("Nature"), `Today ${score}/5`],
        headline: picked.headline,
        body: picked.body,
        tip: ko ? "바쁜 날 짧게 공간을 바꾸는 패턴이 반복되는지 지켜볼게요." : "We'll watch if brief outdoor resets keep holding up on busy days."
      });
    } else if (hasRec("Small win") && hasQuietRec && score >= 4) {
      const picked = pickAngle({
        default: {
          headline: ko ? "당신의 활력은 '자극'보다 '내 손으로 끝낸 감각'에서 올라올지 몰라요." : "Your highest energy may come from agency, not stimulation.",
          body: ko
            ? "외부 자극 없이 혼자 끝낸 작은 완료 하나가 컨디션을 끌어올렸다면, 통제감이 곧 에너지의 원천일 가능성이 커요."
            : "When a quiet solo finish lifts you up, a clear sense of control—more than external excitement—may be what fuels you."
        },
        momentum: {
          headline: ko ? "조용한 집중과 작은 완료감이 만날 때 가장 좋은 리듬이 나오는 편일지 몰라요." : "Quiet focus plus one clear finish may be your natural sweet spot.",
          body: ko
            ? "거창한 보상이 아니라 '내 페이스로 하나를 닫았다'는 감각이 오늘 컨디션을 밀어 올렸을 가능성이 높아요."
            : "Closing one thing on your own terms often creates deeper momentum than big external rewards."
        }
      });
      candidates.push({
        template_id: `pair_smallwin_quiet_${picked.usedLens || "base"}`,
        topic_key: picked.usedLens ? `lens_${picked.usedLens}` : "pair_smallwin_quiet",
        source_type: "recovery_context",
        source_badge: picked.usedLens ? "exploratory" : "logs",
        is_exploratory: false,
        lens_blended: Boolean(picked.usedLens),
        evidenceStrength: 0.90,
        evidence_summary: `pair:SmallWin+Quiet:${picked.usedLens || "base"}`,
        evidence_chips: ko ? [tagLabelFn("Small win"), tagLabelFn(recoveries.find(r => r === "Quiet time" || r === "Rest")), `오늘 ${score}/5`] : [tagLabelFn("Small win"), tagLabelFn(recoveries.find(r => r === "Quiet time" || r === "Rest")), `Today ${score}/5`],
        headline: picked.headline,
        body: picked.body,
        tip: ko ? "작은 완료감이 좋은 날의 공통 조건인지 계속 확인해 볼게요." : "We'll keep checking whether small solo finishes anchor your best days."
      });
    }

    // 7) Current Drain / Recovery Context — Unified Tag × Exploratory Lens Matrix (ZERO generic fill-in-the-blank, ZERO glued 2nd sentence!)
    if (topDrain) {
      const dLabel = tagLabelFn(topDrain);
      const drainMatrix = {
        "Conflict": {
          default: {
            headline: ko ? "갈등은 끝났지만, 감정의 스위치는 아직 꺼지지 않았을 수 있어요." : "The conflict ended, but the replay may still be running.",
            body: ko
              ? "사건 자체보다 '그때 다르게 말할걸' 하는 머릿속 되감기가 에너지를 두 번 쓰게 만드는 날이 많아요."
              : "After friction, what keeps draining you is often the unspoken second draft in your head—not the moment itself."
          },
          clarity: {
            headline: ko ? "감정이 상한 것보다, 내 기준이 존중받지 못했다는 감각이 더 크게 남았을 수 있어요." : "It may be a crossed boundary—not just emotion—that feels heavy.",
            body: ko
              ? "갈등 뒤 오래 남는 피로는 보통 '무엇이 내 선을 넘었는지'가 아직 언어화되지 않았을 때 깊어지곤 해요."
              : "Lingering fatigue after friction often points to a boundary that wasn't named clearly in the moment."
          },
          physical: {
            headline: ko ? "관계의 피로라기보다, 이미 낮아진 체력 위에 마찰이 겹쳤을 수 있어요." : "A thinner physical buffer may have made today's friction land harder.",
            body: ko
              ? "몸의 여력이 떨어져 있을 때는 평소라면 가볍게 넘겼을 충돌도 두 배로 무겁게 느껴지곤 해요."
              : "When physical reserves run thin, ordinary tension tends to echo twice as loudly."
          },
          transition: {
            headline: ko ? "충돌 직후 바로 일상 모드로 돌아오려다 피로가 더 커졌을 수 있어요." : "Snapping straight back to normal after friction can cost extra energy.",
            body: ko
              ? "감정이 흔들린 뒤엔 일을 다시 잡기 전에 짧은 단절이 있어야 잔상이 다음 시간으로 번지지 않아요."
              : "Without a brief disconnect after tension, emotional residue quietly taxes whatever comes next."
          }
        },
        "Heavy meetings": {
          default: {
            headline: ko ? "일이 많아서가 아니라, 역할을 너무 자주 바꿔서 지쳤을 수 있어요." : "It may not be the hours—it's switching roles without a reset.",
            body: ko
              ? "연속 미팅 날의 피로는 회의 내용 자체보다, 매번 다른 맥락과 기대에 즉시 적응하는 전환 비용에서 크게 발생해요."
              : "With back-to-back meetings, the real drain is often the hidden cost of switching contexts without a breather."
          },
          clarity: {
            headline: ko ? "다른 사람의 안건에 반응하느라, 내 생각을 끝맺을 시간이 없었을 수 있어요." : "Reacting to everyone else's agenda leaves your own thoughts unfinished.",
            body: ko
              ? "하루 종일 대화했는데도 허전하거나 지친다면, '내 주도권으로 완결한 시간'이 빠져 있었을 가능성이 커요."
              : "Feeling drained after talking all day often comes from having zero stretches of self-directed thinking."
          },
          emotional: {
            headline: ko ? "업무량보다, 계속 표정과 톤을 맞추는 사회적 에너지 소모가 컸을 수 있어요." : "Staying socially 'on' may have cost more than the meetings themselves.",
            body: ko
              ? "사람들과 호흡을 맞추는 데 에너지를 많이 쓰는 사람은, 회의가 끝난 뒤 말수가 줄어드는 형태로 신호가 먼저 와요."
              : "When you attune closely to others in calls, social fatigue often shows up quietly as a need for silence afterward."
          },
          physical: {
            headline: ko ? "말하고 듣는 긴장이 쌓이며, 몸의 피로가 생각보다 일찍 올라왔을 수 있어요." : "Sustained attention across calls can drain physical stamina faster than it looks.",
            body: ko
              ? "앉아서 한 일이라도 연속 대면·화상 미팅은 신경계를 계속 긴장시켜 체력을 조용히 바닥내곤 해요."
              : "Even seated, continuous calls keep your nervous system alert—quietly depleting physical reserves."
          }
        },
        "Overthinking": {
          default: {
            headline: ko ? "아직 일어나지 않은 일에 오늘 에너지를 미리 쓰고 있었을 수 있어요." : "You may have spent today's energy rehearsing tomorrow.",
            body: ko
              ? "잡생각이 많은 날은 몸보다 머리가 먼저 지치면서, 실제로는 아무 일도 안 생겼는데도 하루가 유독 무겁게 느껴져요."
              : "Overthinking quietly taxes your battery in the background—making a normal day feel heavier than your schedule."
          },
          emotional: {
            headline: ko ? "생각이 복잡한 게 아니라, 불편한 감정을 머리로 통제하려다 지쳤을 수 있어요." : "It may be an unsettled feeling wearing the mask of extra thoughts.",
            body: ko
              ? "머릿속 시뮬레이션이 멈추지 않을 땐, 답을 몰라서라기보다 불확실한 감정을 피하고 싶은 마음이 작동할 때가 많아요."
              : "When mental loops refuse to close, it's often discomfort with uncertainty—not a lack of logic—driving them."
          },
          clarity: {
            headline: ko ? "결정이 미뤄진 항목 하나가 머릿속 백그라운드를 계속 점유하고 있었을 수 있어요." : "One deferred decision may be quietly running in the background.",
            body: ko
              ? "할 일이 많아서가 아니라 '아직 정하지 않은 단 한 가지'가 오늘 집중력과 에너지를 야금야금 갉아먹었을 가능성이 커요."
              : "Mental noise often shrinks the moment a single open decision gets named, rather than solved perfectly."
          },
          physical: {
            headline: ko ? "체력이 떨어지면 뇌는 위험을 과장해 잡생각을 더 크게 돌리는 편이에요." : "Lower physical energy often turns ordinary worries up in volume.",
            body: ko
              ? "오늘 유독 생각이 꼬리를 물었다면, 고민 자체가 커진 게 아니라 피로 때문에 브레이크가 약해졌을 수도 있어요."
              : "When stamina dips, your brain's filter weakens—making routine doubts feel louder than they actually are."
          }
        },
        "Poor sleep": {
          default: {
            headline: ko ? "오늘 유독 예민했다면, 성격이 아니라 버퍼가 얇아진 상태일 수 있어요." : "If everything felt louder today, it may be a thinner buffer—not a shorter fuse.",
            body: ko
              ? "수면이 무너진 날엔 평소엔 가볍게 넘겼을 작은 요구도 실제보다 훨씬 크게 증폭되어 들어오곤 해요."
              : "When sleep drops, ordinary demands get amplified long before anything actually goes wrong."
          },
          clarity: {
            headline: ko ? "집중이 안 된 게 아니라, 판단에 필요한 연료가 처음부터 적었던 하루예요." : "Lower focus today may be a fuel issue, not a discipline issue.",
            body: ko
              ? "수면이 부족한 날엔 사소한 결정에도 평소보다 훨씬 많은 인지 에너지가 빠져나가며 금방 막막해지기 쉬워요."
              : "After poor sleep, even minor decisions cost disproportionate mental effort—making routine tasks feel oddly steep."
          },
          emotional: {
            headline: ko ? "잠이 부족한 날엔 감정의 방어막이 먼저 얇아지곤 해요." : "Poor sleep often thins emotional resilience before you notice being tired.",
            body: ko
              ? "오늘 유독 서운하거나 날이 서 있었다면, 상황의 무게보다 수면 부족으로 마음의 완충재가 줄어든 영향일 수 있어요."
              : "Heightened sensitivity after a short night is often a recovery signal rather than a reflection of the day itself."
          }
        },
        "Workload": {
          default: {
            headline: ko ? "일의 난이도보다 '끝나지 않는 느낌'이 에너지를 가장 빠르게 깎았을 수 있어요." : "Volume can drain you faster than difficulty.",
            body: ko
              ? "할 일이 몰린 날은 실제로 처리한 양보다, 머릿속에 계속 남아 있는 미완료 목록이 숨은 피로를 키우는 경우가 많아요."
              : "On heavy workload days, it's often the feeling of an unfinished list—not the hard work itself—that weighs most."
          },
          clarity: {
            headline: ko ? "바빴던 것보다, 무엇부터 끝내야 할지 경계가 흐려진 순간에 지쳤을 수 있어요." : "Blurred priorities can feel heavier than a full plate.",
            body: ko
              ? "일이 쏟아질 때는 작업 자체보다 '다 중요해 보이는 압박감'이 판단 에너지를 가장 먼저 소진시키곤 해요."
              : "When everything competes for urgency, deciding what matters next drains faster than doing the work."
          },
          transition: {
            headline: ko ? "속도를 계속 올리느라, 한 일을 닫고 다음으로 넘어갈 호흡이 빠져 있었을 수 있어요." : "Pushing at one continuous speed rarely leaves room to exhale.",
            body: ko
              ? "업무가 몰린 날일수록 멈춤 없이 달린 시간이 길어지면서, 끝난 뒤에도 긴장이 쉽게 풀리지 않는 흐름이 생겨요."
              : "Running nonstop through a heavy list keeps adrenaline up—making it harder to actually unwind once you stop."
          }
        },
        "Low stamina": {
          default: {
            headline: ko ? "기분 문제가 아니라, 몸이 먼저 브레이크를 건 날일 수 있어요." : "Your body may have hit pause before your mind did.",
            body: ko
              ? "체력이 먼저 바닥을 보일 때 의지로 밀어붙이면, 성과보다 자기 실망감만 커지는 패턴으로 이어지기 쉬워요."
              : "When stamina drops first, pushing harder rarely works—it's often a physical signal rather than a mood dip."
          },
          emotional: {
            headline: ko ? "의욕이 떨어진 것처럼 느껴져도, 사실은 체력 고갈이 마음으로 번역된 걸 수 있어요." : "What feels like low motivation may simply be physical depletion.",
            body: ko
              ? "몸이 지친 날엔 별일 없어도 스스로에게 박해지거나 의욕이 사라진 듯 착각하기 쉬워요."
              : "Physical fatigue often disguises itself as self-doubt or flatness—separating the two changes how you treat yourself."
          },
          transition: {
            headline: ko ? "며칠간 누적된 피로가 오늘 한꺼번에 청구된 흐름일 수 있어요." : "Today's dip may be delayed fatigue from earlier days catching up.",
            body: ko
              ? "오늘 특별한 사건이 없었는데도 몸이 무거웠다면, 어제나 그제의 소모가 시차를 두고 드러난 것일지도 몰라요."
              : "Heaviness on an otherwise ordinary day often reflects carry-over load from the last couple of days."
          }
        }
      };
      const picked = drainMatrix[topDrain]
        ? pickAngle(drainMatrix[topDrain])
        : {
            headline: ko ? "오늘 에너지를 조용히 끌어내린 지점이 보여요." : "Something quietly asked a lot of you today.",
            body: ko
              ? `'${dLabel}'이(가) 오늘 컨디션에 뚜렷한 흔적을 남겼어요. 이 요인이 내일 흐름까지 이어지는지 함께 지켜볼게요.`
              : `${dLabel} left a noticeable mark on today's ${score}/5 check-in. We'll watch whether its weight carries into tomorrow.`,
            usedLens: null
          };
      candidates.push({
        template_id: `ctx_drain_${topDrain.toLowerCase().replace(/\s+/g, "_")}_${picked.usedLens || "base"}`,
        topic_key: picked.usedLens ? `lens_${picked.usedLens}` : "drain_context",
        source_type: "drain_context",
        source_badge: picked.usedLens ? "exploratory" : "logs",
        is_exploratory: false,
        lens_blended: Boolean(picked.usedLens),
        evidenceStrength: score <= 2 ? 0.86 : 0.62,
        evidence_summary: `today_drain:${topDrain}:${picked.usedLens || "base"}`,
        evidence_chips: ko ? [dLabel, `오늘 ${score}/5`] : [dLabel, `Today ${score}/5`],
        headline: picked.headline,
        body: picked.body,
        tip: topRec
          ? (ko ? `'${tagLabelFn(topRec)}'이(가) 다음 날 회복까지 이어지는지 지켜볼게요.` : `We'll watch if ${tagLabelFn(topRec)} softens how tomorrow starts.`)
          : (ko ? "이 피로가 내일 아침까지 이어지는지 다음 기록에서 확인해 볼게요." : "Tomorrow's check-in will show whether this dip clears overnight.")
      });
    }

    if (topRec) {
      const rLabel = tagLabelFn(topRec);
      const recMatrix = {
        "Quiet time": {
          default: {
            headline: ko ? "당신에게 회복은 '무언가를 채우는 것'보다 '자극을 비우는 것'에 가까울지 몰라요." : "For you, recovery may be less about adding—and more about quieting the noise.",
            body: ko
              ? "혼자만의 시간 뒤 컨디션이 살아났다면, 외부 기대나 대화를 잠시 끄는 것만으로도 에너지가 차오르는 타입일 가능성이 커요."
              : "Lifting after quiet alone time suggests that simply removing outside input—not finding stimulation—is what restores you."
          },
          clarity: {
            headline: ko ? "혼자 있는 시간이 쉬는 걸 넘어, 생각을 제자리로 돌려놓는 스위치일 수 있어요." : "Solitude may be how your mind sorts itself back into focus.",
            body: ko
              ? "누군가와 있을 때보다 혼자 있을 때 판단이 선명해진다면, 고요함은 당신에게 휴식이자 가장 좋은 정리 도구예요."
              : "When clarity returns in silence, alone time isn't just rest—it's your sharpest mental reset."
          },
          momentum: {
            headline: ko ? "외부 속도에서 잠시 빠져나올 때 오히려 내 리듬이 살아나는 편일지 몰라요." : "Stepping out of everyone else's pace may be what restores yours.",
            body: ko
              ? "남들과 보폭을 맞추느라 놓쳤던 나만의 속도를 혼자만의 시간 속에서 되찾았을 가능성이 높아요."
              : "Reclaiming even a brief stretch on your own timetable can quietly lift an entire day."
          }
        },
        "Rest": {
          default: {
            headline: ko ? "아무것도 하지 않은 시간이 오늘 컨디션의 숨은 승부처였을지 몰라요." : "Doing nothing may have done the heaviest lifting today.",
            body: ko
              ? "생산적인 회복법을 따로 챙기지 않아도, 죄책감 없이 힘을 뺀 멈춤 자체가 리듬을 되살리는 타입일 가능성이 커요."
              : "You may not need an elaborate routine—simply allowing an unhurried pause can be what genuinely resets your system."
          },
          physical: {
            headline: ko ? "몸이 필요로 한 건 새로운 자극이 아니라, 말 그대로 '꺼두는 시간'이었을 거예요." : "Your system likely needed an off-switch, not another activity.",
            body: ko
              ? "조용한 휴식 뒤 컨디션이 안정됐다면, 에너지가 떨어질 때 억지로 기분을 띄우려 애쓰지 않는 편이 훨씬 잘 맞을 수 있어요."
              : "Responding well to quiet rest hints that forcing yourself to 'bounce back' works worse than letting your body settle."
          }
        },
        "Nature": {
          default: {
            headline: ko ? "일이 줄어서가 아니라, 시야가 넓어지며 숨통이 트였을 수 있어요." : "Your day didn't get easier—your perspective widened.",
            body: ko
              ? "잠깐 바깥 공기를 쐰 것만으로 컨디션이 달라졌다면, 실내에 갇힌 감각 자체가 생각보다 크게 에너지를 누르고 있었을지도 몰라요."
              : "When a brief step outdoors shifts your mood, being visually boxed indoors may weigh on you more than you realize."
          },
          clarity: {
            headline: ko ? "걷는 동안 몸보다 머릿속의 엉킨 생각들이 조용히 제자리를 찾았을지도 몰라요." : "Walking outdoors may have untangled your head more than your legs.",
            body: ko
              ? "자연이나 산책 뒤 머리가 맑아지는 사람은, 책상 앞에서 고민을 붙잡을 때보다 공간을 바꿀 때 답이 빨리 나오는 편이에요."
              : "If outdoor air clears mental fog quickly, changing your physical setting may beat sitting still and pushing through."
          }
        },
        "Exercise": {
          default: {
            headline: ko ? "생각으로 풀리지 않던 정체가 몸을 움직이며 단번에 깨졌을 수 있어요." : "Movement may have unlocked what thinking alone couldn't.",
            body: ko
              ? "운동 뒤 에너지가 올라오는 사람은, 피곤할수록 가만히 있기보다 가볍게 순환을 열어줄 때 오히려 활력이 돌아오는 편이에요."
              : "Feeling lifted after exercise hints that when you feel stuck, gentle physical momentum restores more than passive rest."
          },
          emotional: {
            headline: ko ? "몸의 긴장을 풀어내며 쌓여 있던 감정 압력까지 함께 내려갔을지 몰라요." : "Moving your body may have released tension you didn't realize you were holding.",
            body: ko
              ? "머릿속 찝찝함이 운동 후 가벼워졌다면, 당신의 스트레스는 생각보다 몸에 먼저 저장되는 타입일 가능성이 있어요."
              : "When a workout clears your mood, stress may be settling into your body first—making movement a direct release valve."
          }
        },
        "Warm bath": {
          default: {
            headline: ko ? "마음을 달래려 하기보다, 몸의 긴장을 먼저 녹일 때 풀리는 타입일지 몰라요." : "Soothing your body first may be the fastest way to quiet your mind.",
            body: ko
              ? "따뜻한 물에 닿는 감각 하나로 컨디션이 부드러워졌다면, 생각 정리보다 감각적 이완이 훨씬 빠른 회복 스위치일 수 있어요."
              : "If physical warmth shifts your entire evening, sensory grounding may work faster for you than talking things through."
          },
          transition: {
            headline: ko ? "따뜻한 목욕이 하루의 '일 모드'를 확실히 닫아주는 경계선 역할을 했을 수 있어요." : "Warmth may have acted as the boundary that officially closed the workday.",
            body: ko
              ? "하루가 끝났다는 물리적 신호를 몸에 줄 때, 비로소 머릿속 잔업도 멈추는 리듬일 가능성이 높아요."
              : "Giving your body a clear physical transition often tells your mind it is finally safe to stand down."
          }
        },
        "Coffee": {
          default: {
            headline: ko ? "카페인 자체보다, '잠시 멈춰 내 호흡을 챙긴 5분'이 더 컸을지도 몰라요." : "It may be the 5-minute ritual—not just the caffeine—that lifted you.",
            body: ko
              ? "커피 휴식이 진짜 회복으로 이어지는지, 아니면 잠깐의 각성에 그치는지 며칠간의 다음 날 기록이 흥미로운 답을 보여줄 거예요."
              : "Over the next few logs, we'll see whether coffee leaves you steadier tomorrow or mainly gives an in-the-moment spark."
          },
          clarity: {
            headline: ko ? "집중의 시동을 걸어주는 작은 의식이 오늘 흐름을 열어줬을 수 있어요." : "A small familiar ritual may be what gets your focus moving.",
            body: ko
              ? "거창한 동기부여보다 커피 한 잔 같은 예측 가능한 시작 신호가 뇌의 전환 속도를 높여주는 타입일지도 몰라요."
              : "Sometimes a predictable cue like a coffee break reduces friction faster than trying to summon willpower."
          }
        },
        "Sweet treat": {
          default: {
            headline: ko ? "작은 즉각적 보상이 오늘 무거웠던 공기를 살짝 바꿔줬을 수 있어요." : "A small immediate reward may have softened the weight of the day.",
            body: ko
              ? "달콤한 간식이 기분을 잠깐 전환해 준 건 분명해요. 이 효과가 내일까지 남는지, 순간의 환기인지 기록으로 구분해 볼게요."
              : "It clearly shifted your mood in the moment—we'll watch whether that lift carries over or stays a short-term spark."
          },
          emotional: {
            headline: ko ? "당분이 필요했던 게 아니라, 스스로에게 작은 허락을 내린 감각이 위로가 됐을지 몰라요." : "It may have been the small act of treating yourself—not just the sugar.",
            body: ko
              ? "빡빡하게 버티던 하루 중간에 작은 즐거움을 허용하는 것만으로도 긴장이 의외로 크게 풀리곤 해요."
              : "Allowing one small, guilt-free pleasure mid-day often loosens invisible pressure faster than expected."
          }
        },
        "Time with people": {
          default: {
            headline: ko ? "혼자 해결하려던 무게가, 가벼운 연결 속에서 자연스럽게 분산됐을 수 있어요." : "Light connection may have quietly diluted the weight of the day.",
            body: ko
              ? "깊은 고민 상담이 아니더라도, 사람들과 가볍게 웃고 떠든 시간이 에너지를 끌어올렸다면 사회적 온기가 중요한 연료일지 몰라요."
              : "Even casual company—without solving any big problem—can reset perspective when you've been stuck in your own head."
          },
          momentum: {
            headline: ko ? "사람들과의 리듬이 오늘 에너지의 증폭기 역할을 했을 가능성이 커요." : "Shared energy may act as a natural multiplier for your mood.",
            body: ko
              ? "혼자 있을 때보다 함께 있을 때 활력이 더 커지는지, 아니면 특정 사람과의 시간만 그런지 앞으로의 기록에서 선명해질 거예요."
              : "Upcoming check-ins will help reveal whether it's social energy in general—or the right kind of company—that lifts you."
          }
        },
        "Meaningful conversation": {
          default: {
            headline: ko ? "조언을 들어서가 아니라, 내 생각을 소리 내어 정리하며 풀렸을 수 있어요." : "Hearing yourself think out loud may have restored more than any advice.",
            body: ko
              ? "깊은 대화 뒤 컨디션이 좋아졌다면, 당신은 머릿속에만 담아둘 때보다 신뢰하는 사람과 언어로 꺼낼 때 명료해지는 타입일지 몰라요."
              : "Lifting after a real conversation suggests that externalizing your thoughts with someone you trust brings clarity fast."
          },
          emotional: {
            headline: ko ? "혼자 감당하지 않아도 된다는 감각이 생각보다 큰 에너지를 돌려줬을 수 있어요." : "Feeling genuinely understood restores a deeper kind of energy.",
            body: ko
              ? "단순한 휴식으로는 안 채워지던 허전함이, 진심 어린 대화 한 번에 채워지는 흐름일 가능성이 높아요."
              : "When rest alone feels flat, being truly heard can recharge emotional reserves that solitude can't always reach."
          }
        },
        "Small win": {
          default: {
            headline: ko ? "당신의 활력은 '휴식'보다 '내 손으로 하나를 끝낸 감각'에서 올라올지 몰라요." : "Your energy may rise more from agency than from resting.",
            body: ko
              ? "작은 성취 하나가 오늘 컨디션을 밀어 올렸다면, 막연한 부담을 줄여주는 '완료감'이 곧 핵심 회복 스위치일 가능성이 커요."
              : "When one small win lifts your mood, a concrete sense of closure—more than passive downtime—may be what refuels you."
          },
          clarity: {
            headline: ko ? "크기보다 '매듭을 지었다'는 명확함이 머릿속 소음을 줄여줬을 수 있어요." : "Closure—not scale—may be what quieted the mental noise today.",
            body: ko
              ? "작더라도 끝맺은 일 하나가 생길 때, 남은 일들까지 통제 가능하다는 감각이 돌아오는 패턴일지도 몰라요."
              : "Finishing even one modest loop often restores a feeling of control that carries across the rest of the day."
          }
        }
      };
      const picked = recMatrix[topRec]
        ? pickAngle(recMatrix[topRec])
        : {
            headline: ko ? "오늘 흐름을 조용히 밀어 올린 단서가 보여요." : "A quiet clue showed up in today's lift.",
            body: ko
              ? `'${rLabel}'이(가) 순간의 기분 전환을 넘어 내일 컨디션까지 이어지는지 며칠간 함께 살펴볼게요.`
              : `${rLabel} showed up on a ${score}/5 day. Over the next few logs, we'll see whether its lift lasts into tomorrow.`,
            usedLens: null
          };
      candidates.push({
        template_id: `ctx_rec_${topRec.toLowerCase().replace(/\s+/g, "_")}_${picked.usedLens || "base"}`,
        topic_key: picked.usedLens ? `lens_${picked.usedLens}` : "recovery_context",
        source_type: "recovery_context",
        source_badge: picked.usedLens ? "exploratory" : "logs",
        is_exploratory: false,
        lens_blended: Boolean(picked.usedLens),
        evidenceStrength: score >= 4 ? 0.84 : 0.58,
        evidence_summary: `today_recovery:${topRec}:${picked.usedLens || "base"}`,
        evidence_chips: ko ? [rLabel, `오늘 ${score}/5`] : [rLabel, `Today ${score}/5`],
        headline: picked.headline,
        body: picked.body,
        tip: ko
          ? `'${rLabel}'이(가) 좋은 날의 공통 조건인지 다음 기록에서도 확인해 볼게요.`
          : `We'll keep checking whether ${rLabel} shows up consistently on your stronger days.`
      });
    }

    // 8) Safe Open Reflection fallback
    candidates.push({
      template_id: "open_pace_reflection_v1",
      topic_key: "open_reflection",
      source_type: "open_reflection",
      source_badge: "logs",
      is_exploratory: false,
      evidenceStrength: 0.34,
      evidence_summary: `baseline_score:${score}`,
      evidence_chips: ko ? [`오늘 ${score}/5`, "초기 관찰"] : [`Today ${score}/5`, "Early log"],
      headline: ko ? "힘들이지 않고 흘러간 순간이 힌트일 수 있어요." : "What felt effortless today may be your first clue.",
      body: ko
        ? "큰 사건이 없는 날일수록 평소 리듬이 그대로 드러나요. 오늘 유독 저항 없이 풀렸던 10분을 떠올려 보면 의외의 단서가 보일지도 몰라요."
        : "Ordinary days often reveal your true baseline best—notice which 10 minutes felt strangely effortless.",
      tip: ko
        ? "며칠의 기록이 모이면 평범한 날과 힘든 날의 진짜 차이가 드러나요."
        : "A few more logs will begin separating what genuinely lifts you from background noise."
    });

    // 9) Optional standalone Exploratory Topic (only wins if user logged zero tags / open_reflection only)
    if (expTopic) candidates.push(expTopic);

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

    // Single unified observation output (NEVER glues a separate 2nd birthdate line!)
    let finalHeadline = winner.headline;
    let finalBody = winner.body;
    let finalBadge = winner.source_badge || (winner.is_exploratory ? "exploratory" : "logs");
    let rhythmExposed = Boolean(winner.is_exploratory || winner.lens_blended);
    let rhythmBlended = Boolean(winner.lens_blended);
    let finalChips = Array.isArray(winner.evidence_chips) ? [...winner.evidence_chips] : [];

    // Only when a pure standalone expTopic won (e.g. zero tags logged), anchor it smoothly in 1 cohesive paragraph
    if (expTopic && readiness.tier === 0 && winner.is_exploratory && latest) {
      finalBadge = "exploratory";
      rhythmExposed = true;
      rhythmBlended = true;
      finalChips = ko ? [`오늘 ${score}/5`] : [`Today ${score}/5`];
    }

    return {
      headline: finalHeadline,
      body: finalBody,
      tip: winner.tip,
      template_id: winner.template_id,
      topic_key: winner.topic_key,
      source_type: winner.source_type,
      source_badge: finalBadge, // "logs" | "exploratory"
      evidence_chips: finalChips.slice(0, 3),
      rhythm_exposed: rhythmExposed,
      rhythm_blended: rhythmBlended,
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

  // =========================================================================
  // 3. PROGRESSIVE PATTERN REVEAL (Day 5 / 10 / 15) — 0% Biorhythm Weight
  // =========================================================================
  function computeDeepEntryStats(entries) {
    const valid = deduplicateByDate(entries);
    const n = valid.length;
    const overallAvg = n ? valid.reduce((s, e) => s + e.emotionScale, 0) / n : 0;

    const recStats = {};
    const drainStats = {};
    const pairStats = {};
    const contextSplit = {}; // tag -> { heavy: [], calm: [] }
    const noneNextDeltas = [];
    const activeNextDeltas = [];
    const lowDayRebounds = []; // next-day delta after emotionScale <= 2
    const weekdayBuckets = {};
    const drainBucketCounts = { social_demand: 0, cognitive_load: 0, physical_depletion: 0 };
    const recBucketScores = { movement_space: [], sensory_rest: [], connection_momentum: [] };
    const recBucketNextDeltas = { movement_space: [], sensory_rest: [], connection_momentum: [] };

    valid.forEach((e, idx) => {
      const { drains, recoveries, noRecovery } = extractEntryTags(e);
      const next = valid[idx + 1] || null;
      const isAdjacent = next && e.dateISO && next.dateISO ? diffCalendarDays(e.dateISO, next.dateISO) === 1 : false;
      const nextDelta = isAdjacent ? next.emotionScale - e.emotionScale : null;

      if (e.emotionScale <= 2 && nextDelta !== null) {
        lowDayRebounds.push(nextDelta);
      }

      if (e.dateISO) {
        const dt = parseISODateLocal(e.dateISO);
        if (dt) {
          const wd = dt.getDay();
          if (!weekdayBuckets[wd]) weekdayBuckets[wd] = [];
          weekdayBuckets[wd].push(e.emotionScale);
        }
      }

      drains.forEach((d) => {
        if (!drainStats[d]) drainStats[d] = { tag: d, scores: [], nextDeltas: [] };
        drainStats[d].scores.push(e.emotionScale);
        if (nextDelta !== null) drainStats[d].nextDeltas.push(nextDelta);
        const db = getDrainBucket(d);
        if (db) drainBucketCounts[db] += 1;
      });

      const isHeavyDay = drains.length > 0 || e.emotionScale <= 2;

      if (noRecovery && recoveries.length === 0) {
        if (nextDelta !== null) noneNextDeltas.push(nextDelta);
      } else if (recoveries.length > 0 && nextDelta !== null) {
        activeNextDeltas.push(nextDelta);
      }

      recoveries.forEach((r) => {
        if (!recStats[r]) recStats[r] = { tag: r, scores: [], nextDeltas: [] };
        recStats[r].scores.push(e.emotionScale);
        if (nextDelta !== null) recStats[r].nextDeltas.push(nextDelta);

        if (!contextSplit[r]) contextSplit[r] = { tag: r, heavyScores: [], calmScores: [], heavyNext: [], calmNext: [] };
        if (isHeavyDay) {
          contextSplit[r].heavyScores.push(e.emotionScale);
          if (nextDelta !== null) contextSplit[r].heavyNext.push(nextDelta);
        } else {
          contextSplit[r].calmScores.push(e.emotionScale);
          if (nextDelta !== null) contextSplit[r].calmNext.push(nextDelta);
        }

        const rb = getRecoveryBucket(r);
        if (rb) {
          recBucketScores[rb].push(e.emotionScale);
          if (nextDelta !== null) recBucketNextDeltas[rb].push(nextDelta);
        }

        drains.forEach((d) => {
          const key = `${d}||${r}`;
          if (!pairStats[key]) pairStats[key] = { drain: d, recovery: r, scores: [], nextDeltas: [] };
          pairStats[key].scores.push(e.emotionScale);
          if (nextDelta !== null) pairStats[key].nextDeltas.push(nextDelta);
        });
      });
    });

    const avgArr = (arr) => (arr && arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);

    const recList = Object.values(recStats).map((s) => ({
      tag: s.tag,
      count: s.scores.length,
      avg: avgArr(s.scores),
      lift: avgArr(s.scores) - overallAvg,
      nextCount: s.nextDeltas.length,
      nextDelta: avgArr(s.nextDeltas)
    }));

    const drainList = Object.values(drainStats).map((s) => ({
      tag: s.tag,
      count: s.scores.length,
      avg: avgArr(s.scores),
      lift: avgArr(s.scores) - overallAvg,
      nextCount: s.nextDeltas.length,
      nextDelta: avgArr(s.nextDeltas)
    })).sort((a, b) => a.lift - b.lift);

    const pairList = Object.values(pairStats).map((p) => ({
      drain: p.drain,
      recovery: p.recovery,
      count: p.scores.length,
      avg: avgArr(p.scores),
      nextCount: p.nextDeltas.length,
      nextDelta: avgArr(p.nextDeltas)
    })).sort((a, b) => ((b.nextDelta ?? -99) - (a.nextDelta ?? -99)) || (b.count - a.count));

    const splitList = Object.values(contextSplit)
      .filter((s) => s.heavyScores.length >= 1 && s.calmScores.length >= 1 && (s.heavyScores.length + s.calmScores.length) >= 3)
      .map((s) => {
        const heavyAvg = avgArr(s.heavyScores);
        const calmAvg = avgArr(s.calmScores);
        const heavyNext = avgArr(s.heavyNext);
        const calmNext = avgArr(s.calmNext);
        return {
          tag: s.tag,
          heavyCount: s.heavyScores.length,
          calmCount: s.calmScores.length,
          heavyAvg,
          calmAvg,
          heavyNext,
          calmNext,
          gap: Math.abs((heavyNext !== null && calmNext !== null) ? (heavyNext - calmNext) : (calmAvg - heavyAvg))
        };
      })
      .sort((a, b) => b.gap - a.gap);

    const dayNamesEn = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const dayNamesKo = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];
    const weekdayList = Object.keys(weekdayBuckets)
      .map((k) => {
        const wd = Number(k);
        const arr = weekdayBuckets[k];
        return { wd, en: dayNamesEn[wd], ko: dayNamesKo[wd], avg: avgArr(arr), count: arr.length };
      })
      .filter((w) => w.count >= 2)
      .sort((a, b) => a.avg - b.avg);

    const recBucketSummary = Object.keys(recBucketScores)
      .filter((b) => recBucketScores[b].length >= 2)
      .map((b) => ({
        bucket: b,
        count: recBucketScores[b].length,
        avg: avgArr(recBucketScores[b]),
        lift: avgArr(recBucketScores[b]) - overallAvg,
        nextCount: recBucketNextDeltas[b].length,
        nextDelta: avgArr(recBucketNextDeltas[b])
      }))
      .sort((a, b) => ((b.nextDelta ?? b.lift) - (a.nextDelta ?? a.lift)));

    return {
      valid,
      n,
      overallAvg,
      recList,
      drainList,
      pairList,
      splitList,
      weekdayList,
      drainBucketCounts,
      recBucketSummary,
      noneNextCount: noneNextDeltas.length,
      noneNextDelta: avgArr(noneNextDeltas),
      activeNextCount: activeNextDeltas.length,
      activeNextDelta: avgArr(activeNextDeltas),
      lowDayReboundCount: lowDayRebounds.length,
      lowDayReboundAvg: avgArr(lowDayRebounds)
    };
  }

  function buildEvidenceCaption(sampleCount, lang) {
    const ko = lang === "ko";
    if (sampleCount < 4) {
      return ko
        ? `초기 관찰 (${sampleCount}회 기록) · 데이터가 더 쌓이면 선명해져요`
        : `Early observation (${sampleCount} logs) · Requires more data`;
    }
    return ko
      ? `관찰된 경향 (${sampleCount}회 기록) · 인과관계가 아닌 반복 상관`
      : `Observed pattern (${sampleCount} logs) · Association, not causation`;
  }

  function buildProgressiveDiscovery({
    entries,
    analysis,
    selfBelief = null,
    ahaHistory = [],
    closedLoopLogs = [],
    lang = "en",
    tagLabelFn = (t) => t
  }) {
    const ko = lang === "ko";
    const stats = computeDeepEntryStats(entries);
    const dismissedIds = new Set((ahaHistory || []).filter((h) => h && h.rating === "off").map((h) => h.discovery_id));
    const knownIds = new Set((ahaHistory || []).filter((h) => h && h.rating === "known").map((h) => h.discovery_id));
    const dismissedTags = new Set((ahaHistory || []).filter((h) => h && h.rating === "off" && h.tag).map((h) => h.tag));

    const candidates = [];

    // 1) Self-Belief vs Observed Reality (ONLY when user actually answered Self-Belief — NEVER invented when skipped!)
    const expRec = selfBelief && selfBelief.expectedRecovery ? selfBelief.expectedRecovery : null;
    if (expRec && stats.n >= 5) {
      const expStat = stats.recList.find((r) => r.tag === expRec);
      // Prefer next-day delta comparison when both have consecutive-day observations
      const bestNextOther = [...stats.recList]
        .filter((r) => r.tag !== expRec && !dismissedTags.has(r.tag) && r.nextCount >= 2 && r.nextDelta !== null)
        .sort((a, b) => b.nextDelta - a.nextDelta)[0];

      if (expStat && expStat.nextCount >= 1 && expStat.nextDelta !== null && bestNextOther && (bestNextOther.nextDelta - expStat.nextDelta) >= 0.45) {
        const id = `disc_belief_next_${expRec.toLowerCase().replace(/\s+/g, "_")}_vs_${bestNextOther.tag.toLowerCase().replace(/\s+/g, "_")}`;
        if (!dismissedIds.has(id)) {
          candidates.push({
            id,
            kind: "belief_contrast_nextday",
            tag: bestNextOther.tag,
            priority: 100 - (knownIds.has(id) ? 30 : 0),
            sampleCount: expStat.nextCount + bestNextOther.nextCount,
            headline: ko
              ? "당장 좋은 것과 내일을 살리는 것은 달랐어요."
              : "What feels good today may not be what helps you tomorrow.",
            summary: ko
              ? `평소 기대한 '${tagLabelFn(expRec)}'보다 '${tagLabelFn(bestNextOther.tag)}'을(를) 기록한 다음 날 컨디션 변화가 더 컸어요.`
              : `Next-day energy moved more positively after ${tagLabelFn(bestNextOther.tag)} than after ${tagLabelFn(expRec)}, which you expected most.`,
            comparison: {
              left: {
                eyebrow: ko ? "예상한 회복" : "YOU EXPECTED",
                title: tagLabelFn(expRec),
                metric: formatSignedDelta(expStat.nextDelta),
                sub: ko ? "다음 날 변화" : "Next-day change",
                sample: `n = ${expStat.nextCount}d`,
                tone: "muted"
              },
              right: {
                eyebrow: ko ? "기록이 보여준 흐름" : "YOUR RECORDS SUGGEST",
                title: tagLabelFn(bestNextOther.tag),
                metric: formatSignedDelta(bestNextOther.nextDelta),
                sub: ko ? "다음 날 변화" : "Next-day change",
                sample: `n = ${bestNextOther.nextCount}d`,
                tone: "teal"
              }
            },
            evidenceNote: buildEvidenceCaption(expStat.nextCount + bestNextOther.nextCount, lang)
          });
        }
      } else {
        // Same-day lift comparison against expected recovery (requires >= 0.45 real gap)
        const bestLiftOther = [...stats.recList]
          .filter((r) => r.tag !== expRec && !dismissedTags.has(r.tag) && r.count >= 2)
          .sort((a, b) => b.lift - a.lift)[0];
        if (expStat && expStat.count >= 1 && bestLiftOther && (bestLiftOther.avg - expStat.avg) >= 0.45) {
          const id = `disc_belief_lift_${expRec.toLowerCase().replace(/\s+/g, "_")}_vs_${bestLiftOther.tag.toLowerCase().replace(/\s+/g, "_")}`;
          if (!dismissedIds.has(id)) {
            candidates.push({
              id,
              kind: "belief_contrast_sameday",
              tag: bestLiftOther.tag,
              priority: 92 - (knownIds.has(id) ? 30 : 0),
              sampleCount: expStat.count + bestLiftOther.count,
              headline: ko
                ? "예상했던 회복법과 실제 기록에 차이가 있어요."
                : "Your records tell a different story from your expectation.",
              summary: ko
                ? `'${tagLabelFn(expRec)}'보다 '${tagLabelFn(bestLiftOther.tag)}'이(가) 함께한 날의 평균 컨디션이 더 높았어요.`
                : `Days with ${tagLabelFn(bestLiftOther.tag)} averaged higher than days with ${tagLabelFn(expRec)}.`,
              comparison: {
                left: {
                  eyebrow: ko ? "예상한 회복" : "YOU EXPECTED",
                  title: tagLabelFn(expRec),
                  metric: `${expStat.avg.toFixed(1)}`,
                  sub: ko ? "기록일 평균 (/5)" : "Avg mood (/5)",
                  sample: `n = ${expStat.count}d`,
                  tone: "muted"
                },
                right: {
                  eyebrow: ko ? "기록이 보여준 흐름" : "YOUR RECORDS SUGGEST",
                  title: tagLabelFn(bestLiftOther.tag),
                  metric: `${bestLiftOther.avg.toFixed(1)}`,
                  sub: ko ? "기록일 평균 (/5)" : "Avg mood (/5)",
                  sample: `n = ${bestLiftOther.count}d`,
                  tone: "teal"
                }
              },
              evidenceNote: buildEvidenceCaption(expStat.count + bestLiftOther.count, lang)
            });
          }
        }
      }
    }

    // 1b) Custom Self-Belief Recovery vs Observed Top Recovery (Honest: NEVER fabricates numeric score for free-text!)
    const expRecCustom = (!expRec && selfBelief && selfBelief.expectedRecoveryCustom) ? String(selfBelief.expectedRecoveryCustom).trim() : null;
    if (expRecCustom && stats.n >= 5) {
      const bestRec = [...stats.recList]
        .filter((r) => !dismissedTags.has(r.tag) && r.count >= 2 && r.lift >= 0.25)
        .sort((a, b) => ((b.nextDelta ?? b.lift) - (a.nextDelta ?? a.lift)))[0];
      if (bestRec) {
        const id = `disc_belief_custom_rec_vs_${bestRec.tag.toLowerCase().replace(/\s+/g, "_")}`;
        if (!dismissedIds.has(id)) {
          const useNext = bestRec.nextCount >= 2 && bestRec.nextDelta !== null;
          candidates.push({
            id,
            kind: "belief_contrast_custom",
            tag: bestRec.tag,
            priority: 88 - (knownIds.has(id) ? 30 : 0),
            sampleCount: bestRec.count,
            headline: ko
              ? "기록 속에서 또 하나의 회복 단서가 나타났어요."
              : "Your records surfaced another recovery clue beyond your Day 1 note.",
            summary: ko
              ? `처음에 '${expRecCustom}'을(를) 예상하셨지만, 실제 기록에서는 '${tagLabelFn(bestRec.tag)}'이(가) 함께한 날 컨디션이 눈에 띄게 높았어요.`
              : `You started with "${expRecCustom}" in mind — in your actual check-ins so far, ${tagLabelFn(bestRec.tag)} stood out most clearly.`,
            comparison: {
              left: {
                eyebrow: ko ? "예상한 회복" : "YOU EXPECTED",
                title: expRecCustom,
                metric: ko ? "직접 입력" : "Custom",
                sub: ko ? "Day 1 메모" : "Day 1 note",
                sample: "Day 1",
                tone: "muted"
              },
              right: {
                eyebrow: ko ? "기록이 보여준 흐름" : "YOUR RECORDS SUGGEST",
                title: tagLabelFn(bestRec.tag),
                metric: useNext ? formatSignedDelta(bestRec.nextDelta) : `${bestRec.avg.toFixed(1)}`,
                sub: useNext ? (ko ? "다음 날 변화" : "Next-day change") : (ko ? "기록일 평균 (/5)" : "Avg mood (/5)"),
                sample: `n = ${useNext ? bestRec.nextCount : bestRec.count}d`,
                tone: "teal"
              }
            },
            evidenceNote: buildEvidenceCaption(bestRec.count, lang)
          });
        }
      }
    }

    // 2) Self-Belief Drain vs Observed Top Drain (if user expected a different drain)
    const expDrain = selfBelief && selfBelief.expectedDrain ? selfBelief.expectedDrain : null;
    const expDrainCustom = (!expDrain && selfBelief && selfBelief.expectedDrainCustom) ? String(selfBelief.expectedDrainCustom).trim() : null;
    if (expDrainCustom && stats.n >= 5 && stats.drainList.length >= 1) {
      const topDrain = stats.drainList.find((d) => d.count >= 2 && d.lift <= -0.35);
      if (topDrain) {
        const id = `disc_belief_custom_drain_vs_${topDrain.tag.toLowerCase().replace(/\s+/g, "_")}`;
        if (!dismissedIds.has(id)) {
          candidates.push({
            id,
            kind: "belief_drain_custom",
            tag: topDrain.tag,
            priority: 82 - (knownIds.has(id) ? 28 : 0),
            sampleCount: topDrain.count,
            headline: ko
              ? "실제 기록에서 눈에 띄는 소모 요인이 드러났어요."
              : "A clear energy drainer stood out in your actual logs.",
            summary: ko
              ? `처음에 '${expDrainCustom}'을(를) 떠올리셨지만, 실제 체크인에서는 '${tagLabelFn(topDrain.tag)}'이(가) 있던 날 에너지가 뚜렷하게 낮았어요.`
              : `You noted "${expDrainCustom}" on Day 1 — in your actual check-ins, ${tagLabelFn(topDrain.tag)} weighed most heavily on your energy.`,
            comparison: {
              left: {
                eyebrow: ko ? "예상한 소모 요인" : "YOU EXPECTED",
                title: expDrainCustom,
                metric: ko ? "직접 입력" : "Custom",
                sub: ko ? "Day 1 메모" : "Day 1 note",
                sample: "Day 1",
                tone: "muted"
              },
              right: {
                eyebrow: ko ? "실제 소모 1위" : "YOUR RECORDS SHOW",
                title: tagLabelFn(topDrain.tag),
                metric: `${topDrain.avg.toFixed(1)}`,
                sub: ko ? "평균 컨디션 (/5)" : "Avg mood (/5)",
                sample: `n = ${topDrain.count}d`,
                tone: "rose"
              }
            },
            evidenceNote: buildEvidenceCaption(topDrain.count, lang)
          });
        }
      }
    }
    if (expDrain && stats.n >= 5 && stats.drainList.length >= 1) {
      const topDrain = stats.drainList.find((d) => d.tag !== expDrain && d.count >= 2 && d.lift <= -0.35);
      const expDrainStat = stats.drainList.find((d) => d.tag === expDrain);
      if (topDrain && (!expDrainStat || expDrainStat.avg - topDrain.avg >= 0.4)) {
        const id = `disc_belief_drain_${expDrain.toLowerCase().replace(/\s+/g, "_")}_vs_${topDrain.tag.toLowerCase().replace(/\s+/g, "_")}`;
        if (!dismissedIds.has(id)) {
          candidates.push({
            id,
            kind: "belief_drain_contrast",
            tag: topDrain.tag,
            priority: 86 - (knownIds.has(id) ? 28 : 0),
            sampleCount: topDrain.count + (expDrainStat ? expDrainStat.count : 0),
            headline: ko
              ? "진짜 에너지를 깎는 요인은 따로 있었어요."
              : "What actually drains you wasn't what you first expected.",
            summary: ko
              ? `'${tagLabelFn(expDrain)}'보다 '${tagLabelFn(topDrain.tag)}'이(가) 있던 날의 에너지가 더 낮게 기록됐어요.`
              : `Check-ins with ${tagLabelFn(topDrain.tag)} landed lower than expected compared to ${tagLabelFn(expDrain)}.`,
            comparison: {
              left: {
                eyebrow: ko ? "예상한 소모 요인" : "YOU EXPECTED",
                title: tagLabelFn(expDrain),
                metric: expDrainStat ? `${expDrainStat.avg.toFixed(1)}` : (ko ? "미기록" : "0d"),
                sub: expDrainStat ? (ko ? "평균 컨디션 (/5)" : "Avg mood (/5)") : (ko ? "최근 기록 없음" : "Not logged yet"),
                sample: `n = ${expDrainStat ? expDrainStat.count : 0}d`,
                tone: "muted"
              },
              right: {
                eyebrow: ko ? "실제 소모 1위" : "YOUR RECORDS SHOW",
                title: tagLabelFn(topDrain.tag),
                metric: `${topDrain.avg.toFixed(1)}`,
                sub: ko ? "평균 컨디션 (/5)" : "Avg mood (/5)",
                sample: `n = ${topDrain.count}d`,
                tone: "rose"
              }
            },
            evidenceNote: buildEvidenceCaption(topDrain.count + (expDrainStat ? expDrainStat.count : 0), lang)
          });
        }
      }
    }

    // 3) "None today" Next-Day Carryover vs Active Reset
    if (stats.noneNextCount >= 1 && stats.activeNextCount >= 2 && (stats.activeNextDelta - stats.noneNextDelta) >= 0.45) {
      const id = "disc_none_vs_active_nextday";
      if (!dismissedIds.has(id)) {
        candidates.push({
          id,
          kind: "none_vs_active",
          tag: "None",
          priority: 82 - (knownIds.has(id) ? 25 : 0),
          sampleCount: stats.noneNextCount + stats.activeNextCount,
          headline: ko
            ? "그냥 버틴 날의 피로는 다음 날까지 남았어요."
            : "Skipping a reset tended to carry into the next day.",
          summary: ko
            ? "작은 회복이라도 챙긴 날은 다음 날 반등 폭이 뚜렷하게 달랐어요."
            : "Days with even one small reset showed a noticeably stronger next-day shift than 'None today' days.",
          comparison: {
            left: {
              eyebrow: ko ? "회복 없던 날" : "NONE TODAY",
              title: ko ? "그냥 버팀" : "No reset logged",
              metric: formatSignedDelta(stats.noneNextDelta),
              sub: ko ? "다음 날 변화" : "Next-day change",
              sample: `n = ${stats.noneNextCount}d`,
              tone: "rose"
            },
            right: {
              eyebrow: ko ? "작은 회복 챙긴 날" : "ANY SMALL RESET",
              title: ko ? "회복 행동 기록" : "Recovery logged",
              metric: formatSignedDelta(stats.activeNextDelta),
              sub: ko ? "다음 날 변화" : "Next-day change",
              sample: `n = ${stats.activeNextCount}d`,
              tone: "teal"
            }
          },
          evidenceNote: buildEvidenceCaption(stats.noneNextCount + stats.activeNextCount, lang)
        });
      }
    }

    // 4) Context Split (Same recovery behaves differently on heavy vs steady days — great for Day 10!)
    const bestSplit = stats.splitList.find((s) => !dismissedTags.has(s.tag) && s.gap >= 0.5);
    if (bestSplit) {
      const id = `disc_context_split_${bestSplit.tag.toLowerCase().replace(/\s+/g, "_")}`;
      if (!dismissedIds.has(id)) {
        const useNext = bestSplit.heavyNext !== null && bestSplit.calmNext !== null;
        const leftVal = useNext ? formatSignedDelta(bestSplit.heavyNext) : bestSplit.heavyAvg.toFixed(1);
        const rightVal = useNext ? formatSignedDelta(bestSplit.calmNext) : bestSplit.calmAvg.toFixed(1);
        const subLbl = useNext ? (ko ? "다음 날 변화" : "Next-day change") : (ko ? "당일 평균 (/5)" : "Same-day avg (/5)");
        candidates.push({
          id,
          kind: "context_split",
          tag: bestSplit.tag,
          priority: 80 - (knownIds.has(id) ? 25 : 0),
          sampleCount: bestSplit.heavyCount + bestSplit.calmCount,
          headline: ko
            ? `같은 '${tagLabelFn(bestSplit.tag)}'도 상황에 따라 결과가 달랐어요.`
            : `The same habit worked differently depending on your day.`,
          summary: ko
            ? `소모가 큰 날과 평온한 날에서 '${tagLabelFn(bestSplit.tag)}' 이후의 컨디션 흐름이 뚜렷하게 갈렸어요.`
            : `${tagLabelFn(bestSplit.tag)} landed differently on demanding days versus steadier days.`,
          comparison: {
            left: {
              eyebrow: ko ? "소모가 큰 날" : "ON HEAVY DAYS",
              title: tagLabelFn(bestSplit.tag),
              metric: leftVal,
              sub: subLbl,
              sample: `n = ${bestSplit.heavyCount}d`,
              tone: "amber"
            },
            right: {
              eyebrow: ko ? "평온한 날" : "ON STEADY DAYS",
              title: tagLabelFn(bestSplit.tag),
              metric: rightVal,
              sub: subLbl,
              sample: `n = ${bestSplit.calmCount}d`,
              tone: "teal"
            }
          },
          evidenceNote: buildEvidenceCaption(bestSplit.heavyCount + bestSplit.calmCount, lang)
        });
      }
    }

    // 5) Drain × Recovery Rebound Pair (Concrete situational formula)
    const bestPair = stats.pairList.find((p) => !dismissedTags.has(p.recovery) && p.count >= 2 && (p.nextDelta === null || p.nextDelta >= 0.3));
    if (bestPair) {
      const id = `disc_pair_${bestPair.drain.toLowerCase().replace(/\s+/g, "_")}_${bestPair.recovery.toLowerCase().replace(/\s+/g, "_")}`;
      if (!dismissedIds.has(id)) {
        const drainStat = stats.drainList.find((d) => d.tag === bestPair.drain);
        const hasNext = bestPair.nextCount >= 1 && bestPair.nextDelta !== null;
        candidates.push({
          id,
          kind: "drain_recovery_pair",
          tag: bestPair.recovery,
          priority: 76 - (knownIds.has(id) ? 25 : 0),
          sampleCount: bestPair.count,
          headline: ko
            ? `'${tagLabelFn(bestPair.drain)}'이(가) 있던 날, 가장 잘 버텨준 조합.`
            : `What helped absorb your ${tagLabelFn(bestPair.drain).toLowerCase()} days.`,
          summary: ko
            ? `'${tagLabelFn(bestPair.drain)}'과 '${tagLabelFn(bestPair.recovery)}'이(가) 함께 기록된 날의 회복 흐름이 두드러졌어요.`
            : `Pairing ${tagLabelFn(bestPair.recovery)} with ${tagLabelFn(bestPair.drain)} stood out across your logs.`,
          comparison: {
            left: {
              eyebrow: ko ? "소모 요인 평균" : "DRAIN BASELINE",
              title: tagLabelFn(bestPair.drain),
              metric: drainStat ? `${drainStat.avg.toFixed(1)}` : `${stats.overallAvg.toFixed(1)}`,
              sub: ko ? "해당 요인일 평균" : "Avg on drain days",
              sample: `n = ${drainStat ? drainStat.count : bestPair.count}d`,
              tone: "rose"
            },
            right: {
              eyebrow: ko ? "회복 조합 결과" : "WITH THIS RESET",
              title: tagLabelFn(bestPair.recovery),
              metric: hasNext ? formatSignedDelta(bestPair.nextDelta) : `${bestPair.avg.toFixed(1)}`,
              sub: hasNext ? (ko ? "다음 날 변화" : "Next-day change") : (ko ? "조합일 평균 (/5)" : "Paired avg (/5)"),
              sample: `n = ${hasNext ? bestPair.nextCount : bestPair.count}d`,
              tone: "teal"
            }
          },
          evidenceNote: buildEvidenceCaption(bestPair.count, lang)
        });
      }
    }

    // 6) Next-Day Carryover Gap between two observed recovery actions (works even when Self-Belief was skipped!)
    const nextRanked = [...stats.recList]
      .filter((r) => !dismissedTags.has(r.tag) && r.nextCount >= 2 && r.nextDelta !== null)
      .sort((a, b) => b.nextDelta - a.nextDelta);
    if (nextRanked.length >= 2) {
      const topR = nextRanked[0];
      const botR = nextRanked[nextRanked.length - 1];
      if ((topR.nextDelta - botR.nextDelta) >= 0.5) {
        const id = `disc_nextgap_${topR.tag.toLowerCase().replace(/\s+/g, "_")}_vs_${botR.tag.toLowerCase().replace(/\s+/g, "_")}`;
        if (!dismissedIds.has(id)) {
          candidates.push({
            id,
            kind: "nextday_carryover_gap",
            tag: topR.tag,
            priority: 74 - (knownIds.has(id) ? 25 : 0),
            sampleCount: topR.nextCount + botR.nextCount,
            headline: ko
              ? "다음 날까지 힘이 남는 회복법이 따로 있었어요."
              : "Not every break carries into the next day equally.",
            summary: ko
              ? `'${tagLabelFn(topR.tag)}' 이후의 다음 날 변화가 '${tagLabelFn(botR.tag)}'보다 뚜렷하게 앞섰어요.`
              : `Next-day check-ins moved higher after ${tagLabelFn(topR.tag)} than after ${tagLabelFn(botR.tag)}.`,
            comparison: {
              left: {
                eyebrow: ko ? "단기 전환에 가까움" : "SHORTER CARRYOVER",
                title: tagLabelFn(botR.tag),
                metric: formatSignedDelta(botR.nextDelta),
                sub: ko ? "다음 날 변화" : "Next-day change",
                sample: `n = ${botR.nextCount}d`,
                tone: "muted"
              },
              right: {
                eyebrow: ko ? "다음 날까지 이어짐" : "STRONGER CARRYOVER",
                title: tagLabelFn(topR.tag),
                metric: formatSignedDelta(topR.nextDelta),
                sub: ko ? "다음 날 변화" : "Next-day change",
                sample: `n = ${topR.nextCount}d`,
                tone: "teal"
              }
            },
            evidenceNote: buildEvidenceCaption(topR.nextCount + botR.nextCount, lang)
          });
        }
      }
    }

    // 7) Closed-Loop Observation (Day 10+ when user actually performed a suggested action >= 2x)
    const performedLogs = (closedLoopLogs || []).filter((l) => l && l.performed === true && l.tag);
    if (performedLogs.length >= 2) {
      const byTag = {};
      performedLogs.forEach((l) => {
        if (!byTag[l.tag]) byTag[l.tag] = [];
        byTag[l.tag].push(l);
      });
      const topTried = Object.entries(byTag).sort((a, b) => b[1].length - a[1].length)[0];
      if (topTried && topTried[1].length >= 2) {
        const tTag = topTried[0];
        const logsArr = topTried[1];
        const helpfulCount = logsArr.filter((l) => l.feltHelpful === true).length;
        const id = `disc_closed_loop_${tTag.toLowerCase().replace(/\s+/g, "_")}`;
        if (!dismissedIds.has(id)) {
          candidates.push({
            id,
            kind: "closed_loop_learned",
            tag: tTag,
            priority: 72 - (knownIds.has(id) ? 20 : 0),
            sampleCount: logsArr.length,
            headline: ko
              ? `직접 해본 '${tagLabelFn(tTag)}'의 기록이 쌓였어요.`
              : `What you've noticed from trying ${tagLabelFn(tTag)}.`,
            summary: ko
              ? `${logsArr.length}번 직접 시도한 기록이 모였어요. 다른 변수도 함께 작용하지만, 내 흐름과 맞는지 확인해 볼 근거가 생겼습니다.`
              : `You logged trying ${tagLabelFn(tTag)} ${logsArr.length} times—early personal evidence alongside other daily factors.`,
            comparison: {
              left: {
                eyebrow: ko ? "실제 시도 횟수" : "TIMES TRIED",
                title: tagLabelFn(tTag),
                metric: `${logsArr.length}x`,
                sub: ko ? "수행 확인됨" : "Logged as tried",
                sample: `n = ${logsArr.length}`,
                tone: "amber"
              },
              right: {
                eyebrow: ko ? "도움됨 응답" : "FELT HELPFUL",
                title: ko ? "체감 반응" : "Your reflection",
                metric: `${helpfulCount}/${logsArr.length}`,
                sub: ko ? "체감 기록" : "Felt helpful",
                sample: ko ? "인과 단정 아님" : "Non-causal",
                tone: "teal"
              }
            },
            evidenceNote: buildEvidenceCaption(logsArr.length, lang)
          });
        }
      }
    }

    // 8) Weekday Rhythm Contrast (Great for Day 15 Deeper Discovery!)
    if (stats.weekdayList.length >= 2) {
      const lowWd = stats.weekdayList[0];
      const highWd = stats.weekdayList[stats.weekdayList.length - 1];
      if ((highWd.avg - lowWd.avg) >= 0.6) {
        const id = `disc_weekday_${lowWd.wd}_vs_${highWd.wd}`;
        if (!dismissedIds.has(id)) {
          candidates.push({
            id,
            kind: "weekday_rhythm",
            tag: lowWd.en,
            priority: 68 - (knownIds.has(id) ? 20 : 0),
            sampleCount: lowWd.count + highWd.count,
            headline: ko
              ? `주간 리듬에서 '${lowWd.ko}'과 '${highWd.ko}'의 간격이 컸어요.`
              : `Your weekly rhythm dips on ${lowWd.en} and peaks on ${highWd.en}.`,
            summary: ko
              ? `같은 한 주 안에서도 요일에 따라 평균 ${(highWd.avg - lowWd.avg).toFixed(1)}점의 에너지 차이가 반복됐어요.`
              : `Across your logs, ${highWd.en} averaged ${(highWd.avg - lowWd.avg).toFixed(1)} points higher than ${lowWd.en}.`,
            comparison: {
              left: {
                eyebrow: ko ? "가장 무거운 요일" : "HEAVIEST DAY",
                title: ko ? lowWd.ko : lowWd.en,
                metric: `${lowWd.avg.toFixed(1)}`,
                sub: ko ? "평균 컨디션 (/5)" : "Avg mood (/5)",
                sample: `n = ${lowWd.count}d`,
                tone: "rose"
              },
              right: {
                eyebrow: ko ? "가장 가벼운 요일" : "STEADIEST DAY",
                title: ko ? highWd.ko : highWd.en,
                metric: `${highWd.avg.toFixed(1)}`,
                sub: ko ? "평균 컨디션 (/5)" : "Avg mood (/5)",
                sample: `n = ${highWd.count}d`,
                tone: "teal"
              }
            },
            evidenceNote: buildEvidenceCaption(lowWd.count + highWd.count, lang)
          });
        }
      }
    }

    // 9) Recovery Bucket Fallback (2x3 Bucket comparison when individual tags are spread thin on Day 5)
    if (stats.recBucketSummary.length >= 2) {
      const topB = stats.recBucketSummary[0];
      const botB = stats.recBucketSummary[stats.recBucketSummary.length - 1];
      const gap = (topB.nextDelta !== null && botB.nextDelta !== null)
        ? (topB.nextDelta - botB.nextDelta)
        : (topB.avg - botB.avg);
      if (gap >= 0.45) {
        const useNext = topB.nextDelta !== null && botB.nextDelta !== null;
        const id = `disc_bucket_${topB.bucket}_vs_${botB.bucket}`;
        if (!dismissedIds.has(id)) {
          candidates.push({
            id,
            kind: "bucket_contrast",
            tag: topB.bucket,
            priority: 60 - (knownIds.has(id) ? 20 : 0),
            sampleCount: topB.count + botB.count,
            headline: ko
              ? `'${bucketLabel(topB.bucket, lang)}' 계열이 가장 잘 맞았어요.`
              : `${bucketLabel(topB.bucket, lang)} tended to restore you more.`,
            summary: ko
              ? `초기 기록을 회복 유형별로 묶어 보면 '${bucketLabel(topB.bucket, lang)}' 쪽이 더 뚜렷한 반응을 보였어요.`
              : `Grouped by recovery style, ${bucketLabel(topB.bucket, lang).toLowerCase()} outperformed ${bucketLabel(botB.bucket, lang).toLowerCase()}.`,
            comparison: {
              left: {
                eyebrow: ko ? "덜 반응한 유형" : "LIGHTER SHIFT",
                title: bucketLabel(botB.bucket, lang),
                metric: useNext ? formatSignedDelta(botB.nextDelta) : `${botB.avg.toFixed(1)}`,
                sub: useNext ? (ko ? "다음 날 변화" : "Next-day change") : (ko ? "평균 컨디션 (/5)" : "Avg mood (/5)"),
                sample: `n = ${botB.count}d`,
                tone: "muted"
              },
              right: {
                eyebrow: ko ? "잘 맞은 유형" : "STRONGER SHIFT",
                title: bucketLabel(topB.bucket, lang),
                metric: useNext ? formatSignedDelta(topB.nextDelta) : `${topB.avg.toFixed(1)}`,
                sub: useNext ? (ko ? "다음 날 변화" : "Next-day change") : (ko ? "평균 컨디션 (/5)" : "Avg mood (/5)"),
                sample: `n = ${topB.count}d`,
                tone: "teal"
              }
            },
            evidenceNote: buildEvidenceCaption(topB.count + botB.count, lang)
          });
        }
      }
    }

    // Sort by priority then sampleCount, deduplicate by kind/tag for distinct Day 5 / 10 / 15 slots
    candidates.sort((a, b) => (b.priority - a.priority) || (b.sampleCount - a.sampleCount));

    const picked = [];
    const usedIds = new Set();
    const usedKinds = new Set();
    for (const c of candidates) {
      if (usedIds.has(c.id)) continue;
      if (picked.length > 0 && usedKinds.has(c.kind) && candidates.length > picked.length + 1) continue;
      picked.push(c);
      usedIds.add(c.id);
      usedKinds.add(c.kind);
      if (picked.length === 3) break;
    }

    const tier = analysis && analysis.readiness ? analysis.readiness.tier : computeReadinessTier(entries, 0).tier;
    const makeEmpty = (milestone) => ({
      id: `empty_${milestone}`,
      hasDiscovery: false,
      milestone,
      headline: ko ? "아직 뚜렷한 대비가 잡히지 않았어요." : "Your patterns are still taking shape.",
      summary: ko
        ? "기록 간의 기복이나 태그 조합이 더 모이면 억지로 추측하지 않고 실제 데이터 기반의 발견을 보여드릴게요."
        : "Your check-ins haven't shown a sharp contrast yet—we won't fabricate one. A few more varied days will bring it into focus.",
      comparison: null,
      evidenceNote: ko ? `${stats.n}회 체크인 기록됨 · 추가 데이터 필요` : `${stats.n} check-ins logged · Needs more variation`
    });

    const day5 = tier >= 1 ? (picked[0] ? { ...picked[0], hasDiscovery: true, milestone: "day5" } : makeEmpty("day5")) : null;
    const day10 = tier >= 2 ? (picked[1] ? { ...picked[1], hasDiscovery: true, milestone: "day10" } : makeEmpty("day10")) : null;
    const day15 = tier >= 3 ? (picked[2] ? { ...picked[2], hasDiscovery: true, milestone: "day15" } : makeEmpty("day15")) : null;

    // Active spotlight prioritizes the NEWEST unlocked unrated milestone (Day 15 -> Day 10 -> Day 5)
    const ratedIds = new Set((ahaHistory || []).map((h) => h.discovery_id));
    const newestFirst = [day15, day10, day5].filter((d) => d && d.hasDiscovery);
    const activeSpotlight =
      newestFirst.find((d) => !ratedIds.has(d.id)) ||
      newestFirst[0] ||
      (tier >= 3 ? day15 : tier === 2 ? day10 : day5);

    return {
      tier,
      day5,
      day10,
      day15,
      activeSpotlight,
      allCandidates: picked,
      stats
    };
  }

  // =========================================================================
  // 4. DAY 15 FINAL DELIVERABLE — "You, Decoded." (0% Biorhythm Weight)
  // =========================================================================
  function classifyObservedType(stats, readiness, lang) {
    const ko = lang === "ko";
    const hasEnough = stats.n >= 5 && readiness.taggedDays >= 3 && (stats.recList.length > 0 || stats.drainList.length > 0);
    if (!hasEnough) {
      return {
        id: "still_emerging",
        isEmerging: true,
        title: ko ? "아직 윤곽이 잡히는 중" : "Still Emerging",
        subtitle: ko ? "조금 더 기록이 쌓이면 나만의 유형이 선명해져요." : "A few more varied check-ins will reveal your signature rhythm.",
        summary: ko
          ? "충분한 근거가 모이기 전에는 유형을 임의로 단정하지 않습니다. 다양한 하루의 기록이 쌓이면 소모·회복·반등 속도를 종합해 정리해 드려요."
          : "We don't assign a type before your logs support it. As more varied days come in, Lucida maps how you drain, recover, and rebound.",
        bestConditions: ko
          ? ["지금처럼 10초 체크인을 이어가며 소모와 회복 태그를 함께 남겨주세요."]
          : ["Keep logging drains and resets together so your real operating conditions stand out."],
        axes: {
          drainAxis: ko ? "수집 중" : "Gathering",
          recoveryAxis: ko ? "수집 중" : "Gathering",
          resilience: ko ? "수집 중" : "Gathering"
        },
        honestNote: ko
          ? "고정된 성격 진단이 아닌, 실제 체크인에서 관찰된 현재 흐름입니다."
          : "Reflects observed patterns from your recent logs — not a fixed personality label."
      };
    }

    // Determine Drain Axis
    const drainEntries = Object.entries(stats.drainBucketCounts).sort((a, b) => b[1] - a[1]);
    const topDrainBucket = drainEntries[0] && drainEntries[0][1] > 0 ? drainEntries[0][0] : null;

    // Determine Recovery Axis
    const topRecBucketObj = stats.recBucketSummary[0] || null;
    const topRecTag = [...stats.recList].sort((a, b) => ((b.nextDelta ?? b.lift) - (a.nextDelta ?? a.lift)))[0] || null;
    const topRecBucket = topRecBucketObj ? topRecBucketObj.bucket : (topRecTag ? getRecoveryBucket(topRecTag.tag) : null);

    // Determine Resilience Speed
    let resilienceEn = "Steady pace";
    let resilienceKo = "안정적 회복";
    if (stats.lowDayReboundCount >= 2 && stats.lowDayReboundAvg !== null) {
      if (stats.lowDayReboundAvg >= 1.2) {
        resilienceEn = `Fast rebound (+${stats.lowDayReboundAvg.toFixed(1)} next day)`;
        resilienceKo = `빠른 반등 (다음 날 +${stats.lowDayReboundAvg.toFixed(1)})`;
      } else if (stats.lowDayReboundAvg >= 0.4) {
        resilienceEn = `Gradual rebound (+${stats.lowDayReboundAvg.toFixed(1)} next day)`;
        resilienceKo = `완만한 회복 (다음 날 +${stats.lowDayReboundAvg.toFixed(1)})`;
      } else {
        resilienceEn = "Slow carry-over (needs early buffer)";
        resilienceKo = "여운이 긴 편 (사전 여백 중요)";
      }
    }

    // Multi-axis Observed Profile Selection (Recovery Axis + Drain Axis + Momentum/Steadiness)
    const profiles = {
      open_space_rebuilder: {
        id: "open_space_rebuilder",
        titleEn: "The Open-Space Rebuilder",
        titleKo: "여백과 움직임으로 회복하는 유형",
        subEn: "Restores clarity through physical motion and stepping outside the noise.",
        subKo: "바깥 공기와 가벼운 움직임이 복잡한 머리를 가장 빠르게 정돈해 줍니다.",
        condEn: [
          "Short physical transitions between demanding blocks",
          "Unstructured outdoor or movement breaks over passive scrolling"
        ],
        condKo: [
          "소모가 큰 일정 사이에 넣는 짧은 야외·움직임 전환",
          "가만히 버티기보다 몸의 시야를 먼저 바꾸는 짧은 휴식"
        ]
      },
      sensory_anchor: {
        id: "sensory_anchor",
        titleEn: "The Sensory Anchor",
        titleKo: "감각의 안정으로 균형을 되찾는 유형",
        subEn: "Resets best through warmth, calm rituals, and unhurried sensory cues.",
        subKo: "따뜻한 온기와 작은 감각적 의식이 긴장을 가장 자연스럽게 풀어줍니다.",
        condEn: [
          "Predictable wind-down cues after dense days",
          "Small, intentional pauses rather than pushing straight through"
        ],
        condKo: [
          "밀도 높은 하루 끝에 긴장을 낮춰주는 나만의 저녁 리추얼",
          "억지로 속도를 유지하기보다 감각을 환기하는 짧은 멈춤"
        ]
      },
      relational_catalyst: {
        id: "relational_catalyst",
        titleEn: "The Relational Catalyst",
        titleKo: "연결과 대화 속에서 선명해지는 유형",
        subEn: "Unwinds mental weight through honest conversation and genuine connection.",
        subKo: "혼자 생각을 굴리기보다 신뢰하는 사람과의 짧은 연결에서 힘이 살아납니다.",
        condEn: [
          "Low-friction conversations with people who feel energizing",
          "Protecting space after tense or draining interactions"
        ],
        condKo: [
          "부담 없는 대화와 마음 편한 사람과의 짧은 연결",
          "갈등이나 소모적인 미팅 직후 의식적으로 두는 회복 여백"
        ]
      },
      momentum_builder: {
        id: "momentum_builder",
        titleEn: "The Momentum Builder",
        titleKo: "작은 완결로 흐름을 되살리는 유형",
        subEn: "Regains energy fastest by clearing one concrete win and resetting scope.",
        subKo: "거창한 휴식보다 작게 끝낸 일 하나가 자신감과 에너지를 가장 빠르게 깨웁니다.",
        condEn: [
          "Breaking heavy days into one small, finishable milestone",
          "Trimming scope early before cognitive overload compounds"
        ],
        condKo: [
          "무거운 날일수록 작게 끝낼 수 있는 일 1개로 흐름 되찾기",
          "업무 과부하가 쌓이기 전에 우선순위를 가볍게 덜어내기"
        ]
      },
      quiet_calibrator: {
        id: "quiet_calibrator",
        titleEn: "The Quiet Calibrator",
        titleKo: "리듬의 균형을 섬세하게 조율하는 유형",
        subEn: "Maintains steadiness by balancing different resets to fit each day's context.",
        subKo: "하나의 고정된 방법보다 그날의 맥락에 맞춰 유연하게 페이스를 조율합니다.",
        condEn: [
          "Matching the type of rest to the type of drain that day",
          "Keeping consistent check-ins to catch small shifts early"
        ],
        condKo: [
          "그날의 소모 성격에 맞춰 회복 방식을 유연하게 고르는 흐름",
          "작은 컨디션 변화를 일찍 알아차리고 페이스를 조절하는 습관"
        ]
      }
    };

    let pickedKey = "quiet_calibrator";
    if (topRecTag && topRecTag.tag === "Small win" && topRecTag.count >= 2 && topRecTag.lift >= 0.4) {
      pickedKey = "momentum_builder";
    } else if (topRecBucket === "movement_space") {
      pickedKey = "open_space_rebuilder";
    } else if (topRecBucket === "sensory_rest") {
      pickedKey = "sensory_anchor";
    } else if (topRecBucket === "connection_momentum") {
      pickedKey = "relational_catalyst";
    }

    const p = profiles[pickedKey];
    const drainText = topDrainBucket ? bucketLabel(topDrainBucket, lang) : (ko ? "복합 요인" : "Mixed demands");
    const recText = topRecBucket ? bucketLabel(topRecBucket, lang) : (ko ? "유연한 회복" : "Flexible resets");

    const summary = ko
      ? `${p.subKo} 기록에서는 '${drainText}'에서 에너지가 가장 쓰였고, '${recText}' 계열과 '${resilienceKo}' 흐름이 특징적으로 관찰됐어요.`
      : `${p.subEn} Across your logs, ${drainText.toLowerCase()} tended to weigh most, balanced by ${recText.toLowerCase()} and a ${resilienceEn.toLowerCase()}.`;

    return {
      id: p.id,
      isEmerging: false,
      title: ko ? p.titleKo : p.titleEn,
      subtitle: ko ? p.subKo : p.subEn,
      summary,
      bestConditions: ko ? p.condKo : p.condEn,
      axes: {
        drainAxis: drainText,
        recoveryAxis: recText,
        resilience: ko ? resilienceKo : resilienceEn
      },
      honestNote: ko
        ? "고정된 성격 진단이 아닌, 최근 기록에서 관찰된 현재의 개인적 특성입니다."
        : "Observed from your recent check-ins — a living snapshot, not a fixed personality label."
    };
  }

  function buildYouDecodedReport({
    entries,
    analysis,
    selfBelief = null,
    ahaHistory = [],
    closedLoopLogs = [],
    confirmedPatterns = [],
    rejectedPatterns = [],
    lang = "en",
    tagLabelFn = (t) => t,
    tagHintFn = (t) => t
  }) {
    const ko = lang === "ko";
    const cal = computeDiscoveryCalendar(entries, new Date());
    const readiness = (analysis && analysis.readiness) || computeReadinessTier(cal.dedupEntries, confirmedPatterns.length, new Date());
    const prog = buildProgressiveDiscovery({
      entries: cal.dedupEntries,
      analysis,
      selfBelief,
      ahaHistory,
      closedLoopLogs,
      lang,
      tagLabelFn
    });
    const stats = prog.stats;

    // Section 1: Your Type
    const typeSection = classifyObservedType(stats, readiness, lang);

    // Section 2: Your Three Key Discoveries (Full re-analysis, honest sparse slots)
    const discoveries = [];
    const seenIds = new Set();
    (prog.allCandidates || []).forEach((c) => {
      if (discoveries.length < 3 && !seenIds.has(c.id)) {
        discoveries.push({
          id: c.id,
          status: c.sampleCount >= 4 ? "observed" : "early",
          headline: c.headline,
          summary: c.summary,
          comparison: c.comparison,
          evidenceNote: c.evidenceNote,
          sampleCount: c.sampleCount
        });
        seenIds.add(c.id);
      }
    });

    // If still < 3 and we have a clear top booster or drain not covered, add honest evidence-backed finding
    const topBooster = analysis && analysis.boosters && analysis.boosters[0];
    if (discoveries.length < 3 && topBooster && topBooster.count >= 2 && topBooster.lift >= 0.35 && !discoveries.some((d) => d.headline.includes(tagLabelFn(topBooster.tag)))) {
      discoveries.push({
        id: `decoded_booster_${topBooster.tag}`,
        status: topBooster.count >= 4 ? "observed" : "early",
        headline: ko
          ? `'${tagLabelFn(topBooster.tag)}'은(는) 가장 일관된 회복 신호였어요.`
          : `${tagLabelFn(topBooster.tag)} was your steadiest energy lift.`,
        summary: ko
          ? `${topBooster.count}일 동안 평균 ${topBooster.avg.toFixed(1)}/5로 전체 평균(${stats.overallAvg.toFixed(1)})보다 +${topBooster.lift.toFixed(1)}점 높았습니다.`
          : `Across ${topBooster.count} days, it averaged ${topBooster.avg.toFixed(1)}/5 (+${topBooster.lift.toFixed(1)} above your ${stats.overallAvg.toFixed(1)} baseline).`,
        comparison: null,
        evidenceNote: buildEvidenceCaption(topBooster.count, lang),
        sampleCount: topBooster.count
      });
    }

    const topDrain = stats.drainList[0] || null;
    if (discoveries.length < 3 && topDrain && topDrain.count >= 2 && topDrain.lift <= -0.35 && !discoveries.some((d) => d.headline.includes(tagLabelFn(topDrain.tag)))) {
      discoveries.push({
        id: `decoded_drain_${topDrain.tag}`,
        status: topDrain.count >= 4 ? "observed" : "early",
        headline: ko
          ? `'${tagLabelFn(topDrain.tag)}'은(는) 가장 반복적인 에너지 소모 지점이었어요.`
          : `${tagLabelFn(topDrain.tag)} was your most consistent energy drain.`,
        summary: ko
          ? `${topDrain.count}일 동안 평균 ${topDrain.avg.toFixed(1)}/5로 평소보다 ${topDrain.lift.toFixed(1)}점 낮게 기록됐어요.`
          : `Across ${topDrain.count} days, energy averaged ${topDrain.avg.toFixed(1)}/5 (${topDrain.lift.toFixed(1)} vs. baseline).`,
        comparison: null,
        evidenceNote: buildEvidenceCaption(topDrain.count, lang),
        sampleCount: topDrain.count
      });
    }

    while (discoveries.length < 3) {
      discoveries.push({
        id: `decoded_sparse_${discoveries.length + 1}`,
        status: "insufficient",
        headline: ko ? "추가 관찰이 필요한 영역" : "Open for further discovery",
        summary: ko
          ? "충분한 근거가 쌓이기 전에는 패턴을 억지로 만들지 않았어요. 다음 기록이 쌓이면 Vol. 02에서 채워집니다."
          : "Not enough recurring evidence yet to lock in a third pattern. Additional check-ins will sharpen this slot in Vol. 02.",
        comparison: null,
        evidenceNote: ko ? "근거 축적 중" : "Needs more data",
        sampleCount: 0
      });
    }

    // Section 3: Your Formula (Situation -> Action + Steady Anchor + Watch-out + Mood Distribution)
    const bestPair = stats.pairList[0] || null;
    const bestRec = topBooster || (stats.recList[0] ? { tag: stats.recList[0].tag, avg: stats.recList[0].avg, lift: stats.recList[0].lift, count: stats.recList[0].count } : null);
    const toughestWd = stats.weekdayList[0] || null;

    const whenDrained = bestPair
      ? {
          label: ko ? `'${tagLabelFn(bestPair.drain)}'이(가) 겹칠 때` : `Around ${tagLabelFn(bestPair.drain)}`,
          action: `${tagLabelFn(bestPair.recovery)} — ${tagHintFn(bestPair.recovery)}`,
          stat: bestPair.nextDelta !== null
            ? (ko ? `${bestPair.count}회 관찰 · 다음 날 ${formatSignedDelta(bestPair.nextDelta)}` : `${bestPair.count}d observed · ${formatSignedDelta(bestPair.nextDelta)} next day`)
            : (ko ? `${bestPair.count}회 함께 기록` : `Logged together ${bestPair.count}x`)
        }
      : topDrain
        ? {
            label: ko ? `'${tagLabelFn(topDrain.tag)}'이(가) 예상될 때` : `Around ${tagLabelFn(topDrain.tag)}`,
            action: tagHintFn(topDrain.tag),
            stat: ko ? `${topDrain.count}일 평균 ${topDrain.avg.toFixed(1)}/5` : `${topDrain.count}d avg ${topDrain.avg.toFixed(1)}/5`
          }
        : {
            label: ko ? "에너지가 떨어질 때" : "On heavier days",
            action: ko ? "소모와 회복 태그를 함께 기록하면 나만의 대응 공식이 완성돼요." : "Log drains and resets together to build your personal response rule.",
            stat: ko ? "데이터 수집 중" : "Gathering data"
          };

    const toStaySteady = bestRec
      ? {
          label: ko ? "좋은 컨디션을 유지하는 조건" : "To protect your best rhythm",
          action: `${tagLabelFn(bestRec.tag)} — ${tagHintFn(bestRec.tag)}`,
          stat: ko ? `${bestRec.count}일 평균 ${bestRec.avg.toFixed(1)}/5 (+${Math.max(0, bestRec.lift).toFixed(1)})` : `${bestRec.count}d avg ${bestRec.avg.toFixed(1)}/5 (+${Math.max(0, bestRec.lift).toFixed(1)})`
        }
      : {
          label: ko ? "좋은 컨디션을 유지하는 조건" : "To protect your best rhythm",
          action: ko ? "회복 행동 기록이 조금 더 모이면 가장 안정적인 스위치를 정리해 드려요." : "A few more recovery logs will pinpoint your steadiest anchor.",
          stat: ko ? "데이터 수집 중" : "Gathering data"
        };

    const watchOut = topDrain
      ? {
          label: ko ? "미리 여백이 필요한 순간" : "Watch out for",
          action: toughestWd
            ? (ko
                ? `'${tagLabelFn(topDrain.tag)}'과(와) 가장 무거웠던 ${toughestWd.ko} (평균 ${toughestWd.avg.toFixed(1)}/5)`
                : `${tagLabelFn(topDrain.tag)} — especially around ${toughestWd.en} (avg ${toughestWd.avg.toFixed(1)}/5)`)
            : (ko
                ? `'${tagLabelFn(topDrain.tag)}'이(가) 연속되는 날 (평균 ${topDrain.avg.toFixed(1)}/5)`
                : `Back-to-back ${tagLabelFn(topDrain.tag)} days (avg ${topDrain.avg.toFixed(1)}/5)`),
          stat: ko ? `${topDrain.count}회 관찰` : `Observed ${topDrain.count}x`
        }
      : {
          label: ko ? "미리 여백이 필요한 순간" : "Watch out for",
          action: ko ? "아직 반복적인 소모 패턴이 뚜렷하지 않아요." : "No single recurring drainer stands out yet.",
          stat: ko ? "추가 관찰 필요" : "Needs more data"
        };

    const goodDays = stats.valid.filter((e) => e.emotionScale >= 4).length;
    const steadyDays = stats.valid.filter((e) => e.emotionScale === 3).length;
    const lowDays = stats.valid.filter((e) => e.emotionScale <= 2).length;
    const goodPct = stats.n ? Math.round((goodDays / stats.n) * 100) : 0;
    const steadyPct = stats.n ? Math.round((steadyDays / stats.n) * 100) : 0;
    const lowPct = stats.n ? Math.max(0, 100 - goodPct - steadyPct) : 0;

    // Section 4: Your Growth (Strength to expand, Edge to protect, Next to explore)
    const leanInto = bestRec
      ? (ko
          ? `'${tagLabelFn(bestRec.tag)}'을(를) 피곤한 뒤의 응급처치가 아니라, 중요한 일정 앞의 기본 리듬으로 먼저 배치해 보세요.`
          : `Move ${tagLabelFn(bestRec.tag)} from an afterthought to a deliberate anchor before high-demand days.`)
      : (ko
          ? "컨디션이 4~5점이었던 날의 작은 공통점을 계속 기록하며 나만의 강점 조건을 선명하게 만들어 보세요."
          : "Keep capturing what is already present on your 4–5/5 days to anchor what makes you thrive.");

    const protectEdge = topDrain
      ? (ko
          ? `'${tagLabelFn(topDrain.tag)}'을(를) 완전히 없애기보다, 그 직후 5~10분의 전환 여백을 먼저 확보하는 편이 현실적입니다.`
          : `Rather than eliminating ${tagLabelFn(topDrain.tag)}, design a small 5–10 min transition boundary right after it.`)
      : (ko
          ? "에너지가 떨어지는 날에도 '없었음'을 솔직히 남기면 회복 한계선이 더 또렷해집니다."
          : "Logging 'None today' honestly on heavy days sharpens where your real boundaries sit.");

    const exploreNext = selfBelief && selfBelief.expectedRecovery && bestRec && selfBelief.expectedRecovery !== bestRec.tag
      ? (ko
          ? `Vol. 02 탐색 주제: '${tagLabelFn(selfBelief.expectedRecovery)}'이(가) 특정 상황에서는 다르게 작동하는지 계속 비교해 볼게요.`
          : `For Vol. 02: Keep comparing whether ${tagLabelFn(selfBelief.expectedRecovery)} works differently in calmer vs. heavier weeks.`)
      : (ko
          ? "Vol. 02 탐색 주제: 캘린더·요일별 리듬과 아직 시도하지 않은 회복 행동이 다음 날 컨디션을 어떻게 바꾸는지 살펴보세요."
          : "For Vol. 02: Watch how weekly rhythm and one untried reset affect your next-day carryover.");

    return {
      title: "You, Decoded.",
      subtitle: ko ? "더 나은 하루를 위한 나만의 사용설명서" : "Your personal blueprint for living better.",
      version: ko ? "Vol. 01 · 15-Day Discovery" : "Vol. 01 · 15-Day Discovery",
      isUnlocked: stats.n >= 15,
      uniqueDays: stats.n,
      calendarDay: cal.calendarDay,
      missingDays: cal.missingDays,
      biorhythmWeight: 0,
      typeSection,
      discoveries,
      formula: {
        whenDrained,
        toStaySteady,
        watchOut,
        moodDistribution: {
          avg: stats.n ? round2(stats.overallAvg) : 0,
          total: stats.n,
          missingDays: cal.missingDays,
          goodDays,
          steadyDays,
          lowDays,
          goodPct,
          steadyPct,
          lowPct
        }
      },
      growth: {
        leanInto,
        protectEdge,
        exploreNext
      }
    };
  }

  return {
    MODEL_VERSION,
    DRAIN_BUCKETS,
    RECOVERY_BUCKETS,
    ExperimentalRhythmLayer,
    deduplicateByDate,
    diffCalendarDays,
    computeDiscoveryCalendar,
    computeReadinessTier,
    buildCausalPreCheckinModels,
    selectDailyObservation,
    buildPersonalEnergyHeadline,
    buildProgressiveDiscovery,
    buildYouDecodedReport,
    evaluateShadowLogs
  };
});
