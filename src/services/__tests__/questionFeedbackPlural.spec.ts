import { describe, expect, it } from "vitest";
import i18n from "../i18n";

describe("question_feedback.open_down", () => {
    const t = i18n.global.t;

    it("en: số ít và số nhiều", () => {
        i18n.global.locale.value = "en";
        expect(t("question_feedback.open_down", { count: 1 }, 1)).toBe(
            "1 person thinks it needs fixing",
        );
        expect(t("question_feedback.open_down", { count: 3 }, 3)).toBe(
            "3 people think it needs fixing",
        );
    });

    it("vn: một dạng cho mọi số lượng", () => {
        i18n.global.locale.value = "vn";
        expect(t("question_feedback.open_down", { count: 1 }, 1)).toBe("1 người thấy cần sửa");
        expect(t("question_feedback.open_down", { count: 3 }, 3)).toBe("3 người thấy cần sửa");
        i18n.global.locale.value = "en";
    });
});
