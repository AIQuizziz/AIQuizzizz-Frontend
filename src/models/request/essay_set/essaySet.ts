/** Khớp enum QuestionSetVisibilityMode của Backend (gửi dạng số) */
export const ESSAY_VISIBILITY = {
    PUBLIC: 0,
    PRIVATE: 1,
} as const;

export type EssayVisibilityValue = (typeof ESSAY_VISIBILITY)[keyof typeof ESSAY_VISIBILITY];

export interface EssaySetPageParams {
    pageNumber: number;
    pageSize: number;
    keyword: string;
}

export interface EssaySetBody {
    name: string;
    description: string;
    visibilityMode: EssayVisibilityValue;
}

export interface EssayQuestionBody {
    content: string;
    format: string;
}

export interface EssayAnswerBody {
    content: string;
    format: string;
}
