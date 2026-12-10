import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import ReviewCountBadge from "@/shared/components/Review/ReviewCountBadge.vue";
import i18n from "@/services/i18n";

const render = (counts: { new: number; due: number } | null) => {
    i18n.global.locale.value = "vn";
    return mount(ReviewCountBadge, { props: { counts }, global: { plugins: [i18n] } });
};

describe("ReviewCountBadge", () => {
    it("hiện số câu mới và đến hạn", () => {
        expect(render({ new: 5, due: 12 }).text()).toBe("Mới 5 · Đến hạn 12");
    });

    it("cả hai bằng 0: không có gì cần ôn", () => {
        expect(render({ new: 0, due: 0 }).text()).toBe("Không có gì cần ôn");
    });

    it("chưa có số đếm: không hiện", () => {
        expect(render(null).find(".review-count-badge").exists()).toBe(false);
    });
});
