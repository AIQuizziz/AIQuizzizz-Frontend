import { computed, ref } from "vue";
import ApiReview from "@/api/ApiReview";
import type { ReviewFlagAction } from "@/models/request/review/review";
import type { ReviewFlag } from "@/models/response/review/review";

// máy chủ từ chối một lần PUT quá 500 câu
const MAX_IDS_PER_REQUEST = 500;

/** Cờ tạm ngưng / hoãn / leech của người dùng trên các câu của một bộ; câu không có cờ thì không có trong byId */
export const useReviewFlags = () => {
    const byId = ref<Record<string, ReviewFlag>>({});

    const counts = computed(() => {
        const result = { suspended: 0, leech: 0, buried: 0 };
        for (const flag of Object.values(byId.value)) {
            if (flag.suspended) result.suspended++;
            if (flag.isLeech) result.leech++;
            if (flag.buried) result.buried++;
        }
        return result;
    });

    const load = async (questionSetId: string): Promise<void> => {
        try {
            const result = await ApiReview.getFlags(questionSetId);
            const items: ReviewFlag[] = result.data?.success ? (result.data.data ?? []) : [];
            byId.value = Object.fromEntries(items.map((item) => [item.questionId, item]));
        } catch {
            // không đọc được cờ: không hiện nhãn, không chặn trang (thông báo lỗi do interceptor của Api hiện)
            byId.value = {};
        }
    };

    /** Trả về true khi mọi lô thành công; câu của lô đã xong vẫn được cập nhật dù lô sau lỗi */
    const apply = async (questionIds: string[], action: ReviewFlagAction): Promise<boolean> => {
        for (let i = 0; i < questionIds.length; i += MAX_IDS_PER_REQUEST) {
            const chunk = questionIds.slice(i, i + MAX_IDS_PER_REQUEST);
            try {
                const result = await ApiReview.updateFlags({ questionIds: chunk, action });
                if (!result.data?.success) return false;
                const items: ReviewFlag[] = result.data.data ?? [];
                // câu của lô không có trong phản hồi = không còn cờ nào
                const next = { ...byId.value };
                for (const id of chunk) delete next[id];
                for (const item of items) next[item.questionId] = item;
                byId.value = next;
            } catch {
                return false;
            }
        }
        return true;
    };

    return { byId, counts, load, apply };
};
