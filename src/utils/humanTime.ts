import type { RecurrenceRule } from "../types";

export interface HumanTimePreset {
  id: string;
  label: string;
  subLabel: string;
  timestamp: number;
  group: "relative" | "today" | "tomorrow";
}

export interface ParsedHumanTime {
  remindAt: number;
  matchedText: string;
  cleanedTitle: string;
  humanLabel: string;
}

export interface FormattedRemindLabel {
  text: string;
  status: "overdue" | "soon" | "upcoming";
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatClockHHMM(ts: number): string {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function startOfDayTs(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function makeDayTime(baseNow: number, dayOffset: number, hour: number, minute: number): number {
  const d = new Date(baseNow);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

export function getHumanPeriodGreeting(nowTs = Date.now()): {
  period: string;
  motto: string;
  clock: string;
} {
  const d = new Date(nowTs);
  const h = d.getHours();
  const m = d.getMinutes();
  const clock = `${pad2(h)}:${pad2(m)}`;

  if (h >= 5 && h < 9) return { period: "清晨", motto: "晨光初起 · 从容开篇", clock };
  if (h >= 9 && h < 12) return { period: "上午", motto: "心神清明 · 专注攻坚", clock };
  if (h >= 12 && h < 14) return { period: "午间", motto: "小憩片刻 · 缓步蓄力", clock };
  if (h >= 14 && (h < 17 || (h === 17 && m < 30))) {
    return { period: "午后", motto: "事缓则圆 · 稳步推进", clock };
  }
  if ((h === 17 && m >= 30) || (h >= 18 && h < 20)) {
    return { period: "傍晚", motto: "日落收尾 · 一事一落定", clock };
  }
  if (h >= 20 && h < 23) return { period: "夜晚", motto: "灯火可亲 · 轻装归安", clock };
  return { period: "深夜", motto: "万籁俱寂 · 早歇养神", clock };
}

export function getHumanTimePresets(nowTs = Date.now()): HumanTimePreset[] {
  const presets: HumanTimePreset[] = [
    {
      id: "rel-15m",
      label: "15分钟后",
      subLabel: formatClockHHMM(nowTs + 15 * 60_000),
      timestamp: nowTs + 15 * 60_000,
      group: "relative",
    },
    {
      id: "rel-30m",
      label: "半小时后",
      subLabel: formatClockHHMM(nowTs + 30 * 60_000),
      timestamp: nowTs + 30 * 60_000,
      group: "relative",
    },
    {
      id: "rel-1h",
      label: "1小时后",
      subLabel: formatClockHHMM(nowTs + 60 * 60_000),
      timestamp: nowTs + 60 * 60_000,
      group: "relative",
    },
    {
      id: "rel-2h",
      label: "2小时后",
      subLabel: formatClockHHMM(nowTs + 120 * 60_000),
      timestamp: nowTs + 120 * 60_000,
      group: "relative",
    },
  ];

  const todaySlots = [
    { id: "t-1000", label: "上午", hour: 10, min: 0 },
    { id: "t-1200", label: "中午", hour: 12, min: 0 },
    { id: "t-1500", label: "下午", hour: 15, min: 0 },
    { id: "t-1730", label: "下班前", hour: 17, min: 30 },
    { id: "t-2000", label: "今晚", hour: 20, min: 0 },
    { id: "t-2200", label: "睡前", hour: 22, min: 0 },
  ];

  for (const slot of todaySlots) {
    const ts = makeDayTime(nowTs, 0, slot.hour, slot.min);
    if (ts > nowTs + 10 * 60_000) {
      presets.push({
        id: slot.id,
        label: slot.label,
        subLabel: `${pad2(slot.hour)}:${pad2(slot.min)}`,
        timestamp: ts,
        group: "today",
      });
    }
  }

  presets.push(
    {
      id: "tmr-0900",
      label: "明早",
      subLabel: "09:00",
      timestamp: makeDayTime(nowTs, 1, 9, 0),
      group: "tomorrow",
    },
    {
      id: "tmr-1400",
      label: "明天下午",
      subLabel: "14:00",
      timestamp: makeDayTime(nowTs, 1, 14, 0),
      group: "tomorrow",
    }
  );

  return presets;
}

export function formatHumanRemindTime(
  remindAt: number,
  nowTs = Date.now()
): FormattedRemindLabel {
  const diffMs = remindAt - nowTs;
  const absMins = Math.round(Math.abs(diffMs) / 60_000);

  if (diffMs < -45_000) {
    if (absMins < 60) {
      return { text: `已过 ${Math.max(1, absMins)} 分钟`, status: "overdue" };
    }
    const hrs = Math.round(absMins / 60);
    if (hrs < 24) {
      return { text: `已过 ${hrs} 小时`, status: "overdue" };
    }
    const d = new Date(remindAt);
    return {
      text: `${d.getMonth() + 1}/${d.getDate()} ${formatClockHHMM(remindAt)}`,
      status: "overdue",
    };
  }

  if (diffMs <= 15 * 60_000) {
    const mins = Math.max(1, Math.ceil(diffMs / 60_000));
    return { text: `${mins}分钟后`, status: "soon" };
  }

  if (diffMs < 60 * 60_000) {
    const mins = Math.round(diffMs / 60_000);
    return { text: `${mins}分钟后 (${formatClockHHMM(remindAt)})`, status: "upcoming" };
  }

  const dayDiff = Math.round(
    (startOfDayTs(remindAt) - startOfDayTs(nowTs)) / 86_400_000
  );
  const d = new Date(remindAt);
  const hhmm = formatClockHHMM(remindAt);

  if (dayDiff === 0) {
    if (d.getHours() >= 19) return { text: `今晚 ${hhmm}`, status: "upcoming" };
    if (d.getHours() < 12) return { text: `今天上午 ${hhmm}`, status: "upcoming" };
    return { text: `今天 ${hhmm}`, status: "upcoming" };
  }
  if (dayDiff === 1) {
    return { text: `明天 ${hhmm}`, status: "upcoming" };
  }
  if (dayDiff === 2) {
    return { text: `后天 ${hhmm}`, status: "upcoming" };
  }
  return {
    text: `${d.getMonth() + 1}月${d.getDate()}日 ${hhmm}`,
    status: "upcoming",
  };
}

export function formatHumanSettledTime(
  settledAt: number | null,
  nowTs = Date.now()
): string {
  if (!settledAt) return "";
  const diffMs = nowTs - settledAt;
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 2) return "刚刚落定";
  if (mins < 60) return `${mins}分钟前落定`;

  const dayDiff = Math.round(
    (startOfDayTs(nowTs) - startOfDayTs(settledAt)) / 86_400_000
  );
  if (dayDiff === 0) return `${formatClockHHMM(settledAt)} 落定`;
  if (dayDiff === 1) return `昨天 ${formatClockHHMM(settledAt)}`;
  const d = new Date(settledAt);
  return `${d.getMonth() + 1}/${d.getDate()} ${formatClockHHMM(settledAt)}`;
}

const CN_NUM_MAP: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
  十一: 11,
  十二: 12,
};

function parseHourToken(token: string): number | null {
  if (/^\d+$/.test(token)) {
    const n = parseInt(token, 10);
    return n >= 0 && n <= 23 ? n : null;
  }
  return CN_NUM_MAP[token] ?? null;
}

/**
 * Parses natural Chinese human time expressions inside a quick-add task title,
 * e.g. "15:30 开会", "下午3点半 交周报", "半小时后 喝水", "今晚8点 健身", "明天上午9点 复盘", "下班前 发邮件".
 */
export function parseHumanTimeFromText(
  rawText: string,
  nowTs = Date.now()
): ParsedHumanTime | null {
  const text = rawText.trim();
  if (!text) return null;

  // 1. Relative durations: "半小时后", "20分钟后", "2小时后"
  const relHalfHour = text.match(/半(?:个)?小时后/);
  if (relHalfHour) {
    const ts = nowTs + 30 * 60_000;
    const cleaned = text.replace(relHalfHour[0], "").trim();
    return {
      remindAt: ts,
      matchedText: relHalfHour[0],
      cleanedTitle: cleaned || text,
      humanLabel: formatHumanRemindTime(ts, nowTs).text,
    };
  }

  const relMin = text.match(/(\d{1,3})\s*(?:分钟|分)后/);
  if (relMin) {
    const mins = Math.min(720, Math.max(1, parseInt(relMin[1], 10)));
    const ts = nowTs + mins * 60_000;
    const cleaned = text.replace(relMin[0], "").trim();
    return {
      remindAt: ts,
      matchedText: relMin[0],
      cleanedTitle: cleaned || text,
      humanLabel: formatHumanRemindTime(ts, nowTs).text,
    };
  }

  const relHr = text.match(/(\d{1,2}(?:\.\d)?|[一二两三四五六七八九十])\s*(?:个)?小时后/);
  if (relHr) {
    const numVal = CN_NUM_MAP[relHr[1]] ?? parseFloat(relHr[1]);
    if (!Number.isNaN(numVal) && numVal > 0 && numVal <= 48) {
      const ts = nowTs + Math.round(numVal * 60) * 60_000;
      const cleaned = text.replace(relHr[0], "").trim();
      return {
        remindAt: ts,
        matchedText: relHr[0],
        cleanedTitle: cleaned || text,
        humanLabel: formatHumanRemindTime(ts, nowTs).text,
      };
    }
  }

  // 2. Semantic anchors: "下班前", "睡前", "明早" (standalone)
  const semanticMatch = text.match(/(明天|明日|今天|今日)?(下班前|睡前)/);
  if (semanticMatch) {
    const isTomorrow = semanticMatch[1] === "明天" || semanticMatch[1] === "明日";
    const hour = semanticMatch[2] === "下班前" ? 17 : 22;
    const min = semanticMatch[2] === "下班前" ? 30 : 30;
    let ts = makeDayTime(nowTs, isTomorrow ? 1 : 0, hour, min);
    if (!isTomorrow && ts <= nowTs + 60_000) {
      ts = makeDayTime(nowTs, 1, hour, min);
    }
    const cleaned = text.replace(semanticMatch[0], "").trim();
    return {
      remindAt: ts,
      matchedText: semanticMatch[0],
      cleanedTitle: cleaned || text,
      humanLabel: formatHumanRemindTime(ts, nowTs).text,
    };
  }

  // 3. Explicit clock times: "[今天/明天/今晚/明早][上午/下午/晚上] (HH:MM | H点半 | H点MM分 | H点)"
  const clockRegex =
    /(今天|今日|今晚|明天|明日|明早|明晚|后天)?\s*(清晨|早上|上午|中午|下午|傍晚|晚上)?\s*(\d{1,2}|十一|十二|[一二两三四五六七八九十])(?:[:：](\d{2})|点(?:(半)|(\d{1,2})分?)?)/;

  const m = text.match(clockRegex);
  if (m) {
    const [fullMatch, dayToken, periodToken, hourStr, colonMin, halfToken, dotMin] = m;
    // Ignore bare digits that had neither ":" nor "点"
    const hasDelimiter = fullMatch.includes(":") || fullMatch.includes("：") || fullMatch.includes("点");
    if (!hasDelimiter) return null;

    let hour = parseHourToken(hourStr);
    if (hour === null) return null;

    let minute = 0;
    if (colonMin) minute = parseInt(colonMin, 10);
    else if (halfToken) minute = 30;
    else if (dotMin) minute = parseInt(dotMin, 10);
    if (minute < 0 || minute > 59) return null;

    let dayOffset = 0;
    if (dayToken === "明天" || dayToken === "明日" || dayToken === "明早" || dayToken === "明晚") {
      dayOffset = 1;
    } else if (dayToken === "后天") {
      dayOffset = 2;
    }

    const isPmExplicit =
      dayToken === "今晚" ||
      dayToken === "明晚" ||
      periodToken === "下午" ||
      periodToken === "傍晚" ||
      periodToken === "晚上";
    const isNoonExplicit = periodToken === "中午";
    const isAmExplicit =
      dayToken === "明早" || periodToken === "清晨" || periodToken === "早上" || periodToken === "上午";

    if (isPmExplicit && hour >= 1 && hour <= 11) {
      hour += 12;
    } else if (isNoonExplicit && hour >= 1 && hour <= 2) {
      hour += 12;
    } else if (!isAmExplicit && !isPmExplicit && !isNoonExplicit && hour >= 1 && hour <= 11 && dayOffset === 0) {
      // Human habit inference: if e.g. "3点半" at 14:00, infer 15:30 instead of 03:30 AM
      const amCandidate = makeDayTime(nowTs, 0, hour, minute);
      const pmCandidate = makeDayTime(nowTs, 0, hour + 12, minute);
      if (amCandidate <= nowTs && pmCandidate > nowTs) {
        hour += 12;
      }
    }

    let ts = makeDayTime(nowTs, dayOffset, hour, minute);
    // If today's time already passed and user didn't explicitly say "今天", roll gently to tomorrow
    if (dayOffset === 0 && !dayToken && ts <= nowTs + 30_000) {
      ts = makeDayTime(nowTs, 1, hour, minute);
    }

    const cleaned = text.replace(fullMatch, "").replace(/^[\s,，:：-]+|[\s,，:：-]+$/g, "").trim();
    return {
      remindAt: ts,
      matchedText: fullMatch.trim(),
      cleanedTitle: cleaned || text,
      humanLabel: formatHumanRemindTime(ts, nowTs).text,
    };
  }

  return null;
}

export function formatRecurrenceLabel(rule?: RecurrenceRule): string {
  if (rule === "daily") return "每日";
  if (rule === "weekdays") return "工作日";
  if (rule === "weekly") return "每周";
  return "";
}

export function parseRecurrenceFromText(rawText: string): {
  rule: RecurrenceRule;
  matchedText: string;
  cleanedTitle: string;
} | null {
  const text = rawText.trim();
  if (!text) return null;

  const patterns: Array<{ regex: RegExp; rule: RecurrenceRule }> = [
    { regex: /(?:每个?工作日|工作日)/, rule: "weekdays" },
    { regex: /(?:每天|每日)/, rule: "daily" },
    { regex: /(?:每周|每星期|每礼拜)/, rule: "weekly" },
  ];

  for (const { regex, rule } of patterns) {
    const m = text.match(regex);
    if (m) {
      const cleaned = text
        .replace(m[0], "")
        .replace(/^[\s,，:：-]+|[\s,，:：-]+$/g, "")
        .trim();
      return {
        rule,
        matchedText: m[0],
        cleanedTitle: cleaned || text,
      };
    }
  }
  return null;
}

export function computeNextRecurrenceRemindAt(
  rule: RecurrenceRule,
  prevRemindAt?: number | null,
  nowTs = Date.now()
): number | null {
  if (rule === "none" || !prevRemindAt) return null;

  const d = new Date(prevRemindAt);
  const advanceOnce = () => {
    if (rule === "daily") {
      d.setDate(d.getDate() + 1);
    } else if (rule === "weekly") {
      d.setDate(d.getDate() + 7);
    } else if (rule === "weekdays") {
      do {
        d.setDate(d.getDate() + 1);
      } while (d.getDay() === 0 || d.getDay() === 6);
    }
  };

  advanceOnce();
  // Ensure next reminder is always in the future even if the previous one was overdue
  let guard = 0;
  while (d.getTime() <= nowTs + 30_000 && guard < 400) {
    advanceOnce();
    guard++;
  }
  return d.getTime();
}
