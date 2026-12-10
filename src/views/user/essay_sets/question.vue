<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { Modal, message } from "ant-design-vue";
import dayjs from "dayjs";

import ApiEssaySet from "@/api/ApiEssaySet";
import type {
    EssayAnswer,
    EssayAnswerPage,
    EssayQuestion,
    EssaySetDetail,
} from "@/models/response/essay_set/essaySet";
import type { MediaMap } from "@/services/EssayContentService";
import {
    ESSAY_MAX_LENGTH,
    isEssayContentEmpty,
    prepareEssayContentForSave,
    toEssayFormat,
    type EssayFormat,
} from "@/services/EssayEditorService";
import { useAuthStore } from "@/stores/AuthStore";
import EssayEditor from "@/shared/components/Essay/EssayEditor.vue";
import RichContent from "@/shared/components/Common/RichContent.vue";

/**
 * Một câu hỏi tự luận: đề, bài của mình (gửi / sửa / xoá, mỗi người một bài),
 * câu trả lời ẩn danh của người khác (20 bài / trang, mới nhất trước).
 */
const PAGE_SIZE = 20;
const STALE_AFTER_MS = 10 * 60 * 1000; // link ảnh có hạn: quay lại tab sau 10 phút thì tải lại
const IMAGE_RETRY_MS = 60 * 1000; // ảnh lỗi tải: tải lại tối đa 1 lần / phút

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const emit = defineEmits(["updateSidebar"]);

const isLoggedIn = computed(() => useAuthStore().checkUser());

const essaySetId = computed(() => String(route.params.id ?? ""));
const questionId = computed(() => String(route.params.questionId ?? ""));

const loading = ref(true);
const notFound = ref(false);
const detail = ref<EssaySetDetail | null>(null);
const answers = ref<EssayAnswerPage | null>(null);
const pageNumber = ref(1);
// ảnh của đề + câu trả lời + ảnh vừa upload
const media = reactive<MediaMap>({});

const questions = computed<EssayQuestion[]>(() =>
    [...(detail.value?.questions ?? [])].sort((a, b) => a.order - b.order),
);
const questionIndex = computed(() => questions.value.findIndex((q) => q.id === questionId.value));
const question = computed(() => questions.value[questionIndex.value] ?? null);
const previousQuestion = computed(() =>
    questionIndex.value > 0 ? questions.value[questionIndex.value - 1] : null,
);
const nextQuestion = computed(() =>
    questionIndex.value >= 0 && questionIndex.value < questions.value.length - 1
        ? questions.value[questionIndex.value + 1]
        : null,
);

const mine = computed<EssayAnswer | null>(() => answers.value?.mine ?? null);
const others = computed<EssayAnswer[]>(() => answers.value?.others.items ?? []);
const othersTotal = computed(() => answers.value?.others.totalCount ?? 0);

let lastLoadedAt = 0;

const loadDetail = async () => {
    const result = await ApiEssaySet.GetDetail(essaySetId.value);
    if (!result?.data?.success) throw new Error("detail");
    detail.value = result.data.data as EssaySetDetail;
    Object.assign(media, detail.value.media ?? {});
};

const loadAnswers = async () => {
    const result = await ApiEssaySet.GetAnswers(essaySetId.value, questionId.value, {
        pageNumber: pageNumber.value,
        pageSize: PAGE_SIZE,
    });
    if (!result?.data?.success) throw new Error("answers");
    const data = result.data.data as EssayAnswerPage;
    answers.value = data;
    Object.assign(media, data.media ?? {});
    // trang hiện tại vượt quá tổng số trang (bài cuối trang vừa bị xoá) -> lùi về trang cuối
    if (data.others.totalCount > 0 && pageNumber.value > data.others.totalPages) {
        pageNumber.value = data.others.totalPages;
        await loadAnswers();
    }
};

const loadAll = async () => {
    loading.value = true;
    try {
        await Promise.all([loadDetail(), loadAnswers()]);
        notFound.value = !question.value;
        lastLoadedAt = Date.now();
    } catch (error) {
        // lỗi có mã đã hiện ở interceptor
        notFound.value = true;
    } finally {
        loading.value = false;
    }
};

const reloadAnswers = async () => {
    try {
        await loadAnswers();
        lastLoadedAt = Date.now();
    } catch (error) {
        // giữ dữ liệu cũ
    }
};

//#region bài của mình
interface Draft {
    content: string;
    format: EssayFormat;
}

const draft = ref<Draft | null>(null);
const editing = ref(false); // true: đang sửa bài đã gửi
const submitting = ref(false);

const newDraft = (): Draft => ({ content: "", format: "Html" });

const ensureNewDraft = () => {
    if (!mine.value && !draft.value) draft.value = newDraft();
};

const errorCodesOf = (error: unknown): string[] =>
    Object.keys(
        (error as { response?: { data?: { errors?: Record<string, unknown> } } })?.response?.data
            ?.errors ?? {},
    );

const submit = async () => {
    if (!draft.value || submitting.value) return;
    const content = prepareEssayContentForSave(draft.value.content, media);
    if (isEssayContentEmpty(content, draft.value.format)) {
        message.error(t("essay_sets.question.content_required"));
        return;
    }
    if (content.length > ESSAY_MAX_LENGTH) {
        message.error(t("essay_sets.detail.content_too_long", { max: ESSAY_MAX_LENGTH }));
        return;
    }

    submitting.value = true;
    const body = { content, format: draft.value.format };
    try {
        const result = editing.value
            ? await ApiEssaySet.UpdateMyAnswer(essaySetId.value, questionId.value, body)
            : await ApiEssaySet.CreateMyAnswer(essaySetId.value, questionId.value, body);
        if (!result?.data?.success) return;
        message.success(
            t(editing.value ? "essay_sets.question.updated" : "essay_sets.question.submitted"),
        );
        draft.value = null;
        editing.value = false;
        await reloadAnswers();
    } catch (error) {
        // đã trả lời ở tab / thiết bị khác: tải lại để hiện bài đã có
        if (errorCodesOf(error).includes("ESSAY_ALREADY_ANSWERED")) {
            draft.value = null;
            editing.value = false;
            await reloadAnswers();
        }
    } finally {
        submitting.value = false;
    }
};

const startEditMine = () => {
    if (!mine.value) return;
    draft.value = { content: mine.value.content, format: toEssayFormat(mine.value.format) };
    editing.value = true;
};

const cancelEdit = () => {
    draft.value = null;
    editing.value = false;
};

const deleteMine = () => {
    Modal.confirm({
        title: t("essay_sets.question.delete_title"),
        content: t("essay_sets.question.delete_content"),
        okText: t("sidebar.buttons.ok"),
        cancelText: t("sidebar.buttons.cancel"),
        okButtonProps: { danger: true },
        centered: true,
        onOk: async () => {
            const result = await ApiEssaySet.DeleteMyAnswer(essaySetId.value, questionId.value);
            if (!result?.data?.success) return;
            message.success(t("message.deleted_successfully"));
            draft.value = null;
            editing.value = false;
            await reloadAnswers();
            ensureNewDraft();
        },
    });
};

const onDraftMedia = (value: MediaMap) => Object.assign(media, value);
//#endregion

//#region trình bày
const formatDate = (value: string | null | undefined) =>
    value ? dayjs(value).format("DD/MM/YYYY HH:mm") : "";

const onPageChange = async (page: number) => {
    pageNumber.value = page;
    await reloadAnswers();
    document.getElementById("essay-others")?.scrollIntoView({ behavior: "smooth", block: "start" });
};

const goToQuestion = (target: EssayQuestion | null) => {
    if (!target) return;
    router.push({
        name: "User_EssaySet_Question",
        params: { id: essaySetId.value, questionId: target.id },
    });
};

const goToLogin = () => {
    useAuthStore().returnURL = route.fullPath;
    router.push({ name: "login" });
};
//#endregion

//#region link ảnh hết hạn
let lastImageRetryAt = 0;
const rootRef = ref<HTMLElement | null>(null);

const onVisibilityChange = () => {
    if (document.visibilityState !== "visible") return;
    if (Date.now() - lastLoadedAt >= STALE_AFTER_MS) void loadAll();
};

// sự kiện error của <img> không nổi bọt: nghe ở pha capture
const onImageError = (event: Event) => {
    if ((event.target as HTMLElement | null)?.tagName !== "IMG") return;
    if (Date.now() - lastImageRetryAt < IMAGE_RETRY_MS) return;
    lastImageRetryAt = Date.now();
    void loadAll();
};
//#endregion

watch(
    () => [essaySetId.value, questionId.value],
    async () => {
        pageNumber.value = 1;
        draft.value = null;
        editing.value = false;
        await loadAll();
        if (isLoggedIn.value) ensureNewDraft();
    },
);

onMounted(async () => {
    emit("updateSidebar", "essay");
    document.addEventListener("visibilitychange", onVisibilityChange);
    rootRef.value?.addEventListener("error", onImageError, true);
    await loadAll();
    if (isLoggedIn.value) ensureNewDraft();
});

onBeforeUnmount(() => {
    document.removeEventListener("visibilitychange", onVisibilityChange);
    rootRef.value?.removeEventListener("error", onImageError, true);
});
</script>

<template>
    <div ref="rootRef" class="page-container">
        <RouterLink
            :to="{ name: 'User_EssaySet_Detail', params: { id: essaySetId } }"
            class="essay-back"
        >
            <i class="bx bx-left-arrow-alt"></i>
            {{ detail?.name || $t("essay_sets.question.back_to_set") }}
        </RouterLink>

        <div v-if="loading && !answers" class="content-item essay-state">
            <a-spin />
        </div>

        <div v-else-if="notFound || !question" class="content-item essay-state">
            <i class="bx bx-error-circle essay-state-icon"></i>
            <p>{{ $t("essay_sets.question.not_found") }}</p>
        </div>

        <template v-else>
            <!-- đề -->
            <div class="content-item essay-block">
                <div class="essay-block-head">
                    <span class="essay-block-title">
                        {{
                            $t("essay_sets.detail.question_number", {
                                number: questionIndex + 1,
                            })
                        }}
                        <span class="essay-muted">/ {{ questions.length }}</span>
                    </span>
                    <div class="essay-nav">
                        <button
                            type="button"
                            class="essay-btn"
                            :disabled="!previousQuestion"
                            @click="goToQuestion(previousQuestion)"
                        >
                            <i class="bx bx-chevron-left"></i>
                            {{ $t("essay_sets.question.previous") }}
                        </button>
                        <button
                            type="button"
                            class="essay-btn"
                            :disabled="!nextQuestion"
                            @click="goToQuestion(nextQuestion)"
                        >
                            {{ $t("essay_sets.question.next") }}
                            <i class="bx bx-chevron-right"></i>
                        </button>
                    </div>
                </div>
                <RichContent
                    class="essay-content"
                    :content="question.content"
                    :format="question.format"
                    :media="media"
                />
            </div>

            <!-- bài của mình -->
            <div class="content-item essay-block essay-mine">
                <div class="essay-block-head">
                    <span class="essay-block-title">{{
                        $t("essay_sets.question.your_answer")
                    }}</span>
                    <div v-if="mine && !editing" class="essay-nav">
                        <button type="button" class="essay-btn" @click="startEditMine">
                            <i class="bx bx-edit-alt"></i>
                            {{ $t("essay_sets.question.edit") }}
                        </button>
                        <button type="button" class="essay-btn danger" @click="deleteMine">
                            <i class="bx bx-trash"></i>
                            {{ $t("essay_sets.question.delete") }}
                        </button>
                    </div>
                </div>

                <div v-if="!isLoggedIn" class="essay-login">
                    <p>{{ $t("essay_sets.question.login_hint") }}</p>
                    <a-button type="primary" @click="goToLogin">
                        {{ $t("essay_sets.question.login_to_answer") }}
                    </a-button>
                </div>

                <template v-else-if="draft">
                    <EssayEditor
                        v-model="draft.content"
                        v-model:format="draft.format"
                        :media="media"
                        :placeholder="$t('essay_sets.question.answer_placeholder')"
                        @update:media="onDraftMedia"
                    />
                    <div class="essay-actions">
                        <a-button v-if="editing" @click="cancelEdit">
                            {{ $t("sidebar.buttons.cancel") }}
                        </a-button>
                        <a-button type="primary" :loading="submitting" @click="submit">
                            {{
                                editing
                                    ? $t("essay_sets.question.save")
                                    : $t("essay_sets.question.submit")
                            }}
                        </a-button>
                    </div>
                </template>

                <div v-else-if="mine" class="essay-answer is-mine">
                    <div class="essay-answer-meta">
                        <span class="essay-answer-author">
                            <i class="bx bx-user"></i>
                            {{ $t("essay_sets.question.mine_label") }}
                        </span>
                        <span>{{ formatDate(mine.createdAt) }}</span>
                        <span v-if="mine.editedAt" class="essay-muted">
                            {{
                                $t("essay_sets.question.edited", {
                                    date: formatDate(mine.editedAt),
                                })
                            }}
                        </span>
                    </div>
                    <RichContent
                        class="essay-content"
                        :content="mine.content"
                        :format="mine.format"
                        :media="media"
                    />
                </div>
            </div>

            <!-- câu trả lời của người khác -->
            <div id="essay-others" class="content-item essay-block">
                <div class="essay-block-head">
                    <span class="essay-block-title">
                        {{ $t("essay_sets.question.others", { count: othersTotal }) }}
                    </span>
                </div>

                <p v-if="others.length === 0" class="essay-empty">
                    {{ $t("essay_sets.question.no_others") }}
                </p>

                <div v-for="answer in others" :key="answer.key" class="essay-answer">
                    <div class="essay-answer-meta">
                        <span class="essay-answer-author">
                            <i class="bx bx-user-circle"></i>
                            {{ $t("essay_sets.question.anonymous") }}
                        </span>
                        <span>{{ formatDate(answer.createdAt) }}</span>
                        <span v-if="answer.editedAt" class="essay-muted">
                            {{
                                $t("essay_sets.question.edited", {
                                    date: formatDate(answer.editedAt),
                                })
                            }}
                        </span>
                    </div>
                    <RichContent
                        class="essay-content"
                        :content="answer.content"
                        :format="answer.format"
                        :media="media"
                    />
                </div>

                <a-pagination
                    v-if="othersTotal > PAGE_SIZE"
                    class="essay-pagination"
                    :current="pageNumber"
                    :page-size="PAGE_SIZE"
                    :total="othersTotal"
                    :show-size-changer="false"
                    @change="onPageChange"
                />
            </div>
        </template>
    </div>
</template>

<style scoped>
.essay-back {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    margin: 4px 0 12px;
    padding: 0 4px;
    color: var(--c-primary-text);
    font-weight: 600;
    text-decoration: none;
    overflow-wrap: anywhere;
}

.content-item {
    box-shadow: none;
}

.essay-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 32px 16px;
    color: var(--c-text-muted);
    text-align: center;
    border-radius: var(--ui-r-xl);
}
.essay-state p {
    margin: 0;
}
.essay-state-icon {
    font-size: 36px;
}

.essay-block {
    padding: 18px 22px;
    margin-bottom: 16px;
    border-radius: var(--ui-r-xl);
    min-width: 0;
}
.essay-block-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
}
.essay-block-title {
    font-size: 16px;
    font-weight: 700;
    color: var(--c-text);
}
.essay-muted {
    font-weight: 400;
    color: var(--c-text-muted);
}
.essay-nav {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
}
.essay-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 36px;
    padding: 4px 10px;
    font-family: inherit;
    font-size: 14px;
    font-weight: 600;
    color: var(--c-primary-text);
    background: transparent;
    border: none;
    border-radius: var(--ui-r-md);
    cursor: pointer;
}
.essay-btn:hover:not(:disabled) {
    background-color: var(--main-color-theme);
}
.essay-btn:disabled {
    color: var(--c-disabled-text);
    cursor: default;
}
.essay-btn.danger {
    color: var(--c-danger-text);
}
.essay-btn i {
    font-size: 18px;
}

.essay-content {
    color: var(--c-text);
    overflow-wrap: anywhere;
}

.essay-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 12px;
}

.essay-login {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
.essay-login p {
    margin: 0;
    color: var(--c-text-muted);
}

.essay-answer {
    padding: 12px 0;
    border-top: 1px solid var(--form-item-border-color);
}
.essay-empty + .essay-answer,
.essay-block-head + .essay-answer {
    border-top: none;
    padding-top: 0;
}
.essay-answer.is-mine {
    padding: 12px 14px;
    border: 1px solid var(--main-color);
    border-radius: var(--ui-r-md);
    background-color: var(--main-color-theme);
}
.essay-answer-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 12px;
    margin-bottom: 6px;
    font-size: 13px;
    color: var(--c-text-muted);
}
.essay-answer-author {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-weight: 600;
    color: var(--c-text);
}
.essay-answer-author i {
    font-size: 18px;
}

.essay-empty {
    margin: 0;
    color: var(--c-text-muted);
}

.essay-pagination {
    display: flex;
    justify-content: center;
    margin-top: 12px;
}

@media (max-width: 575.98px) {
    .essay-block {
        padding: 14px;
    }
    .essay-btn {
        min-height: 40px;
    }
    .essay-actions :deep(.ant-btn) {
        flex: 1;
        min-height: 40px;
    }
}
</style>
