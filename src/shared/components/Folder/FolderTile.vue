<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import ReviewCountBadge from "@/shared/components/Review/ReviewCountBadge.vue";
import type { ReviewCountItem } from "@/models/response/review/review";

// Ô thư mục dùng chung cho trang danh sách thư mục và mục "Thư mục con".
// Mọi ô cùng một khung (tên, dòng đường dẫn nếu có, dòng ôn tập cao cố định) để các ô trong lưới thẳng hàng
// dù ô nào có nút Ôn tập, ô nào không.
const props = defineProps<{
    name: string;
    path?: string;
    counts?: ReviewCountItem | null;
}>();
const emit = defineEmits<{ open: []; review: []; limits: [] }>();
const { t } = useI18n();

const canReview = computed(() => !!props.counts && props.counts.new + props.counts.due > 0);
// ô hẹp có thể cắt số đếm bằng "…": tooltip giữ đủ thông tin
const countsTitle = computed(() =>
    canReview.value
        ? t("review.badge.counts", { new: props.counts!.new, due: props.counts!.due })
        : undefined,
);
</script>
<template>
    <div
        class="folder-tile"
        role="link"
        tabindex="0"
        @click="emit('open')"
        @keydown.enter="emit('open')"
    >
        <div class="folder-tile-icon" aria-hidden="true">
            <div class="folder-tile-icon-top"></div>
            <div class="folder-tile-icon-body"></div>
        </div>
        <div class="folder-tile-body">
            <div class="folder-tile-name" :title="name">{{ name }}</div>
            <div v-if="path" class="folder-tile-path" :title="path">{{ path }}</div>
            <div class="folder-tile-review">
                <span class="folder-tile-counts" :title="countsTitle">
                    <ReviewCountBadge v-if="counts" :counts="counts" />
                </span>
                <a-button
                    v-if="canReview"
                    size="small"
                    class="folder-tile-review-btn"
                    @click.stop="emit('review')"
                    @keydown.enter.stop
                >
                    {{ $t("review.start") }}
                </a-button>
                <a-button
                    size="small"
                    type="text"
                    class="folder-tile-limits-btn"
                    :title="$t('review_limits.open')"
                    :aria-label="$t('review_limits.open')"
                    @click.stop="emit('limits')"
                    @keydown.enter.stop
                >
                    <i class="bx bx-slider-alt" aria-hidden="true"></i>
                </a-button>
            </div>
        </div>
    </div>
</template>
<style scoped>
.folder-tile {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    height: 100%;
    min-width: 0;
    padding: 12px 14px;
    background-color: var(--content-item-background-color);
    border: 1px solid var(--content-item-border-color);
    border-radius: var(--ui-r-md);
    color: var(--text-color);
    cursor: pointer;
    transition: border-color 0.15s ease-in-out;
}
.folder-tile:hover,
.folder-tile:focus-visible {
    border-color: var(--main-color);
    outline: none;
}

.folder-tile-icon {
    position: relative;
    flex: none;
    width: 44px;
    height: 32px;
    margin-top: 2px;
    overflow: hidden;
    border-radius: var(--ui-r-xs);
}
/* tai thư mục: thanh nghiêng lệch nửa sang trái (giống hình cũ trong main.css) */
.folder-tile-icon-top {
    position: absolute;
    width: 100%;
    height: 25%;
    transform: skew(45deg) translate(-50%);
    border-radius: var(--ui-r-xs);
    background-color: color-mix(in srgb, var(--main-color) 70%, var(--c-surface));
}
.folder-tile-icon-body {
    position: absolute;
    bottom: 0;
    left: 0;
    width: 100%;
    height: 88%;
    border-radius: var(--ui-r-xs);
    background: var(--main-color);
}

.folder-tile-body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
}
.folder-tile-name {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
    font-size: 14px;
    font-weight: 600;
    line-height: 1.4;
}
.folder-tile-path {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
    color: var(--c-text-muted);
}

/* số đếm + nút trên MỘT dòng cao cố định: số đếm dài thì cắt "…", không đẩy nút xuống dòng */
.folder-tile-review {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 24px;
}
.folder-tile-counts {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.folder-tile-counts :deep(.review-count-badge) {
    display: inline;
}
.folder-tile-review-btn {
    flex: none;
    color: var(--main-color);
    border-color: var(--main-color);
}
.folder-tile-limits-btn {
    flex: none;
    margin-left: auto;
    color: var(--c-text-muted);
}
.folder-tile-limits-btn:hover {
    color: var(--main-color);
}

/* điện thoại: nút cao 36px (responsive.css) nên nút hạn mức thành ô vuông có viền cùng cỡ nút Ôn tập,
   không lơ lửng thành icon trơn cạnh nút có viền */
@media (max-width: 575.98px) {
    .folder-tile {
        align-items: center;
    }
    .folder-tile-review {
        min-height: 36px;
    }
    .folder-tile-limits-btn {
        width: 36px;
        padding: 0;
        border: 1px solid var(--content-item-border-color);
    }
}
</style>
