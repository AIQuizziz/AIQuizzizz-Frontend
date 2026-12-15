import { beforeEach, describe, expect, it, vi } from "vitest";
import { useReviewFlags } from "../useReviewFlags";
import ApiReview from "@/api/ApiReview";
import type { ReviewFlag } from "@/models/response/review/review";

vi.mock("@/api/ApiReview", () => ({ default: { getFlags: vi.fn(), updateFlags: vi.fn() } }));

const getFlags = vi.mocked(ApiReview.getFlags);
const updateFlags = vi.mocked(ApiReview.updateFlags);

const flag = (questionId: string, patch: Partial<ReviewFlag> = {}): ReviewFlag => ({
    questionId,
    suspended: false,
    buried: false,
    isLeech: false,
    lapses: 0,
    ...patch,
});

const reply = (items: ReviewFlag[]) => ({ data: { success: true, data: items } }) as never;

describe("useReviewFlags", () => {
    beforeEach(() => {
        getFlags.mockReset();
        updateFlags.mockReset();
    });

    it("load điền byId và counts", async () => {
        getFlags.mockResolvedValue(
            reply([
                flag("a", { suspended: true, isLeech: true, lapses: 8 }),
                flag("b", { suspended: true }),
                flag("c", { buried: true }),
            ]),
        );
        const { byId, counts, load } = useReviewFlags();
        await load("set1");
        expect(getFlags).toHaveBeenCalledWith("set1");
        expect(Object.keys(byId.value).sort()).toEqual(["a", "b", "c"]);
        expect(counts.value).toEqual({ suspended: 2, leech: 1, buried: 1 });
    });

    it("load lỗi thì byId rỗng và không ném lỗi", async () => {
        getFlags.mockRejectedValue(new Error("network"));
        const { byId, counts, load } = useReviewFlags();
        await expect(load("set1")).resolves.toBeUndefined();
        expect(byId.value).toEqual({});
        expect(counts.value).toEqual({ suspended: 0, leech: 0, buried: 0 });
    });

    it("load không thành công (success = false) thì byId rỗng", async () => {
        getFlags.mockResolvedValue({ data: { success: false, data: null } } as never);
        const { byId, load } = useReviewFlags();
        await load("set1");
        expect(byId.value).toEqual({});
    });

    it("load lại bộ khác thay hẳn dữ liệu cũ", async () => {
        const { byId, load } = useReviewFlags();
        getFlags.mockResolvedValueOnce(reply([flag("a", { suspended: true })]));
        await load("set1");
        getFlags.mockResolvedValueOnce(reply([flag("z", { buried: true })]));
        await load("set2");
        expect(Object.keys(byId.value)).toEqual(["z"]);
    });

    it("apply với phản hồi rỗng xoá cờ của id đó và đếm giảm", async () => {
        getFlags.mockResolvedValue(
            reply([flag("a", { suspended: true }), flag("b", { suspended: true })]),
        );
        const { byId, counts, load, apply } = useReviewFlags();
        await load("set1");
        updateFlags.mockResolvedValue(reply([]));
        await expect(apply(["a"], "Unsuspend")).resolves.toBe(true);
        expect(updateFlags).toHaveBeenCalledWith({ questionIds: ["a"], action: "Unsuspend" });
        expect(byId.value.a).toBeUndefined();
        expect(byId.value.b).toBeDefined();
        expect(counts.value.suspended).toBe(1);
    });

    it("apply thay cờ của id bằng phản hồi, id khác giữ nguyên", async () => {
        getFlags.mockResolvedValue(reply([flag("a", { buried: true })]));
        const { byId, counts, load, apply } = useReviewFlags();
        await load("set1");
        updateFlags.mockResolvedValue(reply([flag("n", { suspended: true })]));
        await expect(apply(["n"], "Suspend")).resolves.toBe(true);
        expect(byId.value.n?.suspended).toBe(true);
        expect(byId.value.a?.buried).toBe(true);
        expect(counts.value).toEqual({ suspended: 1, leech: 0, buried: 1 });
    });

    it("apply lỗi API trả false và byId không đổi", async () => {
        getFlags.mockResolvedValue(reply([flag("a", { suspended: true })]));
        const { byId, load, apply } = useReviewFlags();
        await load("set1");
        updateFlags.mockRejectedValue(new Error("network"));
        await expect(apply(["a"], "Unsuspend")).resolves.toBe(false);
        expect(byId.value.a?.suspended).toBe(true);
    });

    it("apply nhận success = false thì trả false và byId không đổi", async () => {
        getFlags.mockResolvedValue(reply([flag("a", { suspended: true })]));
        const { byId, load, apply } = useReviewFlags();
        await load("set1");
        updateFlags.mockResolvedValue({ data: { success: false, data: null } } as never);
        await expect(apply(["a"], "Unsuspend")).resolves.toBe(false);
        expect(byId.value.a?.suspended).toBe(true);
    });

    it("apply không gọi API khi danh sách id rỗng", async () => {
        const { apply } = useReviewFlags();
        await expect(apply([], "Unbury")).resolves.toBe(true);
        expect(updateFlags).not.toHaveBeenCalled();
    });

    it("apply chia lô 500 id mỗi lần gọi (giới hạn của máy chủ)", async () => {
        const ids = Array.from({ length: 1100 }, (_, i) => `id${i}`);
        getFlags.mockResolvedValue(reply(ids.map((id) => flag(id, { buried: true }))));
        const { byId, counts, load, apply } = useReviewFlags();
        await load("set1");
        updateFlags.mockResolvedValue(reply([]));
        await expect(apply(ids, "Unbury")).resolves.toBe(true);
        expect(updateFlags.mock.calls.map((c) => c[0].questionIds.length)).toEqual([500, 500, 100]);
        expect(byId.value).toEqual({});
        expect(counts.value.buried).toBe(0);
    });

    it("apply nhiều lô: lô sau lỗi thì trả false, lô đã xong vẫn được ghi nhận", async () => {
        const ids = Array.from({ length: 600 }, (_, i) => `id${i}`);
        getFlags.mockResolvedValue(reply(ids.map((id) => flag(id, { buried: true }))));
        const { byId, load, apply } = useReviewFlags();
        await load("set1");
        updateFlags.mockResolvedValueOnce(reply([])).mockRejectedValueOnce(new Error("network"));
        await expect(apply(ids, "Unbury")).resolves.toBe(false);
        expect(Object.keys(byId.value)).toHaveLength(100);
    });
});
