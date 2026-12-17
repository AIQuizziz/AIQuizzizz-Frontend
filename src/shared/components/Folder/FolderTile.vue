<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import ReviewCountBadge from "@/shared/components/Review/ReviewCountBadge.vue";
import type { ReviewCountItem } from "@/models/response/review/review";

// Hàng thư mục dùng chung cho trang danh sách thư mục và mục "Thư mục con" (dạng danh sách, mỗi thư mục một hàng):
// biểu tượng | tên + đường dẫn (hiện đủ, xuống dòng nếu dài) | số thẻ + Ôn tập + hạn mức ở bên phải.
// Điện thoại: nhóm ôn tập xuống dòng dưới tên.
const props = defineProps<{
    name: string;
    path?: string;
    counts?: ReviewCountItem | null;
}>();
const emit = defineEmits<{ open: []; review: []; limits: [] }>();
const { t } = useI18n();

const canReview = computed(() => !!props.counts && props.counts.new + props.counts.due > 0);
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
            <div class="folder-tile-text">
                <div class="folder-tile-name">{{ name }}</div>
                <div v-if="path" class="folder-tile-path">{{ path }}</div>
            </div>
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
    align-items: center;
    gap: 12px;
    min-width: 0;
    padding: 10px 14px;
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
    width: 40px;
    height: 30px;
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
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 16px;
}
.folder-tile-text {
    flex: 1 1 220px;
    min-width: 0;
}
.folder-tile-name {
    overflow-wrap: anywhere;
    font-size: 15px;
    font-weight: 600;
    line-height: 1.4;
}
.folder-tile-path {
    overflow-wrap: anywhere;
    font-size: 12px;
    color: var(--c-text-muted);
}

.folder-tile-review {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 32px;
}
.folder-tile-counts {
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
    color: var(--c-text-muted);
}
.folder-tile-limits-btn:hover {
    color: var(--main-color);
}

/* điện thoại: nhóm ôn tập chiếm cả hàng dưới tên (số thẻ bên trái, nút bên phải); nút cao 36px (responsive.css)
   nên nút hạn mức thành ô vuông có viền cùng cỡ nút Ôn tập */
@media (max-width: 575.98px) {
    .folder-tile {
        align-items: flex-start;
    }
    .folder-tile-review {
        flex: 1 1 100%;
        min-height: 36px;
    }
    .folder-tile-counts {
        flex: 1;
        min-width: 0;
        white-space: normal;
    }
    .folder-tile-limits-btn {
        width: 36px;
        padding: 0;
        border: 1px solid var(--content-item-border-color);
    }
}
</style>
