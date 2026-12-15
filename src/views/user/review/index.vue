<script setup lang="ts">
import {
    computed,
    h,
    nextTick,
    onBeforeUnmount,
    onMounted,
    reactive,
    ref,
    toRaw,
    watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";

import ApiReview from "@/api/ApiReview";
import ApiQuestionSet from "@/api/ApiQuestionSet";
import ERROR from "@/constants/errors";
import QUESTION_TYPE from "@/constants/questionTypes";
import Validator from "@/services/Validator";
import { mergeQuestionMedia } from "@/services/QuestionMediaService";
import { ReviewQueue, newClientReviewId } from "@/services/ReviewQueueService";
import type { ReviewFlagAction, ReviewRating, ReviewScope } from "@/models/request/review/review";
import type { ReviewCard, ReviewCardState, ReviewSession } from "@/models/response/review/review";

import RichContent from "@/shared/components/Common/RichContent.vue";
import QuestionMediaView from "@/shared/components/Media/QuestionMediaView.vue";
import ReviewAnswerInput from "@/shared/components/Review/ReviewAnswerInput.vue";
import ReviewFlipCard from "@/shared/components/Review/ReviewFlipCard.vue";
import QuestionFeedback from "@/shared/components/Questions/QuestionFeedback.vue";
import { useQuestionFeedback } from "@/shared/composables/useQuestionFeedback";
import { shouldIgnoreReviewKey } from "@/services/ReviewKeyService";
import FlashcardAutoplayToggle from "@/shared/components/Flashcard/FlashcardAutoplayToggle.vue";
import { useFlashcardAutoplay } from "@/shared/composables/useFlashcardAutoplay";
import ReviewRatingBar, {
    ratingsForMode,
    type ReviewRatingMode,
} from "@/shared/components/Review/ReviewRatingBar.vue";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();

const MAX_DURATION_MS = 3_600_000;
const SCOPES: ReviewScope[] = ["Set", "Folder", "Due"];

const scope = computed<ReviewScope | null>(() => {
    const value = route.query.scope?.toString() ?? "";
    return (SCOPES as string[]).includes(value) ? (value as ReviewScope) : null;
});
const scopeId = computed(() => route.query.id?.toString() ?? "");

const loading = ref(true);
const done = ref(false);
const session = ref<Pick<ReviewSession, "dayEndUtc" | "title"> | null>(null);

// hàng đợi là lớp thuần (không reactive): mỗi lần đổi thẻ thì chép current/remaining sang ref
let queue = new ReviewQueue([]);
const current = ref<ReviewCard | null>(null);
const remaining = ref({ new: 0, learning: 0, review: 0 });
// mọi câu đã tải (để làm mới media khi presigned URL hết hạn)
const loadedQuestions: ReviewCard["question"][] = [];

// trạng thái của lượt hiện thẻ đang xem
const showing = reactive({
    key: 0,
    clientReviewId: "",
    shownAt: 0,
    revealed: false,
    submitted: false,
    correct: false,
    skipped: false,
});
const answering = ref(false);
const answerFailed = ref(false);

const stats = reactive({ reviewed: 0, again: 0 });

const answerInput = ref<InstanceType<typeof ReviewAnswerInput> | null>(null);

const { byId: feedbackById, load: loadFeedback, set: setFeedback } = useQuestionFeedback();

const title = computed(() =>
    scope.value === "Due" ? t("review.scope.due") : (session.value?.title ?? ""),
);
const scopeLabel = computed(() => {
    if (scope.value === "Set") return t("review.scope.set");
    if (scope.value === "Folder") return t("review.scope.folder");
    return "";
});

const isFlashcard = computed(
    () => current.value?.question.originalType === QUESTION_TYPE.LANGUAGE_FLASHCARD,
);

// công tắc tự phát âm hiện từ thẻ từ vựng đầu tiên và giữ nguyên chỗ cho tới hết phiên
const sawFlashcard = ref(false);
watch(isFlashcard, (value) => {
    if (value) sawFlashcard.value = true;
});

useFlashcardAutoplay(() =>
    isFlashcard.value && current.value
        ? {
              key: `review-${showing.key}`,
              front: current.value.question.questionText,
              card: current.value.question.questionData?.flashcard,
          }
        : null,
);

const ratingMode = computed<ReviewRatingMode | null>(() => {
    if (!current.value) return null;
    if (isFlashcard.value) return showing.revealed ? "flashcard" : null;
    if (!showing.submitted) return null;
    return showing.correct ? "correct" : "wrong";
});

const resultText = computed(() => {
    if (showing.skipped) return t("review.result.skipped");
    return showing.correct ? t("review.result.correct") : t("review.result.wrong");
});

//#region hàng đợi
const syncQueue = () => {
    current.value = queue.current();
    remaining.value = queue.remaining;
};

// bắt đầu một lượt hiện thẻ: id chấm mới, tính giờ lại từ đầu
const showCurrent = () => {
    syncQueue();
    showing.key++;
    showing.clientReviewId = newClientReviewId();
    showing.shownAt = Date.now();
    showing.revealed = false;
    showing.submitted = false;
    showing.correct = false;
    showing.skipped = false;
    answerFailed.value = false;
    done.value = !current.value;
    if (current.value) nextTick(() => window.scrollTo({ top: 0 }));
};

const trackCards = (cards: ReviewCard[]) => {
    cards.forEach((card) => loadedQuestions.push(card.question));
    // đánh giá chất lượng: nạp một lần cho cả lô thẻ (không chặn việc ôn)
    void loadFeedback(cards.map((card) => card.question.id));
};

const fetchSession = async (): Promise<ReviewSession | null> => {
    const result = await ApiReview.getSession(scope.value!, scopeId.value || undefined);
    if (!result?.data?.success) return null;
    return result.data.data as ReviewSession;
};

const handleLoadError = (error: any) => {
    const errorKeys = Object.keys(error?.response?.data?.errors ?? {});
    if (errorKeys.includes(ERROR.PLAN_REQUIRE_PLAN)) {
        router.back();
    } else if (
        errorKeys.includes(ERROR.QUESTION_SET_NOT_FOUND) ||
        errorKeys.includes(ERROR.FOLDER_NOT_FOUND)
    ) {
        router.replace({ name: "404" });
    } else {
        // toast lỗi đã hiện ở interceptor -> về thư viện
        router.replace({ name: "User_Library" });
    }
};

const loadSession = async () => {
    if (!scope.value || (scope.value !== "Due" && !Validator.isValidGuid(scopeId.value))) {
        router.replace({ name: "404" });
        return;
    }
    loading.value = true;
    try {
        const data = await fetchSession();
        if (!data) {
            router.replace({ name: "404" });
            return;
        }
        session.value = { dayEndUtc: data.dayEndUtc, title: data.title };
        trackCards(data.cards);
        queue = new ReviewQueue(data.cards);
        showCurrent();
    } catch (error: any) {
        handleLoadError(error);
    } finally {
        loading.value = false;
    }
};

// thẻ server đã từ chối chấm (vd: câu bị xoá / thành nháp): không đưa lại vào phiên khi tải thêm
const rejectedIds = new Set<string>();

// đang tải lại phiên: hoàn tác trong lúc này chỉ đưa thẻ về đầu hàng đợi, để refill hiện nó
let refilling = false;
// hết thẻ: tải lại phiên một lần (có thể còn thẻ mới / thẻ ôn ngoài lô vừa tải); vẫn rỗng -> màn hình xong
const refillQueue = async () => {
    refilling = true;
    try {
        const data = await fetchSession();
        if (data) {
            session.value = { dayEndUtc: data.dayEndUtc, title: data.title };
            const cards = data.cards.filter((c) => !rejectedIds.has(c.question.id));
            trackCards(cards);
            queue.append(cards);
        }
    } catch (error: any) {
        const errorKeys = Object.keys(error?.response?.data?.errors ?? {});
        if (errorKeys.includes(ERROR.PLAN_REQUIRE_PLAN)) {
            router.back();
            return;
        }
        // lỗi khác: coi như hết phần hôm nay
    } finally {
        refilling = false;
    }
    // lấy thẻ kế tiếp (kể cả thẻ vừa được hoàn tác trong lúc tải)
    if (!queue.current()) queue.next();
    showCurrent();
};
//#endregion

//#region leech
const notifyLeech = (state: ReviewCardState) => {
    if (state.leechAlert != null) {
        const text = t("review.leech_alert", { n: state.leechAlert });
        message.warning(state.suspended ? `${text} ${t("review.leech_suspended")}` : text, 5);
    } else if (state.suspended) {
        message.warning(t("review.flags.suspended"), 5);
    }
};
//#endregion

//#region hoãn / tạm ngưng
type CardFlagAction = Extract<ReviewFlagAction, "Bury" | "Suspend">;
const UNDO_ACTION: Record<CardFlagAction, ReviewFlagAction> = {
    Bury: "Unbury",
    Suspend: "Unsuspend",
};
const FLAG_DONE_KEY: Record<CardFlagAction, string> = {
    Bury: "review.flags.buried",
    Suspend: "review.flags.suspended",
};
const UNDO_TOAST_SECONDS = 6;

const flagging = ref(false);

// đi tiếp sau khi thẻ hiện tại bị bỏ khỏi hàng đợi
const advance = async () => {
    if (queue.next()) showCurrent();
    else await refillQueue();
};

// hoàn tác: gọi thao tác ngược, thành công thì đưa thẻ lên đầu hàng đợi
const undoFlag = async (action: CardFlagAction, card: ReviewCard, toastKey: string) => {
    try {
        const result = await ApiReview.updateFlags({
            questionIds: [card.question.id],
            action: UNDO_ACTION[action],
        });
        if (!result?.data?.success) return;
        message.destroy(toastKey);
        queue.restore(card);
        if (refilling) return; // refillQueue sẽ lấy thẻ vừa khôi phục từ đầu hàng đợi
        if (queue.current()) syncQueue();
        else if (queue.next()) showCurrent(); // đang ở màn hình "xong": thẻ vừa hoàn tác hiện lại
    } catch {
        // lỗi đã được thông báo ở interceptor; thông báo giữ nguyên để bấm lại
    }
};

const showFlagToast = (action: CardFlagAction, card: ReviewCard) => {
    const key = `review-flag-${card.question.id}`;
    message.success({
        key,
        duration: UNDO_TOAST_SECONDS,
        content: () =>
            h("span", [
                t(FLAG_DONE_KEY[action]),
                " · ",
                h(
                    "a",
                    {
                        style: {
                            color: "var(--c-primary-text)",
                            fontWeight: 600,
                            cursor: "pointer",
                        },
                        role: "button",
                        tabindex: 0,
                        onClick: () => undoFlag(action, card, key),
                        onKeydown: (event: KeyboardEvent) => {
                            if (event.key !== "Enter" && event.key !== " ") return;
                            event.preventDefault();
                            event.stopPropagation();
                            undoFlag(action, card, key);
                        },
                    },
                    t("review.flags.undo"),
                ),
            ]),
    });
};

const onFlag = async (action: CardFlagAction) => {
    const card = current.value;
    if (!card || flagging.value || answering.value) return;
    // nút vừa bấm bỏ focus để Space/Enter sau đó thuộc về phím tắt của trang
    (document.activeElement as HTMLElement | null)?.blur?.();
    flagging.value = true;
    try {
        const result = await ApiReview.updateFlags({ questionIds: [card.question.id], action });
        if (!result?.data?.success) return;
        const dropped = queue.drop(card.question.id) ?? toRaw(card);
        showFlagToast(action, dropped);
        await advance();
    } catch {
        // lỗi đã được thông báo ở interceptor: giữ nguyên thẻ
    } finally {
        flagging.value = false;
    }
};
//#endregion

//#region trả lời
const onReveal = () => {
    if (!current.value || showing.revealed) return;
    showing.revealed = true;
};

const onCheck = () => {
    if (!current.value || showing.submitted || !answerInput.value) return;
    showing.correct = answerInput.value.check();
    showing.skipped = false;
    showing.submitted = true;
};

const onDontKnow = () => {
    if (!current.value || showing.submitted || !answerInput.value) return;
    answerInput.value.reveal();
    showing.correct = false;
    showing.skipped = true;
    showing.submitted = true;
};

const onRate = async (rating: ReviewRating) => {
    const card = current.value;
    if (!card || answering.value || flagging.value || !ratingMode.value) return;
    if (!ratingsForMode(ratingMode.value).includes(rating)) return;

    answering.value = true;
    answerFailed.value = false;
    try {
        const result = await ApiReview.answer({
            questionId: card.question.id,
            rating,
            clientReviewId: showing.clientReviewId,
            durationMs: Math.min(Math.max(0, Date.now() - showing.shownAt), MAX_DURATION_MS),
        });
        if (!result?.data?.success) {
            answerFailed.value = true;
            return;
        }
        const state = result.data.data as ReviewCardState;

        stats.reviewed++;
        if (rating === 1) stats.again++;

        notifyLeech(state);

        const due = new Date(state.due);
        const isLearning = state.state === "Learning" || state.state === "Relearning";
        if (state.suspended) {
            // thẻ vừa bị tạm ngưng (leech): không để nó quay lại sau khi học lại
            queue.drop(card.question.id);
        } else if (isLearning && session.value && due < new Date(session.value.dayEndUtc)) {
            queue.requeue(
                { ...toRaw(card), state: state.state, due: state.due, preview: state.preview },
                due,
                new Date(),
            );
        }

        if (queue.next()) showCurrent();
        else await refillQueue();
    } catch (error: any) {
        const errorKeys = Object.keys(error?.response?.data?.errors ?? {});
        if (errorKeys.includes(ERROR.PLAN_REQUIRE_PLAN)) {
            router.back();
            return;
        }
        const status: number | undefined = error?.response?.status;
        if (status && status >= 400 && status < 500) {
            // server từ chối thẻ này (vd: câu đã bị xoá): bỏ qua, sang thẻ kế tiếp
            rejectedIds.add(card.question.id);
            if (queue.next()) showCurrent();
            else await refillQueue();
            return;
        }
        // lỗi mạng / server: giữ thẻ, mở khoá nút để bấm lại (cùng clientReviewId)
        answerFailed.value = true;
    } finally {
        answering.value = false;
    }
};
//#endregion

//#region media
// presigned URL của media hết hạn -> lấy URL mới theo bộ câu hỏi của thẻ đang hiện
const reloadQuestionMedia = async () => {
    const card = current.value;
    if (!card) return;
    try {
        const result = await ApiQuestionSet.GetQuestionById(card.questionSetId);
        if (result?.data?.success) {
            // bản reactive của thẻ đang hiện đứng đầu để giao diện cập nhật ngay
            mergeQuestionMedia([card.question, ...loadedQuestions], result.data.data);
        }
    } catch (error) {
        console.log("ERROR: reload question media", error);
    }
};
//#endregion

//#region phím tắt
const isEditable = (target: EventTarget | null) => {
    const el = target as HTMLElement | null;
    if (!el) return false;
    if (el.isContentEditable) return true;
    if (el.tagName === "TEXTAREA") return true;
    if (el.tagName === "INPUT") {
        const type = (el as HTMLInputElement).type;
        return !["checkbox", "radio", "button", "submit"].includes(type);
    }
    return false;
};

// Space / Enter = bước chính (hiện đáp án, kiểm tra, "Được" hoặc "Tiếp"); 1–4 = các mức đang hiện
const onPrimaryAction = () => {
    if (!current.value) return;
    const mode = ratingMode.value;
    if (mode === "flashcard" || mode === "correct") onRate(3);
    else if (mode === "wrong") onRate(1);
    else if (isFlashcard.value) onReveal();
    else onCheck();
};

const onKeydown = (event: KeyboardEvent) => {
    if (loading.value || done.value || !current.value) return;
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    // popover đánh giá: mọi phím là của popover; nút 👍/👎: Enter/Space để nút tự kích hoạt, 1–4 vẫn chấm thẻ
    if (shouldIgnoreReviewKey(event)) return;
    const editable = isEditable(event.target);

    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        onPrimaryAction();
        return;
    }
    if (editable) return; // đang gõ đáp án: Space và số là chữ bình thường

    if (event.key === " " || event.code === "Space") {
        event.preventDefault();
        onPrimaryAction();
        return;
    }
    if (event.key === "-") {
        event.preventDefault();
        onFlag("Bury");
        return;
    }
    if (event.key === "@") {
        event.preventDefault();
        onFlag("Suspend");
        return;
    }
    if (["1", "2", "3", "4"].includes(event.key) && ratingMode.value) {
        const rating = Number(event.key) as ReviewRating;
        if (ratingsForMode(ratingMode.value).includes(rating)) {
            event.preventDefault();
            onRate(rating);
        }
    }
};
//#endregion

const onGoBack = () => {
    if (window.history.state?.back) router.back();
    else router.push({ name: "User_Library" });
};

onMounted(async () => {
    window.addEventListener("keydown", onKeydown);
    await loadSession();
});

onBeforeUnmount(() => {
    window.removeEventListener("keydown", onKeydown);
});
</script>

<template>
    <div class="page-container review-page">
        <div class="title-container review-title-bar">
            <div class="review-title-left">
                <button type="button" class="review-back-btn" @click="onGoBack">
                    <i class="bx bx-chevron-left"></i>
                </button>
                <div class="review-title-text">
                    <span v-if="scopeLabel" class="review-scope-label">{{ scopeLabel }}</span>
                    <span class="review-title">{{ title }}</span>
                </div>
            </div>
            <div v-if="!loading && !done" class="review-remaining">
                <FlashcardAutoplayToggle v-if="sawFlashcard" />
                <span class="review-count review-count-new">
                    {{ $t("review.remaining.new") }} <b>{{ remaining.new }}</b>
                </span>
                <span class="review-count review-count-learning">
                    {{ $t("review.remaining.learning") }} <b>{{ remaining.learning }}</b>
                </span>
                <span class="review-count review-count-review">
                    {{ $t("review.remaining.review") }} <b>{{ remaining.review }}</b>
                </span>
            </div>
        </div>

        <div class="review-content">
            <template v-if="loading">
                <a-skeleton active />
                <a-skeleton active />
            </template>

            <div v-else-if="done" class="review-done">
                <i class="bx bx-check-circle review-done-icon"></i>
                <div class="review-done-title">
                    {{ stats.reviewed > 0 ? $t("review.done.title") : $t("review.done.empty") }}
                </div>
                <div v-if="stats.reviewed > 0" class="review-done-stats">
                    <span>{{ $t("review.done.reviewed", { n: stats.reviewed }) }}</span>
                    <span>{{ $t("review.done.again", { n: stats.again }) }}</span>
                </div>
                <div v-if="remaining.learning > 0" class="review-done-note">
                    {{ $t("review.done.learning_later") }}
                </div>
                <a-button type="primary" class="main-color-btn review-done-btn" @click="onGoBack">
                    {{ $t("review.buttons.back") }}
                </a-button>
            </div>

            <template v-else-if="current">
                <!-- thẻ từ vựng: mặt trước -> hiện đáp án -> chấm 4 mức -->
                <ReviewFlipCard
                    v-if="isFlashcard"
                    :key="`flip-${showing.key}`"
                    :card="current"
                    :revealed="showing.revealed"
                >
                    <QuestionMediaView
                        :media="current.question.media"
                        @reload="reloadQuestionMedia"
                    />
                </ReviewFlipCard>

                <!-- loại khác: trả lời -> kiểm tra -> đúng/sai + giải thích -> chấm -->
                <div v-else class="review-question-card">
                    <RichContent
                        class="review-question html"
                        :content="current.question.questionText"
                        :format="current.question.textFormat"
                    />
                    <QuestionMediaView
                        :media="current.question.media"
                        @reload="reloadQuestionMedia"
                    />
                    <div
                        v-if="showing.submitted"
                        :class="[
                            'review-result',
                            showing.correct ? 'result-correct' : 'result-incorrect',
                            showing.skipped ? 'result-skipped' : '',
                        ]"
                    >
                        {{ resultText }}
                    </div>
                    <ReviewAnswerInput
                        ref="answerInput"
                        :key="`answer-${showing.key}`"
                        :question="current.question"
                        :submitted="showing.submitted"
                    />
                    <div
                        v-if="showing.submitted && current.question.explainText"
                        class="review-explain"
                    >
                        <div class="review-explain-title">{{ $t("review.explanation") }}</div>
                        <RichContent
                            class="html"
                            :content="current.question.explainText"
                            :format="current.question.textFormat"
                        />
                    </div>
                </div>

                <div class="review-footer">
                    <div v-if="answerFailed" class="review-answer-failed">
                        {{ $t("review.answer_failed") }}
                    </div>

                    <div class="review-tools">
                        <QuestionFeedback
                            v-if="ratingMode"
                            :key="`feedback-${showing.key}`"
                            class="review-feedback"
                            :question-id="current.question.id"
                            :feedback="feedbackById[current.question.id] ?? null"
                            @change="(value) => setFeedback(current!.question.id, value)"
                        />
                        <button
                            type="button"
                            class="review-tool-btn"
                            :disabled="flagging || answering"
                            @click="onFlag('Bury')"
                        >
                            <i class="bx bx-alarm-snooze"></i>
                            {{ $t("review.buttons.bury") }}
                        </button>
                        <button
                            type="button"
                            class="review-tool-btn"
                            :disabled="flagging || answering"
                            @click="onFlag('Suspend')"
                        >
                            <i class="bx bx-block"></i>
                            {{ $t("review.buttons.suspend") }}
                        </button>
                    </div>

                    <ReviewRatingBar
                        v-if="ratingMode"
                        :preview="current.preview"
                        :mode="ratingMode"
                        :disabled="answering || flagging"
                        @rate="onRate"
                    />
                    <a-button
                        v-else-if="isFlashcard"
                        type="primary"
                        class="main-color-btn review-main-btn"
                        @click="onReveal"
                    >
                        {{ $t("review.buttons.show_answer") }}
                    </a-button>
                    <div v-else class="review-actions">
                        <button type="button" class="review-ghost-btn" @click="onDontKnow">
                            {{ $t("review.buttons.dont_know") }}
                        </button>
                        <a-button
                            type="primary"
                            class="main-color-btn review-main-btn"
                            @click="onCheck"
                        >
                            {{ $t("review.buttons.check") }}
                        </a-button>
                    </div>

                    <div class="review-shortcuts">{{ $t("review.shortcuts_hint") }}</div>
                </div>
            </template>
        </div>
    </div>
</template>

<style scoped>
.review-page {
    min-height: 100vh;
}

.review-title-bar {
    position: sticky;
    top: 0;
    z-index: 5;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
}

.review-title-left {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
}

.review-back-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 1px solid var(--content-item-border-color);
    border-radius: var(--ui-r-md);
    background-color: var(--c-surface);
    color: var(--c-text);
    cursor: pointer;
}

.review-back-btn:hover {
    border-color: var(--main-color);
    color: var(--c-primary-text);
}

.review-back-btn i {
    font-size: 24px;
}

.review-title-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
}

.review-scope-label {
    font-size: 12px;
    font-weight: 500;
    color: var(--c-text-muted);
}

.review-title {
    font-size: 22px;
    font-weight: 700;
    color: var(--c-text);
    overflow-wrap: anywhere;
}

.review-remaining {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.review-count {
    padding: 4px 12px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 500;
    background-color: var(--c-surface-subtle);
    color: var(--c-text-muted);
}

.review-count b {
    margin-left: 4px;
    font-weight: 700;
    color: var(--c-text);
}

.review-count-new b {
    color: var(--c-primary-text);
}

.review-count-learning b {
    color: var(--c-danger-text);
}

.review-count-review b {
    color: var(--c-success-text);
}

.review-content {
    width: min(760px, 100%);
    margin: 16px auto;
    padding: 0 16px 32px;
}

.review-question-card {
    padding: 24px;
    border: 1px solid var(--content-item-border-color);
    border-radius: var(--ui-r-xl);
    background-color: var(--c-surface);
}

.review-question {
    margin-bottom: 20px;
    font-size: 18px;
    font-weight: 500;
    line-height: 1.5;
}

.review-result {
    width: fit-content;
    margin: 12px 0 4px;
    padding: 4px 12px;
    border-radius: 999px;
    font-size: 14px;
    font-weight: 600;
}

.review-result.result-correct {
    background-color: color-mix(in srgb, var(--c-success) 16%, var(--c-surface));
    color: var(--c-success-text);
}

.review-result.result-incorrect {
    background-color: color-mix(in srgb, var(--c-danger) 16%, var(--c-surface));
    color: var(--c-danger-text);
}

.review-result.result-skipped {
    background-color: color-mix(in srgb, var(--c-warning) 16%, var(--c-surface));
    color: var(--c-warning-text);
}

.review-explain {
    margin-top: 16px;
    padding: 12px 14px;
    border: 1px solid var(--content-item-border-color);
    border-radius: var(--ui-r-md);
    background-color: var(--c-surface-subtle);
}

.review-explain-title {
    margin-bottom: 6px;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--c-text-muted);
}

.review-footer {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    margin-top: 20px;
}

.review-tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px 12px;
}

.review-tool-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 12px;
    border: 1px solid var(--content-item-border-color);
    border-radius: 999px;
    background-color: var(--c-surface);
    color: var(--c-text-muted);
    font-size: 13px;
    cursor: pointer;
}

.review-tool-btn:hover:not(:disabled) {
    border-color: var(--main-color);
    color: var(--c-primary-text);
}

.review-tool-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.review-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 12px;
}

.review-main-btn {
    min-width: 160px;
    height: 44px;
    border-radius: var(--ui-r-md);
    font-size: 14px;
    font-weight: 600;
}

.review-ghost-btn {
    height: 44px;
    padding: 0 16px;
    border: 0;
    border-radius: var(--ui-r-md);
    background-color: transparent;
    color: var(--c-primary-text);
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
}

.review-ghost-btn:hover {
    background-color: color-mix(in srgb, var(--main-color) 14%, var(--c-surface));
}

.review-answer-failed {
    font-size: 13px;
    color: var(--c-danger-text);
}

.review-shortcuts {
    font-size: 12px;
    color: var(--c-text-muted);
}

.review-done {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 40px 24px;
    border: 1px solid var(--content-item-border-color);
    border-radius: var(--ui-r-xl);
    background-color: var(--c-surface);
    text-align: center;
}

.review-done-icon {
    font-size: 56px;
    color: var(--c-success-text);
}

.review-done-title {
    font-size: 22px;
    font-weight: 700;
    color: var(--c-text);
}

.review-done-stats {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px 20px;
    font-size: 15px;
    color: var(--c-text-muted);
}

.review-done-note {
    font-size: 13px;
    color: var(--c-text-muted);
}

.review-done-btn {
    min-width: 160px;
    height: 44px;
    margin-top: 8px;
    border-radius: var(--ui-r-md);
}

@media (max-width: 576px) {
    .review-question-card {
        padding: 16px;
    }

    .review-title {
        font-size: 18px;
    }
}
</style>
