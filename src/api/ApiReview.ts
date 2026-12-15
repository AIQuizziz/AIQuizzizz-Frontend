import Api from "@/api/Api";
import type {
    ReviewAnswerBody,
    ReviewFlagBody,
    ReviewLimitBody,
    ReviewLimitTarget,
    ReviewScope,
    ReviewSettingBody,
} from "@/models/request/review/review";

const END_POINTS = {
    SESSION: "Review/Session",
    ANSWER: "Review/Answer",
    COUNTS: "Review/Counts",
    DUE: "Review/Due",
    SETTINGS: "Review/Settings",
    LIMITS: "Review/Limits",
    FLAGS: "Review/Flags",
};

class ApiReview {
    getSession = async (scope: ReviewScope, id?: string) => {
        return await Api.get(END_POINTS.SESSION, { params: { scope, id } });
    };

    answer = async (body: ReviewAnswerBody) => {
        return await Api.post(END_POINTS.ANSWER, body);
    };

    getCounts = async (questionSetIds: string[], folderIds: string[]) => {
        return await Api.post(END_POINTS.COUNTS, { questionSetIds, folderIds });
    };

    getDue = async () => {
        return await Api.get(END_POINTS.DUE);
    };

    getSettings = async () => {
        return await Api.get(END_POINTS.SETTINGS);
    };

    updateSettings = async (body: ReviewSettingBody) => {
        return await Api.put(END_POINTS.SETTINGS, body);
    };

    /** Cờ hoãn / tạm ngưng / leech đang hiệu lực của các câu trong một bộ */
    getFlags = async (questionSetId: string) => {
        return await Api.get(END_POINTS.FLAGS, { params: { questionSetId } });
    };

    /** Trả về cờ sau thao tác của các câu đó (câu vắng mặt = không còn cờ) */
    updateFlags = async (body: ReviewFlagBody) => {
        return await Api.put(END_POINTS.FLAGS, body);
    };

    /** Hạn mức riêng của một thư mục hoặc một bộ (đúng một trong hai id) */
    getLimit = async (target: ReviewLimitTarget) => {
        return await Api.get(END_POINTS.LIMITS, { params: target });
    };

    /** Cả hai giá trị null = xoá hạn mức riêng */
    updateLimit = async (body: ReviewLimitBody) => {
        return await Api.put(END_POINTS.LIMITS, body);
    };
}

export default new ApiReview();
