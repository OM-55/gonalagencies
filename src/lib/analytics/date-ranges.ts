import type {
  AnalyticsDatePreset,
  AnalyticsFilterState,
  AnalyticsGranularity,
} from "./types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Returns today's calendar date (`YYYY-MM-DD`) in IST (`Asia/Kolkata`).
 */
export function getTodayIST(): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(new Date());
}

function parseYMD(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatYMD(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysYMD(ymd: string, deltaDays: number): string {
  const d = parseYMD(ymd);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return formatYMD(d);
}

export function diffDaysInclusive(startYMD: string, endYMD: string): number {
  const s = parseYMD(startYMD).getTime();
  const e = parseYMD(endYMD).getTime();
  return Math.max(1, Math.round((e - s) / 86_400_000) + 1);
}

export function resolvePresetDates(
  preset: AnalyticsDatePreset,
  todayIST = getTodayIST()
): { startDate: string; endDate: string; defaultGranularity: AnalyticsGranularity } {
  const today = parseYMD(todayIST);
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();

  switch (preset) {
    case "today":
      return {
        startDate: todayIST,
        endDate: todayIST,
        defaultGranularity: "day",
      };
    case "yesterday": {
      const yest = addDaysYMD(todayIST, -1);
      return {
        startDate: yest,
        endDate: yest,
        defaultGranularity: "day",
      };
    }
    case "this_week": {
      // Monday-start week in IST
      const dow = today.getUTCDay(); // 0=Sun..6=Sat
      const daysSinceMonday = dow === 0 ? 6 : dow - 1;
      return {
        startDate: addDaysYMD(todayIST, -daysSinceMonday),
        endDate: todayIST,
        defaultGranularity: "day",
      };
    }
    case "last_7d":
      return {
        startDate: addDaysYMD(todayIST, -6),
        endDate: todayIST,
        defaultGranularity: "day",
      };
    case "this_month": {
      const firstOfMonth = formatYMD(new Date(Date.UTC(year, month, 1)));
      return {
        startDate: firstOfMonth,
        endDate: todayIST,
        defaultGranularity: "day",
      };
    }
    case "last_30d":
      return {
        startDate: addDaysYMD(todayIST, -29),
        endDate: todayIST,
        defaultGranularity: "day",
      };
    case "this_year": {
      const jan1 = `${year}-01-01`;
      return {
        startDate: jan1,
        endDate: todayIST,
        defaultGranularity: "month",
      };
    }
    case "custom":
    default:
      return {
        startDate: addDaysYMD(todayIST, -29),
        endDate: todayIST,
        defaultGranularity: "day",
      };
  }
}

export function parseAnalyticsFilters(raw: {
  preset?: string | null;
  start?: string | null;
  end?: string | null;
  granularity?: string | null;
  status?: string | null;
  fulfillment?: string | null;
  categoryId?: string | null;
  brandId?: string | null;
  productId?: string | null;
}): AnalyticsFilterState {
  const validPresets: AnalyticsDatePreset[] = [
    "today",
    "yesterday",
    "this_week",
    "last_7d",
    "this_month",
    "last_30d",
    "this_year",
    "custom",
  ];
  const preset: AnalyticsDatePreset = validPresets.includes(
    raw.preset as AnalyticsDatePreset
  )
    ? (raw.preset as AnalyticsDatePreset)
    : "this_month";

  const presetResolved = resolvePresetDates(preset);
  let startDate = presetResolved.startDate;
  let endDate = presetResolved.endDate;

  if (
    preset === "custom" &&
    raw.start &&
    raw.end &&
    DATE_RE.test(raw.start) &&
    DATE_RE.test(raw.end)
  ) {
    startDate = raw.start;
    endDate = raw.end;
    if (startDate > endDate) {
      const tmp = startDate;
      startDate = endDate;
      endDate = tmp;
    }
    // Clamp custom range to max 730 days to keep DB scans fast
    if (diffDaysInclusive(startDate, endDate) > 730) {
      startDate = addDaysYMD(endDate, -729);
    }
  }

  const spanDays = diffDaysInclusive(startDate, endDate);
  let granularity: AnalyticsGranularity =
    raw.granularity === "day" ||
    raw.granularity === "week" ||
    raw.granularity === "month"
      ? raw.granularity
      : spanDays > 120
        ? "month"
        : spanDays > 45
          ? "week"
          : presetResolved.defaultGranularity;

  // Prevent 700 daily bars if user chooses huge custom range with daily
  if (granularity === "day" && spanDays > 95) {
    granularity = "week";
  }

  const fulfillment =
    raw.fulfillment === "delivery" || raw.fulfillment === "store_pickup"
      ? raw.fulfillment
      : "";

  const categoryId =
    raw.categoryId && UUID_RE.test(raw.categoryId) ? raw.categoryId : "";
  const brandId = raw.brandId && UUID_RE.test(raw.brandId) ? raw.brandId : "";
  const productId =
    raw.productId && UUID_RE.test(raw.productId) ? raw.productId : "";

  const status = (raw.status ?? "").trim();

  return {
    preset,
    startDate,
    endDate,
    granularity,
    status,
    fulfillment,
    categoryId,
    brandId,
    productId,
  };
}

export function computePeriodDelta(
  current: number,
  previous: number
): { pct: number | null; direction: "up" | "down" | "flat"; label: string } {
  if (previous <= 0) {
    if (current > 0) {
      return { pct: null, direction: "up", label: "New vs prev" };
    }
    return { pct: 0, direction: "flat", label: "0% vs prev" };
  }
  const pct = Number((((current - previous) / previous) * 100).toFixed(1));
  if (pct > 0) {
    return { pct, direction: "up", label: `+${pct}% vs prev` };
  }
  if (pct < 0) {
    return { pct, direction: "down", label: `${pct}% vs prev` };
  }
  return { pct: 0, direction: "flat", label: "0% vs prev" };
}

export function formatShortDateIST(ymd: string): string {
  if (!DATE_RE.test(ymd)) return ymd;
  const d = parseYMD(ymd);
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}
