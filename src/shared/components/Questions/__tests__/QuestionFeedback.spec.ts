import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import i18n from "@/services/i18n";
import QuestionFeedback from "../QuestionFeedback.vue";
import ApiQuestionFeedback from "@/api/ApiQuestionFeedback";
import type { QuestionFeedback as Feedback } from "@/models/questionFeedback";

vi.mock("@/api/ApiQuestionFeedback", () => ({
    default: { save: vi.fn(), remove: vi.fn() },
}));

const save = vi.mocked(ApiQuestionFeedback.save);
const remove = vi.mocked(ApiQuestionFeedback.remove);

const feedback = (patch: Partial<Feedback> = {}): Feedback => ({
    questionId: "q1",
    isPositive: true,
    reasons: [],
    note: null,
    questionVersion: 1,
    isOutdated: false,
    ...patch,
});

let wrapper: VueWrapper | null = null;

const render = (value: Feedback | null) => {
    wrapper = mount(QuestionFeedback, {
        props: { questionId: "q1", feedback: value },
        global: { plugins: [i18n] },
        attachTo: document.body,
    });
    return wrapper;
};

const up = () => wrapper!.find("button.question-feedback-up");
const down = () => wrapper!.find("button.question-feedback-down");

describe("QuestionFeedback", () => {
    beforeEach(() => {
        i18n.global.locale.value = "vn";
        save.mockReset();
        remove.mockReset();
    });

    afterEach(() => {
        wrapper?.unmount();
        wrapper = null;
        document.body.innerHTML = "";
    });

    it("bấm 👍 khi chưa chấm: lưu isPositive và phát change với dữ liệu trả về", async () => {
        const saved = feedback();
        save.mockResolvedValue({ data: { data: saved } } as never);
        render(null);
        await up().trigger("click");
        await flushPromises();
        expect(save).toHaveBeenCalledWith("q1", { isPositive: true, reasons: [], note: null });
        expect(wrapper!.emitted("change")![0]).toEqual([saved]);
    });

    it("sau khi lưu 👍 xong, nút không còn giữ focus (phím tắt của trang dùng lại được)", async () => {
        save.mockResolvedValue({ data: { data: feedback() } } as never);
        render(null);
        (up().element as HTMLButtonElement).focus();
        expect(document.activeElement).toBe(up().element);
        await up().trigger("click");
        await flushPromises();
        expect(document.activeElement).not.toBe(up().element);
    });

    it("sau khi gỡ 👍 xong, nút không còn giữ focus", async () => {
        remove.mockResolvedValue({ data: {} } as never);
        render(feedback());
        (up().element as HTMLButtonElement).focus();
        await up().trigger("click");
        await flushPromises();
        expect(document.activeElement).not.toBe(up().element);
    });

    it("mở rồi đóng popover 👎 mà không lưu: nút 👎 không còn giữ focus", async () => {
        render(null);
        (down().element as HTMLButtonElement).focus();
        await down().trigger("click");
        await vi.waitFor(() =>
            expect(document.body.querySelector(".question-feedback-save")).not.toBeNull(),
        );
        (down().element as HTMLButtonElement).focus();
        await down().trigger("click"); // bấm lại 👎 để đóng popover
        await vi.waitFor(() => expect(document.activeElement).not.toBe(down().element));
        expect(save).not.toHaveBeenCalled();
    });

    it("lỗi khi lưu: popover vẫn mở và không phát change", async () => {
        save.mockRejectedValue(new Error("400"));
        render(null);
        await down().trigger("click");
        await vi.waitFor(() =>
            expect(document.body.querySelector(".question-feedback-save")).not.toBeNull(),
        );
        (document.body.querySelector(".question-feedback-save") as HTMLElement).click();
        await flushPromises();
        expect(document.body.querySelector(".question-feedback-save")).not.toBeNull();
        expect(wrapper!.emitted("change")).toBeUndefined();
    });

    it("bấm 👍 khi đang 👍: gỡ đánh giá và phát change(null)", async () => {
        remove.mockResolvedValue({ data: {} } as never);
        render(feedback());
        expect(up().attributes("aria-pressed")).toBe("true");
        await up().trigger("click");
        await flushPromises();
        expect(remove).toHaveBeenCalledWith("q1");
        expect(wrapper!.emitted("change")![0]).toEqual([null]);
    });

    it("bấm 👎: hiện 5 lý do, chọn lý do + ghi chú rồi Lưu", async () => {
        const saved = feedback({ isPositive: false, reasons: ["wrong_answer"], note: "sai rồi" });
        save.mockResolvedValue({ data: { data: saved } } as never);
        render(null);
        await down().trigger("click");
        await flushPromises();
        await vi.waitFor(() =>
            expect(document.body.querySelectorAll(".question-feedback-reason")).toHaveLength(5),
        );
        const tags = document.body.querySelectorAll(".question-feedback-reason");
        (tags[0] as HTMLElement).click();
        const textarea = document.body.querySelector("textarea") as HTMLTextAreaElement;
        textarea.value = "sai rồi";
        textarea.dispatchEvent(new Event("input"));
        await flushPromises();
        (document.body.querySelector(".question-feedback-save") as HTMLElement).click();
        await flushPromises();
        expect(save).toHaveBeenCalledWith("q1", {
            isPositive: false,
            reasons: ["wrong_answer"],
            note: "sai rồi",
        });
        expect(wrapper!.emitted("change")![0]).toEqual([saved]);
    });

    it("chip lý do bật được bằng bàn phím (Space)", async () => {
        render(null);
        await down().trigger("click");
        await vi.waitFor(() =>
            expect(document.body.querySelectorAll(".question-feedback-reason")).toHaveLength(5),
        );
        const chip = document.body.querySelector(".question-feedback-reason") as HTMLElement;
        expect(chip.getAttribute("role")).toBe("checkbox");
        expect(chip.getAttribute("tabindex")).toBe("0");
        expect(chip.getAttribute("aria-checked")).toBe("false");
        chip.dispatchEvent(
            new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true }),
        );
        await flushPromises();
        expect(chip.getAttribute("aria-checked")).toBe("true");
        chip.dispatchEvent(
            new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true }),
        );
        await flushPromises();
        expect(chip.getAttribute("aria-checked")).toBe("false");
    });

    it("đang 👎: popover có nút Bỏ đánh giá", async () => {
        remove.mockResolvedValue({ data: {} } as never);
        render(feedback({ isPositive: false, reasons: ["typo"] }));
        expect(down().attributes("aria-pressed")).toBe("true");
        await down().trigger("click");
        await vi.waitFor(() =>
            expect(document.body.querySelector(".question-feedback-remove")).not.toBeNull(),
        );
        (document.body.querySelector(".question-feedback-remove") as HTMLElement).click();
        await flushPromises();
        expect(remove).toHaveBeenCalledWith("q1");
        expect(wrapper!.emitted("change")![0]).toEqual([null]);
    });

    it("isOutdated: cả hai nút không ở trạng thái đã chọn", () => {
        render(feedback({ isOutdated: true }));
        expect(up().attributes("aria-pressed")).toBe("false");
        expect(down().attributes("aria-pressed")).toBe("false");
        render(feedback({ isPositive: false, isOutdated: true }));
        expect(up().attributes("aria-pressed")).toBe("false");
        expect(down().attributes("aria-pressed")).toBe("false");
    });
});
