export type ReviewScope = "Set" | "Folder" | "Due";

export type ReviewRating = 1 | 2 | 3 | 4;

export interface ReviewAnswerBody {
    questionId: string;
    rating: ReviewRating;
    clientReviewId: string;
    durationMs?: number;
}

export interface ReviewSettingBody {
    newCardsPerDay: number;
    maxReviewsPerDay: number;
    timeZone: string;
}

/** Đúng một trong hai id */
export interface ReviewLimitTarget {
    folderId?: string;
    questionSetId?: string;
}

export interface ReviewLimitBody extends ReviewLimitTarget {
    newCardsPerDay: number | null;
    maxReviewsPerDay: number | null;
}
