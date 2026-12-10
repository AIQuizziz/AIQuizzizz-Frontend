<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{ counts: { new: number; due: number } | null }>();

const { t } = useI18n();

const idle = computed(() => !!props.counts && props.counts.new === 0 && props.counts.due === 0);

const text = computed(() => {
    if (!props.counts) return "";
    if (idle.value) return t("review.badge.nothing");
    return t("review.badge.counts", { new: props.counts.new, due: props.counts.due });
});
</script>

<template>
    <span v-if="counts" class="review-count-badge" :class="{ 'review-count-badge--idle': idle }">
        <i class="bx bx-revision"></i>
        {{ text }}
    </span>
</template>

<style scoped>
.review-count-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 13px;
    color: var(--main-color);
}

.review-count-badge--idle {
    color: var(--c-text-muted);
}
</style>
