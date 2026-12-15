import type { ResponseQuestion } from "@/models/response/question";

export type ReviewState = "New" | "Learning" | "Review" | "Relearning";

/** Khoảng tới lần ôn sau (giây) cho từng mức chấm */
export interface ReviewPreview {
    againSeconds: number;
    hardSeconds: number;
    goodSeconds: number;
    easySeconds: number;
}

export interface ReviewCard {
    question: ResponseQuestion;
    questionSetId: string;
    state: ReviewState;
    due: string | null;
    preview: ReviewPreview;
}

export interface ReviewSession {
    cards: ReviewCard[];
    newRemaining: number;
    reviewRemaining: number;
    dayEndUtc: string;
    title: string | null;
}

export interface ReviewCardState {
    questionId: string;
    state: ReviewState;
    due: string;
    preview: ReviewPreview;
}

export interface ReviewCountItem {
    id: string;
    new: number;
    due: number;
}

export interface ReviewCounts {
    sets: ReviewCountItem[];
    folders: ReviewCountItem[];
}

export interface ReviewDueSummary {
    due: number;
    setCount: number;
}

export interface ReviewSetting {
    newCardsPerDay: number;
    maxReviewsPerDay: number;
    timeZone: string;
}

/** Hạn mức riêng của thư mục/bộ; null = không đặt (dùng hạn mức chung hoặc của nơi chứa) */
export interface ReviewLimit {
    folderId: string | null;
    questionSetId: string | null;
    newCardsPerDay: number | null;
    maxReviewsPerDay: number | null;
}
