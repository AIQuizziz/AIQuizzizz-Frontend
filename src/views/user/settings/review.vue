<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import ApiReview from "@/api/ApiReview";
import type { ReviewSetting } from "@/models/response/review/review";

const { t } = useI18n();

const MIN = 0;
const MAX = 9999;
const LEECH_MIN = 1;
const LEECH_MAX = 99;

const loading = ref(false);
const saving = ref(false);
const form = ref<ReviewSetting>({
    newCardsPerDay: 20,
    maxReviewsPerDay: 200,
    timeZone: "Asia/Ho_Chi_Minh",
    leechThreshold: 8,
    leechAction: "TagOnly",
});

const leechActionOptions = computed(() => [
    { label: t("review.settings.leech_action_tag_only"), value: "TagOnly" },
    { label: t("review.settings.leech_action_suspend"), value: "Suspend" },
]);

// Intl.supportedValuesOf chưa có trong lib TS của dự án: gọi qua kiểu mở rộng
const supportedTimeZones = (): string[] =>
    (Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.(
        "timeZone",
    ) ?? [];

const timeZoneOptions = computed(() => {
    const zones = new Set<string>(supportedTimeZones());
    zones.add(form.value.timeZone);
    return [...zones].sort().map((zone) => ({ label: zone, value: zone }));
});

const load = async () => {
    loading.value = true;
    try {
        const result = await ApiReview.getSettings();
        if (result.data.success) form.value = result.data.data;
    } catch {
        // lỗi đã được thông báo ở interceptor
    } finally {
        loading.value = false;
    }
};

const save = async () => {
    saving.value = true;
    try {
        const result = await ApiReview.updateSettings({
            newCardsPerDay: Number(form.value.newCardsPerDay),
            maxReviewsPerDay: Number(form.value.maxReviewsPerDay),
            timeZone: form.value.timeZone,
            leechThreshold: Number(form.value.leechThreshold),
            leechAction: form.value.leechAction,
        });
        if (result.data.success) {
            form.value = result.data.data;
            message.success(t("review.settings.saved"));
        }
    } catch {
        // lỗi validation từ server đã được thông báo ở interceptor
    } finally {
        saving.value = false;
    }
};

onMounted(load);
</script>

<template>
    <div class="review-settings">
        <div class="review-settings-title">{{ $t("review.settings.title") }}</div>
        <a-skeleton v-if="loading" active />
        <a-form v-else layout="vertical" class="review-settings-form" @finish="save" :model="form">
            <a-form-item :label="$t('review.settings.new_per_day')">
                <a-input-number
                    v-model:value="form.newCardsPerDay"
                    :min="MIN"
                    :max="MAX"
                    :precision="0"
                    class="w-100"
                />
            </a-form-item>
            <a-form-item :label="$t('review.settings.max_reviews_per_day')">
                <a-input-number
                    v-model:value="form.maxReviewsPerDay"
                    :min="MIN"
                    :max="MAX"
                    :precision="0"
                    class="w-100"
                />
            </a-form-item>
            <a-form-item
                :label="$t('review.settings.time_zone')"
                :extra="$t('review.settings.time_zone_hint')"
            >
                <a-select v-model:value="form.timeZone" show-search :options="timeZoneOptions" />
            </a-form-item>
            <a-form-item
                :label="$t('review.settings.leech_threshold')"
                :extra="$t('review.settings.leech_threshold_hint')"
            >
                <a-input-number
                    v-model:value="form.leechThreshold"
                    :min="LEECH_MIN"
                    :max="LEECH_MAX"
                    :precision="0"
                    class="w-100"
                />
            </a-form-item>
            <a-form-item :label="$t('review.settings.leech_action')">
                <a-select v-model:value="form.leechAction" :options="leechActionOptions" />
            </a-form-item>
            <a-button type="primary" html-type="submit" class="main-color-btn" :loading="saving">
                {{ $t("review.settings.save") }}
            </a-button>
        </a-form>
    </div>
</template>

<style scoped>
.review-settings {
    max-width: 480px;
    padding: 20px;
    background-color: var(--content-item-background-color);
    border: 1px solid var(--content-item-border-color);
    border-radius: var(--ui-r-md);
}

.review-settings-title {
    margin-bottom: 16px;
    font-size: 18px;
    font-weight: 600;
}
</style>
