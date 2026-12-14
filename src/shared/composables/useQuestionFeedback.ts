import { ref } from "vue";
import ApiQuestionFeedback from "@/api/ApiQuestionFeedback";
import type { QuestionFeedback } from "@/models/questionFeedback";

// 100 mã GUID ~ 3.8 KB query string, dưới giới hạn URL 8 KB của Kestrel / nginx
const CHUNK_SIZE = 100;

/** Giữ đánh giá của người dùng cho nhiều câu hỏi: undefined = chưa tải, null = chưa chấm */
export const useQuestionFeedback = () => {
    const byId = ref<Record<string, QuestionFeedback | null>>({});

    const load = async (questionIds: string[]): Promise<void> => {
        const missing = [...new Set(questionIds)].filter((id) => !(id in byId.value));
        for (let i = 0; i < missing.length; i += CHUNK_SIZE) {
            const chunk = missing.slice(i, i + CHUNK_SIZE);
            try {
                const result = await ApiQuestionFeedback.mine(chunk);
                const items: QuestionFeedback[] = result.data?.data ?? [];
                const found = new Map(items.map((item) => [item.questionId, item]));
                for (const id of chunk) {
                    byId.value[id] = found.get(id) ?? null;
                }
            } catch {
                // lỗi mạng: bỏ qua, không hiện lỗi; lần load sau sẽ hỏi lại các id này
            }
        }
    };

    const set = (questionId: string, value: QuestionFeedback | null): void => {
        byId.value[questionId] = value;
    };

    return { byId, load, set };
};
