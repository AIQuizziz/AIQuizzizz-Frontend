import { ref } from "vue";
import ApiQuestionFeedback from "@/api/ApiQuestionFeedback";
import type { QuestionFeedback } from "@/models/questionFeedback";

// 100 mã GUID ~ 4.9 KB query string (36 ký tự + "questionIds=" + "&"), dưới giới hạn URL 8 KB của Kestrel / nginx
const CHUNK_SIZE = 100;
// bộ lớn (hàng nghìn thẻ) cần hàng chục lô: chạy song song có giới hạn thay vì lần lượt
const MAX_IN_FLIGHT = 4;

/** Giữ đánh giá của người dùng cho nhiều câu hỏi: undefined = chưa tải, null = chưa chấm */
export const useQuestionFeedback = () => {
    const byId = ref<Record<string, QuestionFeedback | null>>({});

    const loadChunk = async (chunk: string[]): Promise<void> => {
        try {
            const result = await ApiQuestionFeedback.mine(chunk);
            const items: QuestionFeedback[] = result.data?.data ?? [];
            const found = new Map(items.map((item) => [item.questionId, item]));
            for (const id of chunk) {
                byId.value[id] = found.get(id) ?? null;
            }
        } catch {
            // lô lỗi: không ghi gì, không chặn các lô khác và không tự thử lại;
            // lần load sau sẽ hỏi lại các id này (thông báo lỗi do interceptor của Api hiện)
        }
    };

    const load = async (questionIds: string[]): Promise<void> => {
        const missing = [...new Set(questionIds)].filter((id) => !(id in byId.value));
        const chunks: string[][] = [];
        for (let i = 0; i < missing.length; i += CHUNK_SIZE) {
            chunks.push(missing.slice(i, i + CHUNK_SIZE));
        }
        let next = 0;
        const worker = async () => {
            while (next < chunks.length) await loadChunk(chunks[next++]);
        };
        await Promise.all(
            Array.from({ length: Math.min(MAX_IN_FLIGHT, chunks.length) }, () => worker()),
        );
    };

    const set = (questionId: string, value: QuestionFeedback | null): void => {
        byId.value[questionId] = value;
    };

    return { byId, load, set };
};
