import type { ReviewCountItem } from "@/models/response/review/review";

/** Backend từ chối yêu cầu đếm có hơn 100 id (MaxIds) */
export const REVIEW_COUNTS_MAX_IDS = 100;

/** Chia danh sách id thành các nhóm tối đa `size` phần tử, giữ nguyên thứ tự (id đầu nằm ở nhóm đầu) */
export function chunkIds(ids: string[], size: number = REVIEW_COUNTS_MAX_IDS): string[][] {
    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += size) {
        chunks.push(ids.slice(i, i + size));
    }
    return chunks;
}

/**
 * Đếm ôn tập cho nhiều thư mục, chia nhóm 100 id mỗi lần gọi. Nhóm nào lỗi thì bỏ qua nhóm đó
 * (các nhóm còn lại vẫn có kết quả). Kết quả theo id thư mục.
 */
export async function fetchFolderReviewCounts(
    ids: string[],
    fetchChunk: (chunk: string[]) => Promise<ReviewCountItem[]>,
): Promise<Record<string, ReviewCountItem>> {
    const settled = await Promise.allSettled(chunkIds(ids).map((chunk) => fetchChunk(chunk)));
    const counts: Record<string, ReviewCountItem> = {};
    for (const outcome of settled) {
        if (outcome.status !== "fulfilled") continue;
        for (const item of outcome.value) {
            counts[item.id] = item;
        }
    }
    return counts;
}
