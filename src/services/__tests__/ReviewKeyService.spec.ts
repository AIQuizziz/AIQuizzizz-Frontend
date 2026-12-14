import { afterEach, describe, expect, it } from "vitest";
import { shouldIgnoreReviewKey } from "../ReviewKeyService";

const keydown = (target: Element, key: string, code = key) => {
    const event = new KeyboardEvent("keydown", { key, code, bubbles: true });
    Object.defineProperty(event, "target", { value: target });
    return event;
};

const mountDom = () => {
    document.body.innerHTML = `
        <div class="question-feedback"><button class="up"></button></div>
        <div class="question-feedback-popover"><textarea class="note"></textarea><button class="save"></button></div>
        <button class="grade"></button>`;
    const q = (selector: string) => document.querySelector(selector)!;
    return {
        up: q(".up"),
        note: q(".note"),
        save: q(".save"),
        body: document.body,
        grade: q(".grade"),
    };
};

describe("shouldIgnoreReviewKey", () => {
    afterEach(() => {
        document.body.innerHTML = "";
    });

    it("Enter trên nút 👍/👎: bỏ qua để nút tự kích hoạt", () => {
        const { up } = mountDom();
        expect(shouldIgnoreReviewKey(keydown(up, "Enter"))).toBe(true);
    });

    it("Space trên nút 👍/👎: bỏ qua", () => {
        const { up } = mountDom();
        expect(shouldIgnoreReviewKey(keydown(up, " ", "Space"))).toBe(true);
    });

    it("số 1–4 trên nút 👍/👎: không bỏ qua, vẫn chấm thẻ", () => {
        const { up } = mountDom();
        for (const key of ["1", "2", "3", "4"]) {
            expect(shouldIgnoreReviewKey(keydown(up, key))).toBe(false);
        }
    });

    it("mọi phím trong popover (ô ghi chú, nút Lưu): bỏ qua", () => {
        const { note, save } = mountDom();
        for (const key of ["a", "3", "Enter", " "]) {
            expect(shouldIgnoreReviewKey(keydown(note, key))).toBe(true);
        }
        expect(shouldIgnoreReviewKey(keydown(save, "Enter"))).toBe(true);
    });

    it("Enter ở body hoặc nút khác: không bỏ qua", () => {
        const { body, grade } = mountDom();
        expect(shouldIgnoreReviewKey(keydown(body, "Enter"))).toBe(false);
        expect(shouldIgnoreReviewKey(keydown(grade, " ", "Space"))).toBe(false);
    });
});
