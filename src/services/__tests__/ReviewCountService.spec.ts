import { describe, expect, it } from "vitest";

import type { ReviewCountItem } from "@/models/response/review/review";
import { chunkIds, fetchFolderReviewCounts } from "@/services/ReviewCountService";

const item = (id: string): ReviewCountItem => ({ id, new: 1, due: 2 });

describe("ReviewCountService", () => {
    it("chunkIds chia nhóm tối đa 100 và giữ id đầu ở nhóm đầu", () => {
        const ids = Array.from({ length: 205 }, (_, i) => `f${i}`);
        const chunks = chunkIds(ids);
        expect(chunks.map((c) => c.length)).toEqual([100, 100, 5]);
        expect(chunks[0][0]).toBe("f0");
    });

    it("chunkIds trả mảng rỗng khi không có id", () => {
        expect(chunkIds([])).toEqual([]);
    });

    it("fetchFolderReviewCounts gộp kết quả của mọi nhóm, mỗi lần gọi không quá 100 id", async () => {
        const ids = Array.from({ length: 150 }, (_, i) => `f${i}`);
        const sizes: number[] = [];
        const counts = await fetchFolderReviewCounts(ids, async (chunk) => {
            sizes.push(chunk.length);
            return chunk.map(item);
        });
        expect(sizes.sort()).toEqual([100, 50]);
        expect(Object.keys(counts)).toHaveLength(150);
        expect(counts["f0"].id).toBe("f0");
    });

    it("một nhóm lỗi không làm mất kết quả của nhóm khác (huy hiệu thư mục hiện tại ở nhóm đầu)", async () => {
        const ids = Array.from({ length: 150 }, (_, i) => `f${i}`);
        const counts = await fetchFolderReviewCounts(ids, async (chunk) => {
            if (chunk[0] === "f100") throw new Error("lỗi");
            return chunk.map(item);
        });
        expect(Object.keys(counts)).toHaveLength(100);
        expect(counts["f0"]).toBeDefined();
    });
});
