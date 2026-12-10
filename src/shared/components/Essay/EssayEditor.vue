<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { Modal, message } from "ant-design-vue";

import ApiMedia from "@/api/ApiMedia";
import { useMediaStore } from "@/stores/MediaStore";
import type { UploadMediaResult } from "@/models/response/media/questionMedia";
import {
    IMAGE_ACCEPT,
    markUploadFinished,
    markUploadStarted,
    prepareUploadFile,
    resolveMediaFile,
} from "@/services/QuestionMediaService";
import {
    stripMissingRefs,
    toDisplay,
    toStorage,
    type MediaMap,
} from "@/services/EssayContentService";
import {
    ESSAY_FORMATS,
    ESSAY_MAX_LENGTH,
    hasMediaRef,
    insertImageRef,
    switchEssayFormat,
    switchNeedsConfirm,
    toEssayFormat,
    type EssayFormat,
} from "@/services/EssayEditorService";
import ContentEditor from "@/shared/components/Common/ContentEditor.vue";
import RichContent from "@/shared/components/Common/RichContent.vue";
//@ts-ignore
import InputEditor from "@/shared/components/Common/InputEditor.vue";

/**
 * Ô soạn nội dung tự luận (câu hỏi / câu trả lời) có ảnh, ba chế độ:
 *  - Văn bản thường: textarea, ảnh là dòng `![](media:<guid>)` (xem trước bên dưới khi có ảnh)
 *  - Markdown      : ContentEditor (textarea + xem trước), ảnh `![](media:<guid>)`
 *  - Rich text     : InputEditor (TipTap) có extension ảnh, ảnh hiển thị bằng URL
 * v-model luôn là chuỗi lưu trữ (`media:<guid>`). Textarea soạn thẳng trên chuỗi lưu trữ (ngắn, không hết hạn);
 * Rich text nạp `toDisplay(...)` và phát ra `toStorage(...)`.
 */
interface Props {
    modelValue: string;
    format: EssayFormat | string;
    media: MediaMap;
    maxLength?: number;
    placeholder?: string;
}

const props = withDefaults(defineProps<Props>(), {
    maxLength: ESSAY_MAX_LENGTH,
    placeholder: "",
});

const emit = defineEmits<{
    "update:modelValue": [value: string];
    "update:format": [format: EssayFormat];
    "update:media": [media: MediaMap];
}>();

const { t } = useI18n();

//#region ảnh vừa upload (chưa kịp về props.media)
const uploadedMedia = reactive<MediaMap>({});
const mergedMedia = computed<MediaMap>(() => ({ ...props.media, ...uploadedMedia }));
//#endregion

//#region trạng thái soạn
const mode = ref<EssayFormat>(toEssayFormat(props.format));
watch(
    () => props.format,
    (format) => {
        mode.value = toEssayFormat(format);
    },
);

// textarea (văn bản thường / Markdown): chuỗi lưu trữ; ref ảnh không còn trong bản đồ bị bỏ khi nạp
const text = ref(stripMissingRefs(props.modelValue ?? "", mergedMedia.value));
// Rich text: HTML hiển thị (URL ảnh)
const richHtml = ref(toDisplay(props.modelValue ?? "", mergedMedia.value));

// giá trị vừa phát ra: props quay về đúng giá trị này thì không nạp lại (giữ con trỏ của editor)
let lastEmitted: string | null = null;

const loadFrom = (storage: string) => {
    text.value = stripMissingRefs(storage, mergedMedia.value);
    richHtml.value = toDisplay(storage, mergedMedia.value);
};

watch(
    () => props.modelValue,
    (value) => {
        if (value === lastEmitted) return;
        lastEmitted = null;
        loadFrom(value ?? "");
    },
);

const emitContent = (storage: string) => {
    lastEmitted = storage;
    emit("update:modelValue", storage);
};

const currentStorage = () => lastEmitted ?? props.modelValue ?? "";

const onTextInput = (value: string) => {
    text.value = value;
    // URL ảnh dán vào (copy từ trang khác của app) cũng đổi về media:<guid>
    emitContent(toStorage(value, mergedMedia.value));
};

const onRichInput = (html: string) => {
    richHtml.value = html;
    emitContent(toStorage(html, mergedMedia.value));
};

const storageLength = computed(
    () =>
        (mode.value === "Html" ? toStorage(richHtml.value, mergedMedia.value) : text.value).length,
);
const showPlainPreview = computed(() => mode.value === "PlainText" && hasMediaRef(text.value));
//#endregion

//#region đổi chế độ
const modeOptions = computed(() =>
    ESSAY_FORMATS.map((format) => ({ value: format, label: t(`essay_editor.mode.${format}`) })),
);

const applyMode = (from: EssayFormat, to: EssayFormat) => {
    const converted = switchEssayFormat(currentStorage(), from, to);
    mode.value = to;
    loadFrom(converted);
    emit("update:format", to);
    emitContent(converted);
};

const onModeChange = (event: { target?: { value?: unknown } }) => {
    const to = event?.target?.value as EssayFormat | undefined;
    const from = mode.value;
    if (!to || to === from) return;

    if (!switchNeedsConfirm(currentStorage(), from, to)) {
        applyMode(from, to);
        return;
    }
    Modal.confirm({
        title: t("essay_editor.switch_title"),
        content: t("essay_editor.switch_content"),
        okText: t("sidebar.buttons.ok"),
        cancelText: t("sidebar.buttons.cancel"),
        centered: true,
        onOk: () => applyMode(from, to),
    });
};
//#endregion

//#region chèn ảnh
const mediaStore = useMediaStore();
const canUploadImage = computed(() => !!mediaStore.permission?.canUploadImage);

const rootRef = ref<HTMLElement | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);
const inputEditorRef = ref<{ insertImage: (src: string) => boolean } | null>(null);

const uploading = ref(false);
const uploadPercent = ref(0);

// textarea chưa từng được focus thì selectionStart không phản ánh ý người dùng -> chèn cuối
const caretKnown = ref(false);
const onFocusIn = (event: FocusEvent) => {
    if ((event.target as HTMLElement | null)?.tagName === "TEXTAREA") caretKnown.value = true;
};

const findTextarea = () => rootRef.value?.querySelector("textarea") ?? null;

const insertIntoText = (guid: string) => {
    const textarea = findTextarea();
    const current = text.value;
    const start = textarea && caretKnown.value ? textarea.selectionStart : current.length;
    const end = textarea && caretKnown.value ? textarea.selectionEnd : current.length;
    const { value, cursor } = insertImageRef(current, start, end, guid);
    onTextInput(value);
    nextTick(() => {
        const element = findTextarea();
        if (!element) return;
        element.focus();
        element.setSelectionRange(cursor, cursor);
    });
};

const onPickImage = () => {
    if (uploading.value || !fileInputRef.value) return;
    fileInputRef.value.click();
};

const validateImage = (file: File) => {
    const resolved = resolveMediaFile(file);
    if (!resolved || resolved.kind !== "Image") {
        message.error(t("essay_editor.image_unsupported"));
        return null;
    }
    const permission = mediaStore.permission;
    if (!permission?.canUploadImage) {
        message.error(t("ERROR_CODE.PLAN_NOT_ALLOW_UPLOAD_IMAGE"));
        return null;
    }
    if (file.size <= 0) {
        message.error(t("ERROR_CODE.MEDIA_INVALID_FILE"));
        return null;
    }
    const maxMb = permission.maxImageSizeMb;
    if (maxMb > 0 && file.size > maxMb * 1024 * 1024) {
        message.error(t("question_media.error.too_large", { max: maxMb }));
        return null;
    }
    return resolved;
};

const onFileChange = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ""; // cho phép chọn lại cùng một file
    if (!file || uploading.value) return;

    const resolved = validateImage(file);
    if (!resolved) return;

    uploading.value = true;
    uploadPercent.value = 0;
    markUploadStarted();
    try {
        const result = await ApiMedia.Upload(prepareUploadFile(file, resolved.mime), (progress) => {
            if (!progress.total) return;
            uploadPercent.value = Math.min(
                100,
                Math.round((progress.loaded * 100) / progress.total),
            );
        });
        if (!result?.data?.success) return; // lỗi có mã đã được interceptor hiển thị

        const data = result.data.data as UploadMediaResult;
        if (!data?.id || !data.url) {
            message.error(t("ERROR_CODE.MEDIA_INVALID_FILE"));
            return;
        }
        const guid = data.id.toLowerCase();
        uploadedMedia[guid] = data.url;
        emit("update:media", { ...props.media, [guid]: data.url });

        if (mode.value === "Html") inputEditorRef.value?.insertImage(data.url);
        else insertIntoText(guid);
    } catch (error) {
        console.log("ERROR: upload essay image", error);
    } finally {
        uploading.value = false;
        uploadPercent.value = 0;
        markUploadFinished();
    }
};
//#endregion

onMounted(() => {
    mediaStore.loadPermission();
});
</script>

<template>
    <div ref="rootRef" class="essay-editor" @focusin="onFocusIn">
        <div class="essay-editor-toolbar">
            <div
                class="essay-editor-modes"
                role="group"
                :aria-label="$t('essay_editor.mode_label')"
            >
                <a-radio-group
                    :value="mode"
                    button-style="solid"
                    size="middle"
                    @change="onModeChange"
                >
                    <a-radio-button
                        v-for="option in modeOptions"
                        :key="option.value"
                        :value="option.value"
                    >
                        {{ option.label }}
                    </a-radio-button>
                </a-radio-group>
            </div>
            <button
                v-if="canUploadImage"
                type="button"
                class="essay-editor-image-btn"
                :disabled="uploading"
                @click="onPickImage"
            >
                <a-spin v-if="uploading" size="small" />
                <i v-else class="bx bx-image-add"></i>
                <span>
                    {{
                        uploading
                            ? $t("essay_editor.uploading", { percent: uploadPercent })
                            : $t("essay_editor.insert_image")
                    }}
                </span>
            </button>
            <input
                ref="fileInputRef"
                type="file"
                class="d-none"
                :accept="IMAGE_ACCEPT"
                @change="onFileChange"
            />
        </div>

        <template v-if="mode === 'PlainText'">
            <a-textarea
                :value="text"
                class="essay-editor-textarea"
                :placeholder="placeholder"
                :auto-size="{ minRows: 5, maxRows: 18 }"
                @update:value="onTextInput"
            />
            <div class="essay-editor-meta">
                <span class="essay-editor-hint">{{ $t("essay_editor.plain_image_hint") }}</span>
                <span :class="['essay-editor-count', { over: storageLength > maxLength }]">
                    {{ storageLength }} / {{ maxLength }}
                </span>
            </div>
            <div v-if="showPlainPreview" class="essay-editor-preview">
                <div class="essay-editor-preview-title">{{ $t("rich_content.mode.preview") }}</div>
                <RichContent :content="text" format="PlainText" :media="mergedMedia" />
            </div>
        </template>

        <ContentEditor
            v-else-if="mode === 'Markdown'"
            :model-value="text"
            format="Markdown"
            :max-length="maxLength"
            :placeholder="placeholder"
            :media="mergedMedia"
            class="essay-editor-markdown"
            @update:model-value="onTextInput"
        />

        <template v-else>
            <InputEditor
                ref="inputEditorRef"
                class="essay-editor-rich"
                :model-value="richHtml"
                :placeholder="placeholder"
                :allow-images="true"
                :auto-escape-html="false"
                @update:model-value="onRichInput"
            />
            <div class="essay-editor-meta">
                <span></span>
                <span :class="['essay-editor-count', { over: storageLength > maxLength }]">
                    {{ storageLength }} / {{ maxLength }}
                </span>
            </div>
        </template>
    </div>
</template>

<style scoped>
.essay-editor {
    width: 100%;
    min-width: 0;
}

.essay-editor-toolbar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 12px;
    margin-bottom: 10px;
}

.essay-editor-modes {
    white-space: nowrap;
}
/* màu theo theme + accent của app (giống ContentModeSwitch) */
.essay-editor-modes :deep(.ant-radio-button-wrapper) {
    min-height: 32px;
    border-color: var(--form-item-border-color);
    background-color: var(--form-item-background-color);
    color: var(--c-text);
}
.essay-editor-modes :deep(.ant-radio-button-wrapper:hover) {
    color: var(--c-primary-text);
}
.essay-editor-modes :deep(.ant-radio-button-wrapper-checked),
.essay-editor-modes :deep(.ant-radio-button-wrapper-checked:hover) {
    border-color: var(--main-color) !important;
    background-color: var(--main-color) !important;
    color: var(--c-on-primary) !important;
}
.essay-editor-modes :deep(.ant-radio-button-wrapper-checked::before) {
    background-color: var(--main-color) !important;
}
.essay-editor-modes :deep(.ant-radio-button-wrapper:focus-within) {
    outline: 2px solid var(--c-focus-ring);
    outline-offset: 1px;
}

/* nút phụ: chữ + icon, không viền */
.essay-editor-image-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 36px;
    margin-left: auto;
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
.essay-editor-image-btn:hover:not(:disabled) {
    background-color: var(--main-color-theme);
}
.essay-editor-image-btn:disabled {
    color: var(--c-disabled-text);
    cursor: default;
}
.essay-editor-image-btn i {
    font-size: 18px;
}

.essay-editor-textarea {
    padding: 10px 12px;
    font-size: 14px;
    line-height: 1.5;
    color: var(--c-text);
    background-color: var(--form-item-background-color);
    border: 1px solid var(--form-item-border-color);
    border-radius: var(--ui-r-sm);
}

.essay-editor-meta {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin-top: 4px;
    font-size: 13px;
    color: var(--c-text-muted);
}
.essay-editor-hint {
    min-width: 0;
    overflow-wrap: anywhere;
}
.essay-editor-count {
    flex: none;
}
.essay-editor-count.over {
    color: var(--c-danger-text);
    font-weight: 600;
}

.essay-editor-preview {
    margin-top: 10px;
    padding: 10px 12px;
    max-height: 420px;
    overflow: auto;
    color: var(--c-text);
    background-color: var(--content-item-background-color);
    border: 1px dashed var(--form-item-border-color);
    border-radius: var(--ui-r-sm);
}
.essay-editor-preview-title {
    margin-bottom: 4px;
    font-size: 13px;
    color: var(--c-text-muted);
}

/* a-form-item của InputEditor / ContentEditor: bỏ khoảng trống dưới mặc định của Ant */
.essay-editor-rich,
.essay-editor-markdown {
    margin-bottom: 0;
}
.essay-editor :deep(.toolbar) {
    flex-wrap: wrap;
}

@media (max-width: 575.98px) {
    .essay-editor-modes {
        flex-basis: 100%;
    }
    .essay-editor-modes :deep(.ant-radio-group) {
        display: flex;
        width: 100%;
    }
    .essay-editor-modes :deep(.ant-radio-button-wrapper) {
        flex: 1;
        min-height: 40px;
        padding: 0 8px;
        line-height: 38px;
        text-align: center;
    }
    .essay-editor-image-btn {
        margin-left: 0;
        min-height: 40px;
    }
    .essay-editor-meta {
        font-size: 14px;
    }
}
</style>
