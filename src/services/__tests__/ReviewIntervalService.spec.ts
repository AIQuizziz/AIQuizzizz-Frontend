import { describe, expect, it } from "vitest";
import { formatInterval } from "@/services/ReviewIntervalService";
import i18n from "@/services/i18n";

const t = (key: string, params?: Record<string, unknown>) => i18n.global.t(key, params ?? {});

describe("formatInterval", () => {
    it("tiếng Việt", () => {
        i18n.global.locale.value = "vn";
        expect(formatInterval(60, t)).toBe("1 phút");
        expect(formatInterval(330, t)).toBe("6 phút");
        expect(formatInterval(600, t)).toBe("10 phút");
        expect(formatInterval(5 * 3600, t)).toBe("5 giờ");
        expect(formatInterval(86400 * 4, t)).toBe("4 ngày");
        expect(formatInterval(86400 * 45, t)).toBe("1,5 tháng");
        expect(formatInterval(86400 * 800, t)).toBe("2,2 năm");
    });

    it("tiếng Anh", () => {
        i18n.global.locale.value = "en";
        expect(formatInterval(10, t)).toBe("1 min");
        expect(formatInterval(86400 * 45, t)).toBe("1.5 mo");
        expect(formatInterval(86400 * 60, t)).toBe("2 mo");
        expect(formatInterval(86400 * 365 * 12, t)).toBe("12 y");
    });
});
