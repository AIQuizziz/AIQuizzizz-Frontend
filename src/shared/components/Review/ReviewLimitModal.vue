<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import ApiReview from "@/api/ApiReview";
import type { ReviewLimit, ReviewSetting } from "@/models/response/review/review";

// Hạn mức ôn tập riêng của một thư mục hoặc một bộ câu hỏi (truyền đúng một trong hai id).
// Để trống một ô = không giới hạn riêng mục đó; để trống cả hai = dùng hạn mức chung.
const props = defineProps<{ folderId?: string; questionSetId?: string; title: string }>();
const emit = defineEmits<{ saved: [] }>();
const { t } = useI18n();

const MIN = 0;
const MAX = 9999;

const open = ref(false);
const loading = ref(false);
const saving = ref(false);
const newCardsPerDay = ref<number | null>(null);
const maxReviewsPerDay = ref<number | null>(null);
const globalSetting = ref<Pick<ReviewSetting, "newCardsPerDay" | "maxReviewsPerDay"> | null>(null);
let loadRequest = 0; // mở lại nhanh (hoặc đổi đích): chỉ nhận phản hồi của lần mở mới nhất

const target = () =>
    props.folderId ? { folderId: props.folderId } : { questionSetId: props.questionSetId };

const loadLimit = async () => {
    const request = ++loadRequest;
    loading.value = true;
    newCardsPerDay.value = null;
    maxReviewsPerDay.value = null;
    // hạn mức chung chỉ là dòng nhắc: lỗi thì bỏ dòng nhắc, không chặn việc đặt hạn mức
    const [limitOutcome, settingOutcome] = await Promise.allSettled([
        ApiReview.getLimit(target()),
        ApiReview.getSettings(),
    ]);
    if (request !== loadRequest) return;
    if (limitOutcome.status !== "fulfilled" || !limitOutcome.value.data.success) {
        // không đọc được hạn mức hiện có thì không để form trống: lưu lúc này sẽ ghi đè hạn mức cũ (lỗi đã báo ở interceptor)
        loading.value = false;
        closeModal();
        return;
    }
    const limit: ReviewLimit = limitOutcome.value.data.data;
    newCardsPerDay.value = limit.newCardsPerDay;
    maxReviewsPerDay.value = limit.maxReviewsPerDay;
    globalSetting.value =
        settingOutcome.status === "fulfilled" && settingOutcome.value.data.success
            ? settingOutcome.value.data.data
            : null;
    loading.value = false;
};

const openModal = async () => {
    open.value = true;
    await loadLimit();
};
const closeModal = () => {
    open.value = false;
};
defineExpose({ openModal, closeModal });

const globalHint = computed(() =>
    globalSetting.value
        ? t("review_limits.global_hint", {
              new: globalSetting.value.newCardsPerDay,
              reviews: globalSetting.value.maxReviewsPerDay,
          })
        : "",
);

const normalize = (value: number | string | null): number | null =>
    value === null || value === "" ? null : Number(value);

const submit = async (newValue: number | null, reviewsValue: number | null, done: string) => {
    saving.value = true;
    try {
        const result = await ApiReview.updateLimit({
            ...target(),
            newCardsPerDay: newValue,
            maxReviewsPerDay: reviewsValue,
        });
        if (result.data.success) {
            message.success(t(done));
            closeModal();
            emit("saved");
        }
    } catch {
        // lỗi validation từ server đã được thông báo ở interceptor
    } finally {
        saving.value = false;
    }
};

const onSave = () =>
    submit(
        normalize(newCardsPerDay.value),
        normalize(maxReviewsPerDay.value),
        "review_limits.saved",
    );
const onRemove = () => submit(null, null, "review_limits.removed");
</script>
<template>
    <a-modal
        centered
        wrap-class-name="medium-modal"
        :open="open"
        :title="$t('review_limits.title')"
        @cancel="closeModal"
    >
        <div class="review-limit">
            <div class="review-limit-target" :title="title">{{ title }}</div>
            <a-skeleton v-if="loading" active :paragraph="{ rows: 3 }" />
            <template v-else>
                <label class="review-limit-field">
                    <span>{{ $t("review_limits.new_per_day") }}</span>
                    <a-input-number
                        v-model:value="newCardsPerDay"
                        :min="MIN"
                        :max="MAX"
                        :precision="0"
                        :placeholder="$t('review_limits.placeholder')"
                        class="w-100"
                    />
                </label>
                <label class="review-limit-field">
                    <span>{{ $t("review_limits.max_reviews_per_day") }}</span>
                    <a-input-number
                        v-model:value="maxReviewsPerDay"
                        :min="MIN"
                        :max="MAX"
                        :precision="0"
                        :placeholder="$t('review_limits.placeholder')"
                        class="w-100"
                    />
                </label>
                <div v-if="globalHint" class="review-limit-hint">{{ globalHint }}</div>
            </template>
        </div>
        <template #footer>
            <a-button :disabled="loading || saving" danger @click="onRemove">
                {{ $t("review_limits.remove") }}
            </a-button>
            <a-button
                :loading="saving"
                :disabled="loading"
                class="main-color-btn"
                type="primary"
                @click="onSave"
            >
                {{ $t("review_limits.save") }}
            </a-button>
        </template>
    </a-modal>
</template>
<style scoped>
.review-limit {
    display: flex;
    flex-direction: column;
    gap: 14px;
}
.review-limit-target {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
    color: var(--text-color);
}
.review-limit-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    color: var(--text-color);
}
.review-limit-hint {
    font-size: 13px;
    color: var(--c-text-muted);
}
</style>
