export type FeedbackReason = "wrong_answer" | "bad_translation" | "ambiguous" | "typo" | "other";

export const FEEDBACK_REASONS: FeedbackReason[] = [
    "wrong_answer",
    "bad_translation",
    "ambiguous",
    "typo",
    "other",
];

/** Đánh giá chất lượng của người dùng hiện tại cho một câu hỏi */
export interface QuestionFeedback {
    questionId: string;
    isPositive: boolean;
    reasons: FeedbackReason[];
    note: string | null;
    questionVersion: number;
    // câu đã được sửa sau khi chấm: hiển thị như chưa chấm
    isOutdated: boolean;
}

/** Số đánh giá chưa xử lý của một câu (chỉ người sửa được bộ câu hỏi mới xem được) */
export interface QuestionFeedbackSummary {
    questionId: string;
    openDown: number;
    openUp: number;
}
