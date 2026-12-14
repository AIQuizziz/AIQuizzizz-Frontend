<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
    Button as AButton,
    CheckableTag as ACheckableTag,
    Popover as APopover,
    Textarea as ATextarea,
    message,
} from "ant-design-vue";
import { DislikeFilled, DislikeOutlined, LikeFilled, LikeOutlined } from "@ant-design/icons-vue";
import ApiQuestionFeedback from "@/api/ApiQuestionFeedback";
import {
    FEEDBACK_REASONS,
    type FeedbackReason,
    type QuestionFeedback,
} from "@/models/questionFeedback";

const props = defineProps<{
    questionId: string;
    feedback: QuestionFeedback | null;
}>();

const emit = defineEmits<{
    (e: "change", value: QuestionFeedback | null): void;
}>();

const { t } = useI18n();

const NOTE_MAX_LENGTH = 1000;

// đánh giá của câu đã sửa sau khi chấm (isOutdated) hiển thị như chưa chấm
const current = computed(() => (props.feedback?.isOutdated ? null : props.feedback));
const isUp = computed(() => current.value?.isPositive === true);
const isDown = computed(() => current.value?.isPositive === false);

const upButton = ref<HTMLButtonElement | null>(null);
const downButton = ref<HTMLButtonElement | null>(null);
const submitting = ref(false);
const popoverOpen = ref(false);
const reasons = ref<FeedbackReason[]>([]);
const note = ref("");

const onPopoverOpenChange = (open: boolean) => {
    if (open) {
        // mở popover: nạp lại từ đánh giá 👎 hiện có (nếu có) để sửa
        reasons.value = isDown.value ? [...(current.value?.reasons ?? [])] : [];
        note.value = isDown.value ? (current.value?.note ?? "") : "";
    }
    popoverOpen.value = open;
    // đóng popover mà không lưu: bỏ focus nút 👎 để phím tắt của trang (Space/Enter) không mở lại popover
    if (!open) blurButtons();
};

const toggleReason = (reason: FeedbackReason, checked: boolean) => {
    reasons.value = checked
        ? [...reasons.value, reason]
        : reasons.value.filter((item) => item !== reason);
};

// sau khi lưu xong trả focus về trang để phím tắt của màn hình chứa (vd Ôn tập) dùng lại được
const blurButtons = () => {
    for (const button of [upButton.value, downButton.value]) {
        if (button && document.activeElement === button) button.blur();
    }
};

const run = async (action: () => Promise<QuestionFeedback | null>): Promise<boolean> => {
    if (submitting.value) return false;
    submitting.value = true;
    try {
        emit("change", await action());
        return true;
    } catch {
        // thông báo lỗi đã hiện ở interceptor của Api; giữ nguyên popover để người dùng thử lại
        return false;
    } finally {
        submitting.value = false;
        // nút vừa bị disable trong lúc lưu: chờ bật lại rồi mới bỏ focus
        await nextTick();
        blurButtons();
    }
};

const removeFeedback = () =>
    run(async () => {
        await ApiQuestionFeedback.remove(props.questionId);
        return null;
    });

const onUp = async () => {
    if (isUp.value) {
        await removeFeedback();
        return;
    }
    await run(async () => {
        const result = await ApiQuestionFeedback.save(props.questionId, {
            isPositive: true,
            reasons: [],
            note: null,
        });
        return result.data.data as QuestionFeedback;
    });
};

const onSaveDown = async () => {
    const ok = await run(async () => {
        const result = await ApiQuestionFeedback.save(props.questionId, {
            isPositive: false,
            reasons: reasons.value,
            note: note.value.trim() || null,
        });
        return result.data.data as QuestionFeedback;
    });
    if (ok) {
        popoverOpen.value = false;
        message.success(t("question_feedback.saved"));
    }
};

const onRemoveDown = async () => {
    if (await removeFeedback()) popoverOpen.value = false;
};
</script>

<template>
    <div class="question-feedback">
        <button
            type="button"
            ref="upButton"
            class="question-feedback-btn question-feedback-up"
            :class="{ 'is-active': isUp }"
            :aria-pressed="isUp"
            :aria-label="t('question_feedback.good')"
            :title="t('question_feedback.good')"
            :disabled="submitting"
            @click="onUp"
        >
            <LikeFilled v-if="isUp" />
            <LikeOutlined v-else />
        </button>
        <APopover
            :open="popoverOpen"
            trigger="click"
            placement="bottom"
            overlay-class-name="question-feedback-popover"
            @open-change="onPopoverOpenChange"
        >
            <template #content>
                <div class="question-feedback-panel">
                    <div class="question-feedback-reasons">
                        <ACheckableTag
                            v-for="reason in FEEDBACK_REASONS"
                            :key="reason"
                            class="question-feedback-reason"
                            role="checkbox"
                            tabindex="0"
                            :aria-checked="reasons.includes(reason)"
                            :checked="reasons.includes(reason)"
                            @change="(checked: boolean) => toggleReason(reason, checked)"
                            @keydown.enter.space.prevent.stop="
                                toggleReason(reason, !reasons.includes(reason))
                            "
                        >
                            {{ t(`question_feedback.reasons.${reason}`) }}
                        </ACheckableTag>
                    </div>
                    <ATextarea
                        v-model:value="note"
                        :maxlength="NOTE_MAX_LENGTH"
                        :auto-size="{ minRows: 2, maxRows: 5 }"
                        :placeholder="t('question_feedback.note_placeholder')"
                    />
                    <div class="question-feedback-actions">
                        <AButton
                            v-if="isDown"
                            class="question-feedback-remove"
                            :disabled="submitting"
                            @click="onRemoveDown"
                        >
                            {{ t("question_feedback.remove") }}
                        </AButton>
                        <AButton
                            type="primary"
                            class="question-feedback-save"
                            :loading="submitting"
                            @click="onSaveDown"
                        >
                            {{ t("question_feedback.save") }}
                        </AButton>
                    </div>
                </div>
            </template>
            <button
                ref="downButton"
                type="button"
                class="question-feedback-btn question-feedback-down"
                :class="{ 'is-active': isDown }"
                :aria-pressed="isDown"
                :aria-label="t('question_feedback.bad')"
                :title="
                    props.feedback?.isOutdated
                        ? t('question_feedback.outdated')
                        : t('question_feedback.bad')
                "
                :disabled="submitting"
            >
                <DislikeFilled v-if="isDown" />
                <DislikeOutlined v-else />
            </button>
        </APopover>
    </div>
</template>

<style scoped>
.question-feedback {
    display: inline-flex;
    align-items: center;
    gap: 4px;
}

.question-feedback-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-r-md, 10px);
    background: transparent;
    color: var(--c-text-muted);
    font-size: 16px;
    cursor: pointer;
    transition:
        background-color 0.15s,
        color 0.15s;
}

.question-feedback-btn:hover:not(:disabled) {
    background: var(--c-surface-subtle);
    color: var(--c-text);
}

.question-feedback-btn:focus-visible {
    outline: 2px solid var(--c-focus-ring);
    outline-offset: 1px;
}

.question-feedback-btn:disabled {
    cursor: not-allowed;
    opacity: 0.6;
}

.question-feedback-up.is-active {
    color: var(--main-color);
    background: color-mix(in srgb, var(--main-color) 14%, var(--c-surface));
}

.question-feedback-down.is-active {
    color: var(--c-danger-text);
    background: color-mix(in srgb, var(--c-danger) 14%, var(--c-surface));
}

.question-feedback-panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 320px;
    max-width: min(320px, calc(100vw - 32px));
}

.question-feedback-reasons {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.question-feedback-reasons :deep(.ant-tag-checkable) {
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    margin: 0;
    padding: 4px 12px;
    border: 1px solid var(--c-border-strong);
    border-radius: 999px;
}

.question-feedback-reasons :deep(.ant-tag-checkable:focus-visible) {
    outline: 2px solid var(--c-focus-ring);
    outline-offset: 1px;
}

.question-feedback-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
}
</style>
