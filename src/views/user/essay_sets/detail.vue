<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { useSignedImageRefresh } from "@/shared/composables/useSignedImageRefresh";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { Modal, message } from "ant-design-vue";
import { VueDraggable } from "vue-draggable-plus";

import ApiEssaySet from "@/api/ApiEssaySet";
import VISIBILITY from "@/constants/visibility";
import type { EssayQuestion, EssaySetDetail } from "@/models/response/essay_set/essaySet";
import { replaceMediaMap, type MediaMap } from "@/services/EssayContentService";
import {
    ESSAY_MAX_LENGTH,
    defaultEssayFormat,
    isEssayContentEmpty,
    prepareEssayContentForSave,
    type EssayFormat,
} from "@/services/EssayEditorService";
import EssayEditor from "@/shared/components/Essay/EssayEditor.vue";
import RichContent from "@/shared/components/Common/RichContent.vue";
import ShareModal from "@/shared/modals/ShareModal.vue";

/**
 * Chi tiết bộ tự luận: danh sách câu hỏi (nội dung có ảnh), số câu trả lời, đã trả lời chưa.
 * Người có quyền sửa: thêm / sửa (inline) / xoá / kéo đổi thứ tự câu hỏi, sửa / chia sẻ / xoá bộ.
 */
const route = useRoute();
const router = useRouter();
const { t } = useI18n();

const emit = defineEmits(["updateSidebar"]);

const essaySetId = computed(() => String(route.params.id ?? ""));

const loading = ref(true);
const notFound = ref(false);
const detail = ref<EssaySetDetail | null>(null);
const questions = ref<EssayQuestion[]>([]);
// bản đồ ảnh: của server + ảnh vừa upload trong editor (dựng lại mỗi lần tải)
const media = reactive<MediaMap>({});
let serverMedia: MediaMap = {};
const uploadedMedia: MediaMap = {};
const rebuildMedia = () => replaceMediaMap(media, uploadedMedia, serverMedia);

const canEdit = computed(() => !!detail.value?.canEdit);
const canDelete = computed(() => !!detail.value?.canDelete);

// link ảnh có hạn: quay lại tab sau 10 phút / ảnh lỗi tải -> tải lại
const rootRef = ref<HTMLElement | null>(null);
const { markLoaded } = useSignedImageRefresh(rootRef, () => getData());

const getData = async () => {
    loading.value = true;
    try {
        const result = await ApiEssaySet.GetDetail(essaySetId.value);
        if (!result?.data?.success) {
            notFound.value = true;
            return;
        }
        const data = result.data.data as EssaySetDetail;
        detail.value = data;
        questions.value = [...data.questions].sort((a, b) => a.order - b.order);
        serverMedia = data.media ?? {};
        rebuildMedia();
        notFound.value = false;
        markLoaded();
    } catch (error) {
        // lỗi đã hiện toast ở interceptor
        notFound.value = true;
    } finally {
        loading.value = false;
    }
};

//#region soạn câu hỏi (thêm mới hoặc sửa một câu, mỗi lúc một ô)
interface Draft {
    /** null: câu mới */
    questionId: string | null;
    content: string;
    format: EssayFormat;
}

const draft = ref<Draft | null>(null);
const saving = ref(false);

const confirmDiscard = (next: () => void) => {
    if (!draft.value || isEssayContentEmpty(draft.value.content, draft.value.format)) {
        next();
        return;
    }
    Modal.confirm({
        title: t("essay_sets.detail.discard_title"),
        content: t("essay_sets.detail.discard_content"),
        okText: t("sidebar.buttons.ok"),
        cancelText: t("sidebar.buttons.cancel"),
        centered: true,
        onOk: next,
    });
};

const startAdd = () =>
    confirmDiscard(() => {
        draft.value = {
            questionId: null,
            content: "",
            format: defaultEssayFormat(questions.value),
        };
    });

const startEdit = (question: EssayQuestion) =>
    confirmDiscard(() => {
        draft.value = {
            questionId: question.id,
            content: question.content,
            format: (question.format as EssayFormat) ?? "PlainText",
        };
    });

const cancelDraft = () => {
    draft.value = null;
};

const onDraftMedia = (value: MediaMap) => {
    Object.assign(uploadedMedia, value);
    rebuildMedia();
};

const saveDraft = async () => {
    if (!draft.value || saving.value) return;
    const content = prepareEssayContentForSave(draft.value.content, media);
    if (isEssayContentEmpty(content, draft.value.format)) {
        message.error(t("essay_sets.detail.content_required"));
        return;
    }
    if (content.length > ESSAY_MAX_LENGTH) {
        message.error(t("essay_sets.detail.content_too_long", { max: ESSAY_MAX_LENGTH }));
        return;
    }

    saving.value = true;
    try {
        const body = { content, format: draft.value.format };
        const result = draft.value.questionId
            ? await ApiEssaySet.UpdateQuestion(essaySetId.value, draft.value.questionId, body)
            : await ApiEssaySet.CreateQuestion(essaySetId.value, body);
        if (!result?.data?.success) return; // lỗi có mã đã hiện ở interceptor
        message.success(t("essay_sets.detail.saved"));
        draft.value = null;
        await getData();
    } catch (error) {
        console.log("ERROR: save essay question", error);
    } finally {
        saving.value = false;
    }
};

const onDeleteQuestion = (question: EssayQuestion, index: number) => {
    Modal.confirm({
        title: t("essay_sets.detail.delete_question_title"),
        content: t("essay_sets.detail.delete_question_content", {
            number: index + 1,
            count: question.answerCount,
        }),
        okText: t("sidebar.buttons.ok"),
        cancelText: t("sidebar.buttons.cancel"),
        okButtonProps: { danger: true },
        centered: true,
        onOk: async () => {
            const result = await ApiEssaySet.DeleteQuestion(essaySetId.value, question.id);
            if (!result?.data?.success) return;
            message.success(t("message.deleted_successfully"));
            if (draft.value?.questionId === question.id) draft.value = null;
            await getData();
        },
    });
};
//#endregion

//#region đổi thứ tự
const reordering = ref(false);

const onReorder = async () => {
    const ids = questions.value.map((question) => question.id);
    reordering.value = true;
    try {
        const result = await ApiEssaySet.ReorderQuestions(essaySetId.value, ids);
        if (!result?.data?.success) await getData();
    } catch (error) {
        await getData();
    } finally {
        reordering.value = false;
    }
};
//#endregion

//#region bộ: sửa / chia sẻ / xoá
const shareModalRef = ref<InstanceType<typeof ShareModal> | null>(null);
const onOpenShare = () => shareModalRef.value?.openModal();

const onDeleteSet = () => {
    if (!detail.value) return;
    Modal.confirm({
        title: t("essay_sets.delete_title"),
        content: t("essay_sets.delete_content", { name: detail.value.name }),
        okText: t("sidebar.buttons.ok"),
        cancelText: t("sidebar.buttons.cancel"),
        okButtonProps: { danger: true },
        centered: true,
        onOk: async () => {
            const result = await ApiEssaySet.Delete(essaySetId.value);
            if (!result?.data?.success) {
                message.error(t("message.deleted_failed"));
                return;
            }
            message.success(t("message.deleted_successfully"));
            router.push({ name: "User_EssaySet" });
        },
    });
};
//#endregion

const openQuestion = (question: EssayQuestion) =>
    router.push({
        name: "User_EssaySet_Question",
        params: { id: essaySetId.value, questionId: question.id },
    });

onMounted(async () => {
    emit("updateSidebar", "essay");
    await getData();
});
</script>

<template>
    <div ref="rootRef" class="page-container">
        <RouterLink :to="{ name: 'User_EssaySet' }" class="essay-back">
            <i class="bx bx-left-arrow-alt"></i>
            {{ $t("essay_sets.back_to_list") }}
        </RouterLink>

        <div v-if="loading && !detail" class="content-item essay-state">
            <a-spin />
        </div>

        <div v-else-if="notFound || !detail" class="content-item essay-state">
            <i class="bx bx-error-circle essay-state-icon"></i>
            <p>{{ $t("essay_sets.detail.not_found") }}</p>
        </div>

        <template v-else>
            <div class="content-item essay-header">
                <div class="essay-header-main">
                    <h1 class="essay-title">{{ detail.name }}</h1>
                    <p class="essay-description">
                        {{ detail.description || $t("essay_sets.no_description") }}
                    </p>
                    <div class="essay-meta">
                        <span
                            :class="[
                                'essay-badge',
                                detail.visibilityMode === VISIBILITY.PUBLIC ? 'public' : 'private',
                            ]"
                        >
                            <i
                                :class="[
                                    'bx',
                                    detail.visibilityMode === VISIBILITY.PUBLIC
                                        ? 'bx-globe'
                                        : 'bx-lock-alt',
                                ]"
                            ></i>
                            {{ $t(`essay_sets.visibility.${detail.visibilityMode}`) }}
                        </span>
                        <span>
                            {{ $t("essay_sets.question_count", { count: questions.length }) }}
                        </span>
                    </div>
                </div>
                <div v-if="canEdit || canDelete" class="essay-header-actions">
                    <RouterLink
                        v-if="canEdit"
                        :to="{ name: 'User_EssaySet_Update', params: { id: essaySetId } }"
                        class="essay-action"
                    >
                        <i class="bx bx-edit-alt"></i>
                        {{ $t("essay_sets.edit") }}
                    </RouterLink>
                    <button v-if="canEdit" type="button" class="essay-action" @click="onOpenShare">
                        <i class="bx bx-share-alt"></i>
                        {{ $t("essay_sets.detail.share") }}
                    </button>
                    <button
                        v-if="canDelete"
                        type="button"
                        class="essay-action danger"
                        @click="onDeleteSet"
                    >
                        <i class="bx bx-trash"></i>
                        {{ $t("essay_sets.delete") }}
                    </button>
                </div>
            </div>

            <div v-if="questions.length === 0 && !draft" class="content-item essay-state">
                <i class="bx bx-message-square-edit essay-state-icon"></i>
                <p>{{ $t("essay_sets.detail.empty") }}</p>
            </div>

            <VueDraggable
                v-model="questions"
                :disabled="!canEdit || !!draft || reordering"
                handle=".essay-drag"
                :animation="150"
                class="essay-questions"
                @end="onReorder"
            >
                <div
                    v-for="(question, index) in questions"
                    :key="question.id"
                    class="content-item essay-question"
                >
                    <div class="essay-question-head">
                        <button
                            v-if="canEdit && !draft"
                            type="button"
                            class="essay-drag"
                            :aria-label="$t('essay_sets.detail.drag')"
                        >
                            <i class="bx bx-grid-vertical"></i>
                        </button>
                        <span class="essay-question-number">
                            {{ $t("essay_sets.detail.question_number", { number: index + 1 }) }}
                        </span>
                        <span v-if="question.answeredByMe" class="essay-badge answered">
                            <i class="bx bx-check"></i>
                            {{ $t("essay_sets.detail.answered") }}
                        </span>
                        <div
                            v-if="canEdit && draft?.questionId !== question.id"
                            class="essay-question-tools"
                        >
                            <button
                                type="button"
                                class="essay-icon-btn"
                                :aria-label="$t('essay_sets.detail.edit_question')"
                                @click="startEdit(question)"
                            >
                                <i class="bx bx-edit-alt"></i>
                            </button>
                            <button
                                type="button"
                                class="essay-icon-btn danger"
                                :aria-label="$t('essay_sets.detail.delete_question')"
                                @click="onDeleteQuestion(question, index)"
                            >
                                <i class="bx bx-trash"></i>
                            </button>
                        </div>
                    </div>

                    <template v-if="draft && draft.questionId === question.id">
                        <EssayEditor
                            v-model="draft.content"
                            v-model:format="draft.format"
                            :media="media"
                            :placeholder="$t('essay_sets.detail.question_placeholder')"
                            @update:media="onDraftMedia"
                        />
                        <div class="essay-draft-actions">
                            <a-button @click="cancelDraft">{{
                                $t("sidebar.buttons.cancel")
                            }}</a-button>
                            <a-button type="primary" :loading="saving" @click="saveDraft">
                                {{ $t("essay_sets.detail.save") }}
                            </a-button>
                        </div>
                    </template>
                    <template v-else>
                        <RichContent
                            class="essay-question-content"
                            :content="question.content"
                            :format="question.format"
                            :media="media"
                        />
                        <div class="essay-question-foot">
                            <span class="essay-answer-count">
                                <i class="bx bx-message-rounded-dots"></i>
                                {{
                                    $t("essay_sets.detail.answer_count", {
                                        count: question.answerCount,
                                    })
                                }}
                            </span>
                            <button
                                type="button"
                                class="essay-open"
                                @click="openQuestion(question)"
                            >
                                {{
                                    question.answeredByMe
                                        ? $t("essay_sets.detail.view_answers")
                                        : $t("essay_sets.detail.answer")
                                }}
                                <i class="bx bx-right-arrow-alt"></i>
                            </button>
                        </div>
                    </template>
                </div>
            </VueDraggable>

            <div v-if="draft && draft.questionId === null" class="content-item essay-question">
                <div class="essay-question-head">
                    <span class="essay-question-number">
                        {{ $t("essay_sets.detail.new_question") }}
                    </span>
                </div>
                <EssayEditor
                    v-model="draft.content"
                    v-model:format="draft.format"
                    :media="media"
                    :placeholder="$t('essay_sets.detail.question_placeholder')"
                    @update:media="onDraftMedia"
                />
                <div class="essay-draft-actions">
                    <a-button @click="cancelDraft">{{ $t("sidebar.buttons.cancel") }}</a-button>
                    <a-button type="primary" :loading="saving" @click="saveDraft">
                        {{ $t("essay_sets.detail.save") }}
                    </a-button>
                </div>
            </div>

            <button v-if="canEdit && !draft" type="button" class="essay-add" @click="startAdd">
                <i class="bx bx-plus"></i>
                {{ $t("essay_sets.detail.add_question") }}
            </button>

            <ShareModal
                v-if="canEdit"
                ref="shareModalRef"
                :id="essaySetId"
                :name="detail.name"
                :mode="'essay'"
                :options="[VISIBILITY.PUBLIC, VISIBILITY.PRIVATE]"
                :visibility="detail.visibilityMode"
                @closed="getData"
            />
        </template>
    </div>
</template>

<style scoped>
.essay-back {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin: 4px 0 12px;
    padding: 0 4px;
    color: var(--c-primary-text);
    font-weight: 600;
    text-decoration: none;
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

.essay-header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 16px;
    padding: 20px 24px;
    margin-bottom: 16px;
    border-radius: var(--ui-r-xl);
}
.essay-header-main {
    min-width: 0;
    flex: 1 1 320px;
}
.essay-title {
    margin: 0 0 6px;
    font-size: 22px;
    font-weight: 700;
    color: var(--c-text);
    overflow-wrap: anywhere;
}
.essay-description {
    margin: 0 0 10px;
    color: var(--c-text-muted);
    white-space: pre-line;
    overflow-wrap: anywhere;
}
.essay-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
    font-size: 14px;
    color: var(--c-text-muted);
}
.essay-header-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 6px;
}

.essay-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 10px;
    font-size: 13px;
    font-weight: 600;
    border-radius: 999px;
    background-color: var(--main-color-theme);
    color: var(--c-primary-text);
}
.essay-badge.private {
    background-color: var(--form-item-background-color);
    color: var(--c-text-muted);
}

.essay-action,
.essay-open,
.essay-icon-btn,
.essay-drag {
    text-decoration: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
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
.essay-action:hover,
.essay-open:hover,
.essay-icon-btn:hover {
    background-color: var(--main-color-theme);
}
.essay-action.danger,
.essay-icon-btn.danger {
    color: var(--c-danger-text);
}
.essay-action i,
.essay-icon-btn i,
.essay-open i {
    font-size: 18px;
}

.essay-questions {
    display: flex;
    flex-direction: column;
    gap: 12px;
}
.essay-question {
    padding: 16px 20px;
    border-radius: var(--ui-r-xl);
    min-width: 0;
}
.essay-question-head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
}
.essay-question-number {
    font-weight: 700;
    color: var(--c-text);
}
.essay-question-tools {
    display: flex;
    gap: 2px;
    margin-left: auto;
}
.essay-icon-btn {
    padding: 4px 8px;
}
.essay-drag {
    padding: 4px;
    color: var(--c-text-muted);
    cursor: grab;
}
.essay-question-content {
    color: var(--c-text);
    overflow-wrap: anywhere;
}
.essay-question-foot {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid var(--form-item-border-color);
}
.essay-answer-count {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    color: var(--c-text-muted);
}

.essay-draft-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 12px;
}

.essay-add {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    min-height: 48px;
    margin-top: 12px;
    font-family: inherit;
    font-size: 15px;
    font-weight: 600;
    color: var(--c-primary-text);
    background: transparent;
    border: 1px dashed var(--form-item-border-color);
    border-radius: var(--ui-r-xl);
    cursor: pointer;
}
.essay-add:hover {
    background-color: var(--main-color-theme);
}

@media (max-width: 575.98px) {
    .essay-header,
    .essay-question {
        padding: 14px;
    }
    .essay-title {
        font-size: 19px;
    }
    .essay-action,
    .essay-open,
    .essay-icon-btn {
        min-height: 40px;
    }
    .essay-draft-actions :deep(.ant-btn) {
        flex: 1;
        min-height: 40px;
    }
}
</style>
