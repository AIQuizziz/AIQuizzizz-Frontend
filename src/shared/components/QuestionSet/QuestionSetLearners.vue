<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import dayjs from "dayjs";
import ApiQuestionSet from "@/api/ApiQuestionSet";
import type { QuestionSetLearners } from "@/models/response/question_set/learners";

const props = defineProps<{ questionSetId: string }>();
const emit = defineEmits<{ (e: "loaded", count: number): void }>();

const { t } = useI18n();

const loading = ref(true);
const failed = ref(false);
const data = ref<QuestionSetLearners>({ totalQuestions: 0, learners: [] });

const total = computed(() => data.value.totalQuestions);

const percentOf = (done: number): number =>
    total.value > 0 ? Math.min(100, Math.round((done / total.value) * 100)) : 0;

const formatActivity = (iso: string): string => dayjs(iso).format("DD/MM/YYYY HH:mm");

const load = async () => {
    loading.value = true;
    failed.value = false;
    try {
        const result = await ApiQuestionSet.GetLearners(props.questionSetId);
        if (result.data.success) {
            data.value = result.data.data;
            emit("loaded", data.value.learners.length);
        } else {
            failed.value = true;
        }
    } catch {
        // lỗi đã hiện toast ở interceptor
        failed.value = true;
    } finally {
        loading.value = false;
    }
};

onMounted(load);
</script>

<template>
    <div class="question-set-learners">
        <a-skeleton v-if="loading" active />
        <div v-else-if="failed" class="learners-message">
            <p>{{ t("detail_QS.learners.load_failed") }}</p>
            <a-button class="learners-retry" size="small" @click="load">
                {{ t("detail_QS.learners.retry") }}
            </a-button>
        </div>
        <p v-else-if="data.learners.length === 0" class="learners-message">
            {{ t("detail_QS.learners.empty") }}
        </p>
        <div v-else class="learners-list" role="table">
            <div class="learner-head" role="row">
                <span role="columnheader">{{ t("detail_QS.learners.col_learner") }}</span>
                <span role="columnheader">{{ t("detail_QS.learners.col_learn") }}</span>
                <span role="columnheader">{{ t("detail_QS.learners.col_review") }}</span>
                <span role="columnheader">{{ t("detail_QS.learners.col_activity") }}</span>
            </div>
            <div
                v-for="(learner, index) in data.learners"
                :key="index"
                class="learner-row"
                role="row"
            >
                <span class="learner-cell learner-cell-name" role="cell">
                    <span class="learner-name">{{
                        learner.displayName || t("detail_QS.learners.unnamed")
                    }}</span>
                    <span v-if="learner.isMe" class="learner-me">{{
                        t("detail_QS.learners.you")
                    }}</span>
                </span>
                <span class="learner-cell learner-cell-learn" role="cell">
                    <span class="learner-cell-label">{{ t("detail_QS.learners.col_learn") }}</span>
                    <span class="learner-cell-value">
                        <a-progress
                            :percent="percentOf(learner.learnCorrect)"
                            :show-info="false"
                            size="small"
                            stroke-color="var(--main-color)"
                            trail-color="var(--content-item-border-color)"
                        />
                        <span class="learner-count">{{ learner.learnCorrect }}/{{ total }}</span>
                    </span>
                </span>
                <span class="learner-cell learner-cell-review" role="cell">
                    <span class="learner-cell-label">{{ t("detail_QS.learners.col_review") }}</span>
                    <span class="learner-cell-value">
                        <span class="learner-count">
                            {{
                                t("detail_QS.learners.review_cards", {
                                    started: learner.reviewStarted,
                                    total,
                                })
                            }}
                        </span>
                        <span class="learner-sep" aria-hidden="true">{{ " · " }}</span>
                        <span class="learner-due" :class="{ 'is-due': learner.reviewDue > 0 }">
                            {{ t("detail_QS.learners.review_due", { due: learner.reviewDue }) }}
                        </span>
                    </span>
                </span>
                <span class="learner-cell learner-cell-activity" role="cell">
                    <span class="learner-cell-label">{{
                        t("detail_QS.learners.col_activity")
                    }}</span>
                    <span class="learner-cell-value">{{
                        formatActivity(learner.lastActivity)
                    }}</span>
                </span>
            </div>
        </div>
    </div>
</template>

<style scoped>
.learners-message {
    margin: 24px 0;
    text-align: center;
    color: var(--c-text-muted);
}

.learners-message p {
    margin: 0 0 8px;
}

.learner-head,
.learner-row {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 2fr) minmax(0, 2fr) minmax(0, 1.5fr);
    column-gap: 16px;
    align-items: center;
    padding: 10px 8px;
}

.learner-head {
    font-size: 13px;
    font-weight: 600;
    color: var(--c-text-muted);
    border-bottom: 1px solid var(--content-item-border-color);
}

.learner-row {
    color: var(--c-text);
    border-bottom: 1px solid var(--content-item-border-color);
}

.learner-row:last-child {
    border-bottom: none;
}

.learner-cell {
    min-width: 0;
}

.learner-cell-label {
    display: none;
}

.learner-cell-name {
    display: flex;
    align-items: baseline;
    gap: 6px;
}

.learner-name {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.learner-me {
    flex: none;
    color: var(--main-color);
    font-size: 13px;
}

.learner-cell-value {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
}

.learner-cell-learn .learner-cell-value :deep(.ant-progress) {
    flex: 1 1 60px;
    margin: 0;
    min-width: 40px;
}

.learner-count {
    flex: none;
    font-variant-numeric: tabular-nums;
}

.learner-due,
.learner-sep,
.learner-cell-activity .learner-cell-value {
    color: var(--c-text-muted);
}

.learner-due.is-due {
    color: var(--main-color);
}

/* "x/y thẻ · n đến hạn" chảy như một câu và tự xuống dòng khi hẹp */
.learner-cell-review .learner-cell-value {
    display: block;
}

@media (max-width: 767.98px) {
    .learner-head {
        display: none;
    }

    .learner-row {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 6px;
        margin-bottom: 10px;
        padding: 12px;
        border: 1px solid var(--content-item-border-color);
        border-radius: 8px;
    }

    .learner-row:last-child {
        border-bottom: 1px solid var(--content-item-border-color);
    }

    .learner-cell:not(.learner-cell-name) {
        display: flex;
        align-items: center;
        gap: 12px;
    }

    .learner-cell-label {
        display: block;
        flex: none;
        width: 76px;
        font-size: 13px;
        color: var(--c-text-muted);
    }

    .learner-cell-value {
        flex: 1 1 auto;
    }
}
</style>
