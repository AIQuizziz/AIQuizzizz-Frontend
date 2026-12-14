import { beforeEach, describe, expect, it, vi } from "vitest";
import { useQuestionFeedback } from "../useQuestionFeedback";
import ApiQuestionFeedback from "@/api/ApiQuestionFeedback";
import type { QuestionFeedback } from "@/models/questionFeedback";

vi.mock("@/api/ApiQuestionFeedback", () => ({ default: { mine: vi.fn() } }));

const mine = vi.mocked(ApiQuestionFeedback.mine);

const fb = (questionId: string): QuestionFeedback => ({
    questionId,
    isPositive: true,
    reasons: [],
    note: null,
    questionVersion: 1,
    isOutdated: false,
});

const reply = (items: QuestionFeedback[]) => ({ data: { data: items } }) as never;

describe("useQuestionFeedback", () => {
    beforeEach(() => {
        mine.mockReset();
    });

    it("load gọi mine một lần, id không có đánh giá thành null", async () => {
        mine.mockResolvedValue(reply([fb("a")]));
        const { byId, load } = useQuestionFeedback();
        await load(["a", "b"]);
        expect(mine).toHaveBeenCalledTimes(1);
        expect(mine).toHaveBeenCalledWith(["a", "b"]);
        expect(byId.value.a?.questionId).toBe("a");
        expect(byId.value.b).toBeNull();
    });

    it("gọi lại chỉ hỏi id chưa có", async () => {
        mine.mockResolvedValue(reply([]));
        const { load } = useQuestionFeedback();
        await load(["a", "b"]);
        await load(["a", "c"]);
        expect(mine).toHaveBeenCalledTimes(2);
        expect(mine).toHaveBeenLastCalledWith(["c"]);
        await load(["a", "c"]);
        expect(mine).toHaveBeenCalledTimes(2);
    });

    it("chia lô 100 id mỗi lần gọi: 250 id -> 3 lần", async () => {
        mine.mockResolvedValue(reply([]));
        const { byId, load } = useQuestionFeedback();
        const ids = Array.from({ length: 250 }, (_, i) => `id${i}`);
        await load(ids);
        expect(mine).toHaveBeenCalledTimes(3);
        expect(mine.mock.calls.map((c) => c[0].length)).toEqual([100, 100, 50]);
        expect(Object.keys(byId.value)).toHaveLength(250);
    });

    it("chạy song song tối đa 4 lô cùng lúc", async () => {
        let inFlight = 0;
        let peak = 0;
        mine.mockImplementation(async () => {
            inFlight++;
            peak = Math.max(peak, inFlight);
            await new Promise((resolve) => setTimeout(resolve, 5));
            inFlight--;
            return reply([]);
        });
        const { byId, load } = useQuestionFeedback();
        await load(Array.from({ length: 1000 }, (_, i) => `id${i}`));
        expect(mine).toHaveBeenCalledTimes(10);
        expect(peak).toBe(4);
        expect(Object.keys(byId.value)).toHaveLength(1000);
    });

    it("một lô lỗi không ghi gì và không chặn các lô còn lại", async () => {
        mine.mockImplementation(async (ids) => {
            if (ids[0] === "id0") throw new Error("network");
            return reply([]);
        });
        const { byId, load } = useQuestionFeedback();
        await load(Array.from({ length: 250 }, (_, i) => `id${i}`));
        expect("id0" in byId.value).toBe(false);
        expect(Object.keys(byId.value)).toHaveLength(150);
    });

    it("lỗi mạng thì bỏ qua, không ghi id đó và không ném lỗi", async () => {
        mine.mockRejectedValueOnce(new Error("network"));
        const { byId, load } = useQuestionFeedback();
        await expect(load(["a"])).resolves.toBeUndefined();
        expect("a" in byId.value).toBe(false);
        mine.mockResolvedValue(reply([]));
        await load(["a"]);
        expect(byId.value.a).toBeNull();
    });

    it("set ghi đè giá trị", () => {
        const { byId, set } = useQuestionFeedback();
        set("a", fb("a"));
        expect(byId.value.a?.isPositive).toBe(true);
        set("a", null);
        expect(byId.value.a).toBeNull();
    });
});
