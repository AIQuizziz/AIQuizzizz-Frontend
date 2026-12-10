import type { MediaMap } from "@/services/EssayContentService";

/** Khớp PaginatedList<T> của Backend */
export interface PaginatedResult<T> {
    items: T[];
    pageNumber: number;
    totalPages: number;
    totalCount: number;
    pageSize: number;
}

export interface EssaySetListItem {
    id: string;
    name: string;
    description: string | null;
    /** "Public" | "Private" */
    visibilityMode: string;
    questionCount: number;
    /** Số câu đã trả lời của người đang xem (khách = 0) */
    answeredCount: number;
    created: string;
}

export interface EssayQuestion {
    id: string;
    order: number;
    /** Nội dung gốc, còn nguyên tham chiếu media:<guid> */
    content: string;
    format: string;
    answerCount: number;
    answeredByMe: boolean;
    created: string;
}

export interface EssaySetDetail {
    id: string;
    name: string;
    description: string | null;
    visibilityMode: string;
    canEdit: boolean;
    canDelete: boolean;
    questions: EssayQuestion[];
    media: MediaMap;
}

/** Câu trả lời ẩn danh: không có thông tin người viết */
export interface EssayAnswer {
    key: string;
    content: string;
    format: string;
    createdAt: string;
    editedAt: string | null;
    isMine: boolean;
}

export interface EssayAnswerPage {
    mine: EssayAnswer | null;
    others: PaginatedResult<EssayAnswer>;
    media: MediaMap;
}
