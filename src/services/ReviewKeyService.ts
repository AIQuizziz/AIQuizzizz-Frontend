/**
 * Phím tắt của màn hình Ôn tập có bỏ qua sự kiện này không (để phần tử đang focus tự xử lý).
 * - Trong popover đánh giá (chip lý do, ô ghi chú, nút Lưu): bỏ qua mọi phím.
 * - Trên nút 👍/👎: chỉ bỏ qua Enter và Space (để nút tự kích hoạt); 1–4 vẫn dùng để chấm thẻ.
 */
export const shouldIgnoreReviewKey = (event: Pick<KeyboardEvent, "key" | "code" | "target">) => {
    const el = event.target as HTMLElement | null;
    if (!el?.closest) return false;
    if (el.closest(".question-feedback-popover")) return true;
    if (el.closest(".question-feedback")) {
        return event.key === "Enter" || event.key === " " || event.code === "Space";
    }
    return false;
};
