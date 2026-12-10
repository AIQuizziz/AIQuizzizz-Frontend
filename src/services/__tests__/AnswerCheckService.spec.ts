import { describe, expect, it } from "vitest";
import {
    checkMatching,
    checkMultipleChoice,
    checkOrdering,
    checkShortText,
} from "@/services/AnswerCheckService";
import type { ResponseQuestion } from "@/models/response/question";

const question = (data: Partial<ResponseQuestion["questionData"]>): ResponseQuestion =>
    ({
        questionData: {
            multipleChoice: null,
            matching: null,
            ordering: null,
            shortText: "",
            ...data,
        },
    }) as ResponseQuestion;

describe("AnswerCheckService", () => {
    const mc = question({
        multipleChoice: [
            { id: "a", text: "A", isAnswer: true },
            { id: "b", text: "B", isAnswer: false },
            { id: "c", text: "C", isAnswer: true },
        ],
    });

    it("trắc nghiệm: đủ đáp án đúng mới đúng", () => {
        expect(checkMultipleChoice(mc, ["c", "a"])).toBe(true);
        expect(checkMultipleChoice(mc, ["a"])).toBe(false);
        expect(checkMultipleChoice(mc, ["a", "b"])).toBe(false);
        expect(checkMultipleChoice(mc, ["a", "b", "c"])).toBe(false);
    });

    it("sắp xếp: đúng thứ tự tăng dần", () => {
        expect(checkOrdering([{ correctOrder: 1 }, { correctOrder: 2 }, { correctOrder: 3 }])).toBe(
            true,
        );
        expect(checkOrdering([{ correctOrder: 2 }, { correctOrder: 1 }, { correctOrder: 3 }])).toBe(
            false,
        );
    });

    it("ghép đôi: từng cặp phải khớp", () => {
        const q = question({
            matching: {
                leftItems: [],
                rightItems: [],
                matches: [
                    { leftId: "l1", rightId: "r1" },
                    { leftId: "l2", rightId: "r2" },
                ],
            },
        });
        expect(checkMatching(q, ["l1", "l2"], ["r1", "r2"])).toBe(true);
        expect(checkMatching(q, ["l2", "l1"], ["r2", "r1"])).toBe(true);
        expect(checkMatching(q, ["l1", "l2"], ["r2", "r1"])).toBe(false);
    });

    it("điền ngắn: bỏ qua hoa thường, khoảng trắng, dấu nháy cong", () => {
        const q = question({ shortText: "Don't  Stop" });
        expect(checkShortText(q, "  don’t stop ")).toBe(true);
        expect(checkShortText(q, "dont stop")).toBe(false);
    });
});
