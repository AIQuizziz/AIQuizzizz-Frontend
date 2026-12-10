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
