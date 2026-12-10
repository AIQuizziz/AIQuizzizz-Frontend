type Translate = (key: string, params?: Record<string, unknown>) => string;

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86400;
const MONTH = 30 * DAY;
const YEAR = 365 * DAY;

const oneDecimal = (value: number, t: Translate): string => {
    const rounded = value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
    return `${rounded}`.replace(".", t("review.interval.decimal"));
};

/** Khoảng tới lần ôn sau, ghi trên nút chấm: "10 phút", "4 ngày", "1,5 tháng"... */
export const formatInterval = (seconds: number, t: Translate): string => {
    const s = Math.max(0, seconds);
    if (s < HOUR) return t("review.interval.minutes", { n: Math.max(1, Math.round(s / MINUTE)) });
    if (s < DAY) return t("review.interval.hours", { n: Math.round(s / HOUR) });
    if (s < MONTH) return t("review.interval.days", { n: Math.round(s / DAY) });
    if (s < YEAR) return t("review.interval.months", { n: oneDecimal(s / MONTH, t) });
    return t("review.interval.years", { n: oneDecimal(s / YEAR, t) });
};
