import { describe, it, expect, beforeAll } from "vitest";
import { mount } from "@vue/test-utils";
import i18n from "@/services/i18n";
import ReviewRatingBar from "../ReviewRatingBar.vue";
import type { ReviewPreview } from "@/models/response/review/review";

const preview: ReviewPreview = {
    againSeconds: 60,
    hardSeconds: 6 * 60,
    goodSeconds: 10 * 60,
    easySeconds: 4 * 86400,
};

const mountBar = (mode: "flashcard" | "correct" | "wrong") =>
    mount(ReviewRatingBar, {
        props: { preview, mode },
        global: { plugins: [i18n] },
    });

const buttons = (wrapper: ReturnType<typeof mountBar>) => wrapper.findAll("button.review-rate-btn");

describe("ReviewRatingBar", () => {
    beforeAll(() => {
        (i18n.global.locale as unknown as { value: string }).value = "vn";
    });

    it("flashcard: 4 nút Lại / Khó / Được / Dễ kèm khoảng ôn", () => {
        const wrapper = mountBar("flashcard");
        const list = buttons(wrapper);
        expect(list).toHaveLength(4);
        expect(list.map((b) => b.find(".review-rate-label").text())).toEqual([
            "Lại",
            "Khó",
            "Được",
            "Dễ",
        ]);
        expect(list.map((b) => b.find(".review-rate-interval").text())).toEqual([
            "1 phút",
            "6 phút",
            "10 phút",
            "4 ngày",
        ]);
    });

    it("flashcard: bấm từng nút emit đúng mức 1–4", async () => {
        const wrapper = mountBar("flashcard");
        for (const b of buttons(wrapper)) await b.trigger("click");
        expect(wrapper.emitted("rate")).toEqual([[1], [2], [3], [4]]);
    });

    it("correct: không có nút Lại, chỉ Khó / Được / Dễ", async () => {
        const wrapper = mountBar("correct");
        const list = buttons(wrapper);
        expect(list).toHaveLength(3);
        const labels = list.map((b) => b.find(".review-rate-label").text());
        expect(labels).toEqual(["Khó", "Được", "Dễ"]);
        expect(labels).not.toContain("Lại");
        await list[0].trigger("click");
        expect(wrapper.emitted("rate")).toEqual([[2]]);
    });

    it("wrong: chỉ một nút Tiếp, bấm emit 1", async () => {
        const wrapper = mountBar("wrong");
        const list = buttons(wrapper);
        expect(list).toHaveLength(1);
        expect(list[0].find(".review-rate-label").text()).toBe("Tiếp");
        expect(list[0].find(".review-rate-interval").text()).toBe("1 phút");
        await list[0].trigger("click");
        expect(wrapper.emitted("rate")).toEqual([[1]]);
    });

    it("disabled: không emit khi đang chờ phản hồi", async () => {
        const wrapper = mount(ReviewRatingBar, {
            props: { preview, mode: "flashcard", disabled: true },
            global: { plugins: [i18n] },
        });
        await buttons(wrapper)[2].trigger("click");
        expect(wrapper.emitted("rate")).toBeUndefined();
    });
});
