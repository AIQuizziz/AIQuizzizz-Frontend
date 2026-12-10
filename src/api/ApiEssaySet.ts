import Api from "@/api/Api";
import type {
    EssayAnswerBody,
    EssayQuestionBody,
    EssaySetBody,
    EssaySetPageParams,
} from "@/models/request/essay_set/essaySet";

const END_POINTS = {
    SEARCH_PUBLIC: "EssaySet/Public",
    SEARCH_MINE: "EssaySet/Mine",
    CREATE: "EssaySet",
    UPDATE: "EssaySet/{essaySetId}",
    DELETE: "EssaySet/{essaySetId}",
    GET_DETAIL: "EssaySet/{essaySetId}",
    CREATE_QUESTION: "EssaySet/{essaySetId}/Questions",
    REORDER_QUESTIONS: "EssaySet/{essaySetId}/Questions/Order",
    UPDATE_QUESTION: "EssaySet/{essaySetId}/Questions/{questionId}",
    DELETE_QUESTION: "EssaySet/{essaySetId}/Questions/{questionId}",
    GET_ANSWERS: "EssaySet/{essaySetId}/Questions/{questionId}/Answers",
    MY_ANSWER: "EssaySet/{essaySetId}/Questions/{questionId}/Answers/Mine",
};

const build = (template: string, essaySetId: string, questionId?: string) =>
    template.replace("{essaySetId}", essaySetId).replace("{questionId}", questionId ?? "");

const toSearchParams = (pageParams: EssaySetPageParams) => ({
    pageNumber: pageParams.pageNumber <= 0 ? 1 : pageParams.pageNumber,
    pageSize: Math.max(5, Math.min(pageParams.pageSize || 10, 100)),
    keyword: pageParams.keyword.trim(),
});

class ApiEssaySet {
    SearchPublic = async (pageParams: EssaySetPageParams) => {
        return await Api.get(END_POINTS.SEARCH_PUBLIC, { params: toSearchParams(pageParams) });
    };

    SearchMine = async (pageParams: EssaySetPageParams) => {
        return await Api.get(END_POINTS.SEARCH_MINE, { params: toSearchParams(pageParams) });
    };

    Create = async (body: EssaySetBody) => {
        return await Api.post(END_POINTS.CREATE, body);
    };

    Update = async (essaySetId: string, body: EssaySetBody) => {
        return await Api.put(build(END_POINTS.UPDATE, essaySetId), body);
    };

    Delete = async (essaySetId: string) => {
        return await Api.delete(build(END_POINTS.DELETE, essaySetId));
    };

    GetDetail = async (essaySetId: string) => {
        return await Api.get(build(END_POINTS.GET_DETAIL, essaySetId));
    };

    CreateQuestion = async (essaySetId: string, body: EssayQuestionBody) => {
        return await Api.post(build(END_POINTS.CREATE_QUESTION, essaySetId), body);
    };

    UpdateQuestion = async (essaySetId: string, questionId: string, body: EssayQuestionBody) => {
        return await Api.put(build(END_POINTS.UPDATE_QUESTION, essaySetId, questionId), body);
    };

    DeleteQuestion = async (essaySetId: string, questionId: string) => {
        return await Api.delete(build(END_POINTS.DELETE_QUESTION, essaySetId, questionId));
    };

    ReorderQuestions = async (essaySetId: string, questionIds: string[]) => {
        return await Api.put(build(END_POINTS.REORDER_QUESTIONS, essaySetId), { questionIds });
    };

    GetAnswers = async (
        essaySetId: string,
        questionId: string,
        page: { pageNumber: number; pageSize: number },
    ) => {
        return await Api.get(build(END_POINTS.GET_ANSWERS, essaySetId, questionId), {
            params: { pageNumber: page.pageNumber, pageSize: page.pageSize },
        });
    };

    CreateMyAnswer = async (essaySetId: string, questionId: string, body: EssayAnswerBody) => {
        return await Api.post(build(END_POINTS.MY_ANSWER, essaySetId, questionId), body);
    };

    UpdateMyAnswer = async (essaySetId: string, questionId: string, body: EssayAnswerBody) => {
        return await Api.put(build(END_POINTS.MY_ANSWER, essaySetId, questionId), body);
    };

    DeleteMyAnswer = async (essaySetId: string, questionId: string) => {
        return await Api.delete(build(END_POINTS.MY_ANSWER, essaySetId, questionId));
    };
}

export default new ApiEssaySet();
