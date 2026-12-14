import Api from "@/api/Api";
import qs from "qs";
import type { FeedbackReason } from "@/models/questionFeedback";

const END_POINTS = {
    SAVE: "QuestionFeedback/{questionId}",
    REMOVE: "QuestionFeedback/{questionId}",
    MINE: "QuestionFeedback/Mine",
    SUMMARY: "QuestionFeedback/QuestionSet/{questionSetId}/Summary",
};

class ApiQuestionFeedback {
    save = async (
        questionId: string,
        body: { isPositive: boolean; reasons: FeedbackReason[]; note: string | null },
    ) => {
        return await Api.put(END_POINTS.SAVE.replace("{questionId}", questionId), body);
    };

    remove = async (questionId: string) => {
        return await Api.delete(END_POINTS.REMOVE.replace("{questionId}", questionId));
    };

    // questionIds lặp lại thành ?questionIds=a&questionIds=b
    mine = async (questionIds: string[]) => {
        return await Api.get(END_POINTS.MINE, {
            params: { questionIds },
            paramsSerializer: (params) => qs.stringify(params, { arrayFormat: "repeat" }),
        });
    };

    summary = async (questionSetId: string) => {
        return await Api.get(END_POINTS.SUMMARY.replace("{questionSetId}", questionSetId));
    };
}

export default new ApiQuestionFeedback();
