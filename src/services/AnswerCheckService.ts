import type { ResponseQuestion } from "@/models/response/question";

/** Chấm đáp án như trang Learn (hàm thuần, dùng chung cho trang ôn tập). */

export const checkMultipleChoice = (question: ResponseQuestion, selectedIds: string[]): boolean => {
    const correct = (question.questionData.multipleChoice ?? [])
        .filter((x) => x.isAnswer)
        .map((x) => x.id)
        .sort();
    const sorted = [...selectedIds].sort();
    if (sorted.length !== correct.length) return false;
    return sorted.every((value, i) => value === correct[i]);
};

export const checkOrdering = (userOrder: { correctOrder: number }[]): boolean => {
    const correct = userOrder.map((x) => x.correctOrder).sort((a, b) => a - b);
    return userOrder.every((x, i) => x.correctOrder === correct[i]);
};

export const checkMatching = (
    question: ResponseQuestion,
    leftIds: string[],
    rightIds: string[],
): boolean => {
    const matches = question.questionData.matching?.matches ?? [];
    return leftIds.every((leftId, i) =>
        matches.some((x) => x.leftId === leftId && x.rightId === rightIds[i]),
    );
};

export const normalizeShortText = (text: string): string =>
    (text ?? "")
        .trim()
        .toLowerCase()
        .normalize("NFKC")
        .replace(/[’‘‛`]/g, "'")
        .replace(/\s+/g, " ");

export const checkShortText = (question: ResponseQuestion, answer: string): boolean =>
    normalizeShortText(answer) === normalizeShortText(question.questionData.shortText);
