import Api from "@/api/Api";
import type {
    ReviewAnswerBody,
    ReviewScope,
    ReviewSettingBody,
} from "@/models/request/review/review";

const END_POINTS = {
    SESSION: "Review/Session",
    ANSWER: "Review/Answer",
    COUNTS: "Review/Counts",
    DUE: "Review/Due",
    SETTINGS: "Review/Settings",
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
}

export default new ApiReview();
