import { describe, expect, it } from "vitest";
import { ReviewQueue } from "@/services/ReviewQueueService";
import type { ReviewCard, ReviewState } from "@/models/response/review/review";

const card = (id: string, state: ReviewState = "Review"): ReviewCard =>
    ({
        question: { id } as ReviewCard["question"],
        questionSetId: "s",
        state,
        due: null,
        preview: { againSeconds: 60, hardSeconds: 330, goodSeconds: 600, easySeconds: 691200 },
    }) as ReviewCard;

const ids = (q: ReviewQueue, n: number): string[] => {
    const result: string[] = [];
    for (let i = 0; i < n; i++) {
        const c = q.next();
        if (!c) break;
        result.push(c.question.id);
    }
    return result;
};

describe("ReviewQueue", () => {
    it("thẻ Lại quay lại sau ít nhất 3 thẻ khác", () => {
        let now = new Date("2026-12-11T05:00:00Z");
        const q = new ReviewQueue(
            ["a", "b", "c", "d", "e", "f"].map((id) => card(id)),
            () => now,
        );
        expect(q.current()?.question.id).toBe("a");

        q.requeue(card("a", "Relearning"), new Date(now.getTime() + 60_000), now);
        now = new Date(now.getTime() + 120_000);

        const order = ids(q, 10);
        expect(order.indexOf("a")).toBeGreaterThanOrEqual(3);
        expect(order).toEqual(["b", "c", "d", "a", "e", "f"]);
    });

    it("chỉ còn chính nó: next() trả nó ngay dù chưa tới hạn", () => {
        const now = new Date("2026-12-11T05:00:00Z");
        const q = new ReviewQueue([card("a", "New")], () => now);

        q.requeue(card("a", "Learning"), new Date(now.getTime() + 60_000), now);

        expect(q.next()?.question.id).toBe("a");
        expect(q.next()).toBeNull();
    });

    it("thẻ chờ quá 20 phút thì không học trước", () => {
        const now = new Date("2026-12-11T05:00:00Z");
        const q = new ReviewQueue([card("a", "New")], () => now);

        q.requeue(card("a", "Learning"), new Date(now.getTime() + 30 * 60_000), now);

        expect(q.next()).toBeNull();
    });

    it("append không nhân đôi thẻ đã có", () => {
        const q = new ReviewQueue([card("a"), card("b")]);
        q.append([card("b"), card("c"), card("c")]);

        expect([q.current()!.question.id, ...ids(q, 10)]).toEqual(["a", "b", "c"]);
    });

    it("remaining đếm theo trạng thái, không đếm trùng thẻ đang chờ", () => {
        const now = new Date("2026-12-11T05:00:00Z");
        const q = new ReviewQueue(
            [card("a", "New"), card("b", "New"), card("c", "Learning"), card("d", "Review")],
            () => now,
        );
        expect(q.remaining).toEqual({ new: 2, learning: 1, review: 1 });

        q.requeue(card("a", "Learning"), new Date(now.getTime() + 60_000), now);
        expect(q.remaining).toEqual({ new: 1, learning: 2, review: 1 });

        q.next();
        expect(q.remaining).toEqual({ new: 1, learning: 2, review: 1 });
    });

    describe("drop / restore", () => {
        it("drop thẻ đang hiện: current() null, next() trả thẻ kế tiếp, remaining giảm 1", () => {
            const q = new ReviewQueue([card("a"), card("b"), card("c")]);
            expect(q.remaining.review).toBe(3);

            const dropped = q.drop("a");

            expect(dropped?.question.id).toBe("a");
            expect(q.current()).toBeNull();
            expect(q.remaining.review).toBe(2);
            expect(q.next()?.question.id).toBe("b");
        });

        it("drop thẻ đang chờ: không bao giờ hiện lại và trả bản trong pending", () => {
            const now = new Date("2026-12-11T05:00:00Z");
            const q = new ReviewQueue([card("a"), card("b"), card("c")], () => now);
            q.requeue(card("a", "Relearning"), new Date(now.getTime() + 60_000), now);
            q.next(); // sang b, a chờ

            const dropped = q.drop("a");

            expect(dropped?.state).toBe("Relearning");
            expect([q.current()!.question.id, ...ids(q, 10)]).toEqual(["b", "c"]);
        });

        it("drop thẻ còn trong items", () => {
            const q = new ReviewQueue([card("a"), card("b"), card("c")]);

            expect(q.drop("b")?.question.id).toBe("b");

            expect(q.current()?.question.id).toBe("a");
            expect(ids(q, 10)).toEqual(["c"]);
        });

        it("restore sau drop: thẻ là thẻ kế tiếp được next() trả", () => {
            const q = new ReviewQueue([card("a"), card("b"), card("c")]);
            const dropped = q.drop("a")!;
            q.next(); // đang xem b

            q.restore(dropped);

            expect(q.remaining.review).toBe(3);
            expect(ids(q, 10)).toEqual(["a", "c"]);
        });

        it("restore bỏ bản trùng đang có trong hàng đợi", () => {
            const q = new ReviewQueue([card("a"), card("b"), card("c")]);

            q.restore(card("c", "New"));

            expect(q.remaining).toEqual({ new: 1, learning: 0, review: 2 });
            expect(ids(q, 10)).toEqual(["c", "b"]);
        });

        it("drop id không có: null, hàng đợi không đổi", () => {
            const q = new ReviewQueue([card("a"), card("b")]);

            expect(q.drop("zzz")).toBeNull();

            expect(q.current()?.question.id).toBe("a");
            expect(q.remaining.review).toBe(2);
            expect(ids(q, 10)).toEqual(["b"]);
        });
    });
});
