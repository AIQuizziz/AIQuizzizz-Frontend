<script lang="ts">
import type { ReviewRating } from "@/models/request/review/review";

export type ReviewRatingMode = "flashcard" | "correct" | "wrong";

/** Các mức chấm đang hiện theo chế độ (dùng chung cho phím tắt 1–4 của trang ôn). */
export const ratingsForMode = (mode: ReviewRatingMode): ReviewRating[] => {
    if (mode === "flashcard") return [1, 2, 3, 4];
    if (mode === "correct") return [2, 3, 4];
    return [1];
};
</script>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { ReviewPreview } from "@/models/response/review/review";
import { formatInterval } from "@/services/ReviewIntervalService";

/**
 * Thanh chấm mức nhớ kiểu Anki. flashcard: Lại / Khó / Được / Dễ; correct (trả lời đúng): Khó / Được / Dễ;
 * wrong (trả lời sai / không biết): một nút "Tiếp" = Lại. Mỗi nút ghi khoảng tới lần ôn sau.
 */
const props = withDefaults(
    defineProps<{ preview: ReviewPreview; mode: ReviewRatingMode; disabled?: boolean }>(),
    { disabled: false },
);

const emit = defineEmits<{ (e: "rate", rating: ReviewRating): void }>();

const { t } = useI18n();

const LABEL_KEYS: Record<ReviewRating, string> = {
    1: "review.rating.again",
    2: "review.rating.hard",
    3: "review.rating.good",
    4: "review.rating.easy",
};

const secondsFor = (rating: ReviewRating): number => {
    if (rating === 1) return props.preview.againSeconds;
    if (rating === 2) return props.preview.hardSeconds;
    if (rating === 3) return props.preview.goodSeconds;
    return props.preview.easySeconds;
};

const options = computed(() =>
    ratingsForMode(props.mode).map((rating) => ({
        rating,
        label: props.mode === "wrong" ? t("review.rating.next") : t(LABEL_KEYS[rating]),
        interval: formatInterval(secondsFor(rating), t),
        shortcut: props.mode === "wrong" ? "" : `${rating}`,
    })),
);

const onRate = (rating: ReviewRating) => {
    if (props.disabled) return;
    emit("rate", rating);
};
</script>

<template>
    <div :class="['review-rating-bar', `review-rating-bar-${mode}`]">
        <button
            v-for="option in options"
            :key="option.rating"
            type="button"
            :class="['review-rate-btn', `review-rate-btn-${option.rating}`]"
            :disabled="disabled"
            :aria-keyshortcuts="option.shortcut || undefined"
            @click="onRate(option.rating)"
        >
            <span class="review-rate-interval">{{ option.interval }}</span>
            <span class="review-rate-label">{{ option.label }}</span>
        </button>
    </div>
</template>

<style scoped>
.review-rating-bar {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
}

.review-rate-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-width: 96px;
    min-height: 56px;
    padding: 6px 16px;
    border: 1px solid var(--form-item-border-color);
    border-radius: var(--ui-r-md);
    background-color: var(--c-surface);
    color: var(--c-text);
    cursor: pointer;
    transition:
        border-color 0.15s ease,
        background-color 0.15s ease;
}

.review-rate-btn:hover:not(:disabled) {
    border-color: var(--main-color);
    background-color: color-mix(in srgb, var(--main-color) 14%, var(--c-surface));
}

.review-rate-btn:disabled {
    cursor: not-allowed;
    color: var(--c-disabled-text);
}

.review-rate-interval {
    font-size: 12px;
    color: var(--c-text-muted);
}

.review-rate-label {
    font-size: 14px;
    font-weight: 600;
}

.review-rate-btn-1 .review-rate-label {
    color: var(--c-danger-text);
}

.review-rating-bar-flashcard .review-rate-btn-3,
.review-rating-bar-correct .review-rate-btn-3 {
    border-color: var(--main-color);
}

.review-rating-bar-flashcard .review-rate-btn-3 .review-rate-label,
.review-rating-bar-correct .review-rate-btn-3 .review-rate-label {
    color: var(--c-primary-text);
}

.review-rating-bar-wrong .review-rate-btn-1 {
    min-width: 160px;
    border-color: var(--main-color);
    background-color: var(--main-color);
}

.review-rating-bar-wrong .review-rate-btn-1 .review-rate-label,
.review-rating-bar-wrong .review-rate-btn-1 .review-rate-interval {
    color: var(--text-color-contrast);
}

.review-rating-bar-wrong .review-rate-btn-1:hover:not(:disabled) {
    background-color: var(--main-sub-color);
    border-color: var(--main-sub-color);
}

.review-rating-bar-wrong .review-rate-btn-1:disabled {
    background-color: var(--c-surface-subtle);
    border-color: var(--form-item-border-color);
}

.review-rate-btn:disabled .review-rate-label,
.review-rate-btn:disabled .review-rate-interval {
    color: var(--c-disabled-text);
}
</style>
