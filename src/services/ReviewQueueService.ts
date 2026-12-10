import type { ReviewCard } from "@/models/response/review/review";

/** Thẻ học lại quay lại sau ít nhất ngần này thẻ khác. */
export const MIN_GAP = 3;
/** Hết thẻ khác: được học trước thẻ chưa tới hạn tối đa ngần này. */
export const LEARN_AHEAD_MS = 20 * 60 * 1000;

interface Pending {
    card: ReviewCard;
    due: number;
    gap: number;
}

/** Hàng đợi của một phiên ôn (không phụ thuộc Vue). Thẻ đang hiện là current(). */
export class ReviewQueue {
    private items: ReviewCard[];
    private pending: Pending[] = [];
    private active: ReviewCard | null;
    private readonly clock: () => Date;

    constructor(cards: ReviewCard[], clock: () => Date = () => new Date()) {
        this.items = [...cards];
        this.clock = clock;
        this.active = this.items.shift() ?? null;
    }

    current(): ReviewCard | null {
        return this.active;
    }

    /** Bỏ thẻ đang hiện, chuyển sang thẻ kế tiếp (thẻ học lại đã tới hạn được ưu tiên). */
    next(): ReviewCard | null {
        const now = this.clock().getTime();
        const leaving = this.active?.question.id;
        // thẻ vừa rời đi là một thẻ "khác" với mọi thẻ đang chờ (trừ chính nó)
        this.pending.forEach((p) => {
            if (leaving && p.card.question.id !== leaving) p.gap++;
        });
        this.active = null;

        const ready = this.pending
            .filter((p) => p.gap >= MIN_GAP && p.due <= now)
            .sort((a, b) => a.due - b.due)[0];
        if (ready) {
            this.active = this.take(ready);
        } else if (this.items.length > 0) {
            this.active = this.items.shift()!;
        } else {
            const earliest = [...this.pending].sort((a, b) => a.due - b.due)[0];
            if (earliest && earliest.due - now <= LEARN_AHEAD_MS) this.active = this.take(earliest);
        }
        return this.active;
    }

    /** Đưa thẻ (thường là thẻ đang hiện, đã cập nhật trạng thái) vào chờ tới hạn rồi hiện lại. */
    requeue(card: ReviewCard, dueUtc: Date, now: Date): void {
        this.pending = this.pending.filter((p) => p.card.question.id !== card.question.id);
        this.pending.push({ card, due: Math.max(dueUtc.getTime(), now.getTime()), gap: 0 });
    }

    /** Thêm thẻ của lần tải sau, bỏ thẻ đã có trong hàng đợi. */
    append(cards: ReviewCard[]): void {
        const known = new Set(this.all().map((c) => c.question.id));
        for (const card of cards) {
            if (known.has(card.question.id)) continue;
            known.add(card.question.id);
            this.items.push(card);
        }
    }

    get remaining(): { new: number; learning: number; review: number } {
        const result = { new: 0, learning: 0, review: 0 };
        for (const card of this.all()) {
            if (card.state === "New") result.new++;
            else if (card.state === "Review") result.review++;
            else result.learning++;
        }
        return result;
    }

    private all(): ReviewCard[] {
        // thẻ đang hiện đã được requeue: bản trong hàng chờ (trạng thái mới) thay cho bản cũ
        const pendingCards = this.pending.map((p) => p.card);
        const pendingIds = new Set(pendingCards.map((c) => c.question.id));
        const active = this.active && !pendingIds.has(this.active.question.id) ? [this.active] : [];
        return [...active, ...this.items, ...pendingCards];
    }

    private take(p: Pending): ReviewCard {
        this.pending = this.pending.filter((x) => x !== p);
        return p.card;
    }
}

export const newClientReviewId = (): string => crypto.randomUUID();
