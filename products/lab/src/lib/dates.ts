import type { Locale } from "./prefs";
import type { StudyMeta } from "./study";

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const STATUS_RANK: Readonly<Record<StudyMeta["status"], number>> = {
  active: 0,
  draft: 1,
  retired: 2,
};

/** 校验真实公历 YYYY-MM-DD 日期（含闰年与各月天数），非法日期返回 undefined。 */
export function parseDay(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const match = DAY.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  // Date.UTC 会将 0000-0099 年映射为 1900-1999，配合 setUTCFullYear 支持全部四位年份。
  const date = new Date(Date.UTC(2000, 0, 1));
  date.setUTCFullYear(year, month - 1, day);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return undefined;
  }
  return value;
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Missing days sort last. */
export function compareDayDesc(a?: string, b?: string): number {
  const left = parseDay(a);
  const right = parseDay(b);
  if (!left && !right) return 0;
  if (!left) return 1;
  if (!right) return -1;
  return compareText(right, left);
}

export function studyUpdated(meta: Pick<StudyMeta, "created" | "updated">): string | undefined {
  return parseDay(meta.updated) ?? parseDay(meta.created);
}

function statusRank(status: unknown): number {
  if (typeof status === "string" && Object.hasOwn(STATUS_RANK, status)) {
    return STATUS_RANK[status as StudyMeta["status"]];
  }
  return 9;
}

export function compareStudies(a: StudyMeta, b: StudyMeta): number {
  // 使用 Object.hasOwn 防止原型链属性（如 "toString" / "constructor"）令比较器返回 NaN。
  // 未知状态固定排在末尾（权重 9），与 scripts/sync-catalog.mjs 保持一致。
  const byStatus = statusRank(a.status) - statusRank(b.status);
  if (byStatus !== 0) return byStatus;
  const byUpdated = compareDayDesc(studyUpdated(a), studyUpdated(b));
  if (byUpdated !== 0) return byUpdated;
  const byCreated = compareDayDesc(a.created, b.created);
  if (byCreated !== 0) return byCreated;
  return compareText(a.slug, b.slug);
}

export function stampLabel(
  created: string | undefined,
  updated: string | undefined,
  locale: Locale,
): string | undefined {
  const born = parseDay(created);
  const touched = parseDay(updated) ?? born;
  if (!touched) return undefined;
  if (born && born !== touched) {
    return locale === "en" ? `${born} · updated ${touched}` : `${born} · 更新 ${touched}`;
  }
  return touched;
}
