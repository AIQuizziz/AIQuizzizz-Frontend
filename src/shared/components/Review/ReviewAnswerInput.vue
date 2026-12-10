<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { VueDraggable } from "vue-draggable-plus";
import { HolderOutlined } from "@ant-design/icons-vue";
import QUESTION_TYPE from "@/constants/questionTypes";
import type { ResponseQuestion } from "@/models/response/question";
import RichContent from "@/shared/components/Common/RichContent.vue";
import TextArea from "@/shared/components/Common/TextArea.vue";
import {
    checkMatching,
    checkMultipleChoice,
    checkOrdering,
    checkShortText,
} from "@/services/AnswerCheckService";

/**
 * Ô trả lời của trang ôn cho 4 loại câu (trắc nghiệm, ghép đôi, sắp xếp, điền ngắn), giao diện chép từ trang Learn.
 * Trang ôn gắn :key theo từng lượt hiện thẻ nên trạng thái trả lời tự làm mới. Chấm bằng AnswerCheckService:
 * cha gọi check() (trả về đúng/sai) hoặc reveal() (điền sẵn đáp án đúng khi bấm "Không biết"), rồi bật `submitted`.
 */
interface OptionItem {
    id: string;
    text: string;
}

interface OrderingItem extends OptionItem {
    correctOrder: number;
}

const props = defineProps<{ question: ResponseQuestion; submitted: boolean }>();

const { t } = useI18n();

const root = ref<HTMLElement | null>(null);

const data = computed(() => props.question.questionData);

const multipleChoiceAnswer = ref<string[]>([]);
const matchingLeft = ref<OptionItem[]>([...(data.value.matching?.leftItems ?? [])]);
const matchingRight = ref<OptionItem[]>([...(data.value.matching?.rightItems ?? [])]);
const orderingAnswer = ref<OrderingItem[]>([...(data.value.ordering ?? [])]);
const shortTextAnswer = ref("");
const shortTextCorrect = ref(false);

const isOptionExceed = computed(() =>
    (data.value.multipleChoice ?? []).some((x) => x.text.length >= 100),
);

const instruction = computed(() => {
    switch (props.question.type) {
        case QUESTION_TYPE.MULTIPLE_CHOICE:
            return t("learn_QS.instructions.multiple_choice", {
                number: (data.value.multipleChoice ?? []).filter((x) => x.isAnswer).length,
            });
        case QUESTION_TYPE.ORDERING:
            return t("learn_QS.instructions.ordering");
        case QUESTION_TYPE.MATCHING:
            return t("learn_QS.instructions.matching");
        case QUESTION_TYPE.SHORT_TEXT:
            return t("learn_QS.instructions.short_text");
        default:
            return "";
    }
});

const check = (): boolean => {
    switch (props.question.type) {
        case QUESTION_TYPE.MULTIPLE_CHOICE:
            return checkMultipleChoice(props.question, multipleChoiceAnswer.value);
        case QUESTION_TYPE.ORDERING:
            return checkOrdering(orderingAnswer.value);
        case QUESTION_TYPE.MATCHING:
            return checkMatching(
                props.question,
                matchingLeft.value.map((x) => x.id),
                matchingRight.value.map((x) => x.id),
            );
        case QUESTION_TYPE.SHORT_TEXT:
            shortTextCorrect.value = checkShortText(props.question, shortTextAnswer.value);
            return shortTextCorrect.value;
        default:
            return false;
    }
};

/** "Không biết": điền sẵn đáp án đúng để người học xem (như onSkipQuestion của trang Learn). */
const reveal = () => {
    switch (props.question.type) {
        case QUESTION_TYPE.MULTIPLE_CHOICE:
            multipleChoiceAnswer.value = (data.value.multipleChoice ?? [])
                .filter((x) => x.isAnswer)
                .map((x) => x.id);
            break;
        case QUESTION_TYPE.MATCHING: {
            const matching = data.value.matching;
            const left = matching?.leftItems ?? [];
            const right = matching?.rightItems ?? [];
            const pairs = (matching?.matches ?? [])
                .map((m) => ({
                    left: left.find((x) => x.id === m.leftId),
                    right: right.find((x) => x.id === m.rightId),
                }))
                .filter((p): p is { left: OptionItem; right: OptionItem } => !!p.left && !!p.right);
            matchingLeft.value = pairs.map((p) => p.left);
            matchingRight.value = pairs.map((p) => p.right);
            syncMatchingHeights();
            break;
        }
        case QUESTION_TYPE.ORDERING:
            orderingAnswer.value = [...orderingAnswer.value].sort(
                (a, b) => a.correctOrder - b.correctOrder,
            );
            break;
        case QUESTION_TYPE.SHORT_TEXT:
            shortTextAnswer.value = data.value.shortText;
            shortTextCorrect.value = true;
            break;
    }
};

defineExpose({ check, reveal });

const multipleChoiceClass = (option: { id: string; isAnswer: boolean }) => {
    if (!props.submitted) return "";
    if (option.isAnswer) return "answer-correct";
    if (multipleChoiceAnswer.value.includes(option.id)) return "answer-incorrect";
    return "";
};

const isMatchingCorrect = (id: string) => {
    const matching = data.value.matching;
    if (!matching) return false;
    const isLeft = matching.leftItems.some((x) => x.id === id);
    const match = matching.matches.find((x) => (isLeft ? x.leftId === id : x.rightId === id));
    const index = isLeft
        ? matchingLeft.value.findIndex((x) => x.id === id)
        : matchingRight.value.findIndex((x) => x.id === id);
    if (index === -1 || !match) return false;
    return isLeft
        ? matchingRight.value[index]?.id === match.rightId
        : matchingLeft.value[index]?.id === match.leftId;
};

const matchingClass = (id: string) => {
    if (!props.submitted) return "";
    return isMatchingCorrect(id) ? "answer-correct" : "answer-incorrect";
};

const matchingIconClass = (id: string) => {
    const result = matchingClass(id);
    return result ? `${result}-icon` : "";
};

const dragOptions = {
    scroll: true,
    scrollSensitivity: 100,
    scrollSpeed: 100,
    scrollTarget: document.scrollingElement,
};

// cột trái / phải của câu ghép đôi cao bằng nhau từng hàng
function syncMatchingHeights() {
    nextTick(() => {
        requestAnimationFrame(() => {
            const el = root.value;
            if (!el) return;
            const leftItems = el.querySelectorAll<HTMLElement>(
                ".matching-option-container.left .answer-option-matching",
            );
            const rightItems = el.querySelectorAll<HTMLElement>(
                ".matching-option-container.right .answer-option-matching",
            );
            const count = Math.min(leftItems.length, rightItems.length);
            for (let i = 0; i < count; i++) {
                const left = leftItems[i];
                const right = rightItems[i];
                left.style.height = "auto";
                right.style.height = "auto";
                const maxHeight = Math.max(left.offsetHeight, right.offsetHeight);
                left.style.height = `${maxHeight}px`;
                right.style.height = `${maxHeight}px`;
            }
        });
    });
}

onMounted(() => {
    syncMatchingHeights();
    window.addEventListener("resize", syncMatchingHeights);
});

onBeforeUnmount(() => {
    window.removeEventListener("resize", syncMatchingHeights);
});
</script>

<template>
    <div ref="root" class="review-answer-input">
        <div class="answer-section-ins">{{ instruction }}</div>

        <template v-if="question.type === QUESTION_TYPE.MULTIPLE_CHOICE">
            <a-checkbox-group
                v-model:value="multipleChoiceAnswer"
                :class="['answer-option-container multiplechoice', isOptionExceed ? 'column' : '']"
            >
                <a-checkbox
                    v-for="option in data.multipleChoice ?? []"
                    :key="option.id"
                    :value="option.id"
                    :disabled="submitted"
                    :class="[
                        'answer-option answer-option-multiplechoice',
                        multipleChoiceClass(option),
                    ]"
                >
                    <div class="answer-option-content">
                        <RichContent :content="option.text" :format="question.textFormat" inline />
                    </div>
                    <i
                        v-if="multipleChoiceClass(option) === 'answer-correct'"
                        class="bx bx-check answer-icon"
                    ></i>
                    <i
                        v-if="multipleChoiceClass(option) === 'answer-incorrect'"
                        class="bx bx-x answer-icon"
                    ></i>
                </a-checkbox>
            </a-checkbox-group>
        </template>

        <template v-if="question.type === QUESTION_TYPE.MATCHING">
            <div class="answer-option-container matching">
                <div class="matching-option-container left">
                    <VueDraggable
                        v-model="matchingLeft"
                        :disabled="submitted"
                        :options="dragOptions"
                        @end="syncMatchingHeights"
                    >
                        <div
                            v-for="option in matchingLeft"
                            :key="option.id"
                            class="d-flex align-items-center"
                        >
                            <div
                                :class="[
                                    'answer-option answer-option-matching',
                                    matchingClass(option.id),
                                ]"
                            >
                                <div class="answer-option-order">
                                    <HolderOutlined />
                                </div>
                                <div class="answer-option-content">
                                    <RichContent
                                        :content="option.text"
                                        :format="question.textFormat"
                                        inline
                                    />
                                </div>
                            </div>
                            <i
                                :class="[
                                    'bx bxs-label matching-icon',
                                    matchingIconClass(option.id),
                                ]"
                            ></i>
                        </div>
                    </VueDraggable>
                </div>
                <div class="matching-option-container right">
                    <VueDraggable
                        v-model="matchingRight"
                        :disabled="submitted"
                        :options="dragOptions"
                        @end="syncMatchingHeights"
                    >
                        <div
                            v-for="option in matchingRight"
                            :key="option.id"
                            class="d-flex align-items-center"
                        >
                            <i
                                :class="[
                                    'bx bxs-label matching-icon',
                                    matchingIconClass(option.id),
                                ]"
                            ></i>
                            <div
                                :class="[
                                    'answer-option answer-option-matching',
                                    matchingClass(option.id),
                                ]"
                            >
                                <div class="answer-option-content">
                                    <RichContent
                                        :content="option.text"
                                        :format="question.textFormat"
                                        inline
                                    />
                                </div>
                                <div class="answer-option-order">
                                    <HolderOutlined />
                                </div>
                            </div>
                        </div>
                    </VueDraggable>
                </div>
            </div>
        </template>

        <template v-if="question.type === QUESTION_TYPE.ORDERING">
            <div class="answer-option-container ordering">
                <VueDraggable v-model="orderingAnswer" :disabled="submitted" :options="dragOptions">
                    <div
                        v-for="(option, index) in orderingAnswer"
                        :key="option.id"
                        :class="[
                            'answer-option answer-option-ordering',
                            submitted
                                ? index === option.correctOrder
                                    ? 'answer-correct'
                                    : 'answer-incorrect'
                                : '',
                        ]"
                    >
                        <div class="answer-option-order">
                            <HolderOutlined />
                            {{ index + 1 }}
                        </div>
                        <div class="answer-option-content">
                            <RichContent
                                :content="option.text"
                                :format="question.textFormat"
                                inline
                            />
                        </div>
                        <div
                            :class="['answer-option-order answer-icon', !submitted ? 'd-none' : '']"
                        >
                            <i class="bx bx-hash answer-icon"></i>
                            {{ option.correctOrder + 1 }}
                        </div>
                    </div>
                </VueDraggable>
            </div>
        </template>

        <template v-if="question.type === QUESTION_TYPE.SHORT_TEXT">
            <div class="answer-option-container">
                <div
                    :class="[
                        'answer-short-text',
                        submitted ? (shortTextCorrect ? 'answer-correct' : 'answer-incorrect') : '',
                    ]"
                >
                    <div class="w-100 d-flex align-items-center">
                        <TextArea
                            v-model="shortTextAnswer"
                            :readonly="submitted"
                            :placeholder="t('review.answer_placeholder')"
                        />
                        <i v-if="submitted && shortTextCorrect" class="bx bx-check answer-icon"></i>
                        <i v-if="submitted && !shortTextCorrect" class="bx bx-x answer-icon"></i>
                    </div>
                    <div v-if="submitted && !shortTextCorrect" class="short-text-correct-answer">
                        {{ t("learn_QS.instructions.short_text_answer") }}
                        <span>
                            <RichContent
                                :content="data.shortText"
                                :format="question.textFormat"
                                inline
                            />
                        </span>
                    </div>
                </div>
            </div>
        </template>
    </div>
</template>

<style scoped>
::v-deep(.answer-correct textarea) {
    border-color: var(--c-success);
}

::v-deep(.answer-incorrect textarea) {
    border-color: var(--c-danger);
}

.answer-section-ins {
    font-size: 13px;
    font-weight: 600;
    color: var(--c-text-muted);
}

.answer-option-container {
    margin-top: 12px;
    border-top: 0;
    border-radius: 0;
}

.answer-option-container.multiplechoice {
    padding-top: 0px;
    gap: 12px;
}

.answer-option {
    min-height: 56px;
    padding: 8px 14px;
    background-color: var(--c-surface);
    border: 1px solid var(--form-item-border-color);
    border-radius: var(--ui-r-md);
    font-size: 15px;
}

.answer-option:hover {
    background-color: var(--c-surface-subtle);
    border-color: var(--main-color);
}

.answer-option.ant-checkbox-wrapper-checked {
    background-color: color-mix(in srgb, var(--main-color) 14%, var(--c-surface));
    border-color: var(--main-color);
}

.answer-option-content {
    margin-left: 10px;
    padding: 4px 0px;
    font-size: 1em;
}

.answer-option.answer-correct,
.answer-option.answer-correct:hover {
    background-color: color-mix(in srgb, var(--c-success) 14%, var(--c-surface));
    border-color: var(--c-success);
}

.answer-option.answer-incorrect,
.answer-option.answer-incorrect:hover {
    background-color: color-mix(in srgb, var(--c-danger) 14%, var(--c-surface));
    border-color: var(--c-danger);
}

.answer-icon {
    font-size: 22px;
}

.answer-correct .answer-icon {
    color: var(--c-success-text);
}

.answer-incorrect .answer-icon {
    color: var(--c-danger-text);
}

.sortable-chosen .answer-option {
    background-color: color-mix(in srgb, var(--main-color) 14%, var(--c-surface));
    border: 1px solid var(--main-color);
}

.answer-option-container.ordering > div {
    width: min(520px, 100%);
}

.answer-option-order {
    font-size: 16px;
}

.answer-option-order i {
    font-size: 22px;
}

.answer-short-text {
    display: flex;
    flex-direction: column;
    align-items: start;
    padding: 12px;
    border: 1px solid transparent;
    border-radius: var(--ui-r-md);
}

.answer-short-text.answer-correct {
    background-color: color-mix(in srgb, var(--c-success) 14%, var(--c-surface));
    border-color: var(--c-success);
}

.answer-short-text.answer-incorrect {
    background-color: color-mix(in srgb, var(--c-danger) 14%, var(--c-surface));
    border-color: var(--c-danger);
}

.short-text-correct-answer {
    margin-top: 10px;
}

.short-text-correct-answer span {
    font-size: 16px;
    font-weight: 600;
    color: var(--c-success-text);
}
</style>
