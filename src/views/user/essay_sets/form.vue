<script setup lang="ts">
import ApiEssaySet from "@/api/ApiEssaySet";
import { ESSAY_VISIBILITY, type EssayVisibilityValue } from "@/models/request/essay_set/essaySet";
import type { EssaySetDetail } from "@/models/response/essay_set/essaySet";
import Input from "@/shared/components/Common/Input.vue";
import TextArea from "@/shared/components/Common/TextArea.vue";

import { computed, onMounted, reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";

const MAX_NAME = 200;
const MAX_DESCRIPTION = 500;

const router = useRouter();
const route = useRoute();
const { t } = useI18n();

const emit = defineEmits(["updateSidebar"]);

// có :id trên URL -> sửa bộ, không có -> tạo mới
const essaySetId = computed(() => (route.params.id ? String(route.params.id) : ""));
const isUpdate = computed(() => essaySetId.value !== "");

const loading = ref(false);
const submitting = ref(false);

const formState = reactive({
    name: "",
    description: "",
    visibilityMode: ESSAY_VISIBILITY.PRIVATE as EssayVisibilityValue,
});

const visibilityOptions = computed(() => [
    {
        value: ESSAY_VISIBILITY.PRIVATE,
        icon: "bx bx-lock-alt",
        label: t("essay_sets.form.visibility_private"),
        hint: t("essay_sets.form.visibility_private_hint"),
    },
    {
        value: ESSAY_VISIBILITY.PUBLIC,
        icon: "bx bx-globe",
        label: t("essay_sets.form.visibility_public"),
        hint: t("essay_sets.form.visibility_public_hint"),
    },
]);

const loadDetail = async () => {
    loading.value = true;
    try {
        const result = await ApiEssaySet.GetDetail(essaySetId.value);
        if (!result.data.success) {
            router.replace({ name: "User_EssaySet" });
            return;
        }
        const detail: EssaySetDetail = result.data.data;
        if (!detail.canEdit) {
            router.replace({ name: "User_EssaySet_Detail", params: { id: essaySetId.value } });
            return;
        }
        formState.name = detail.name;
        formState.description = detail.description ?? "";
        formState.visibilityMode =
            detail.visibilityMode === "Public" ? ESSAY_VISIBILITY.PUBLIC : ESSAY_VISIBILITY.PRIVATE;
    } catch (error) {
        // lỗi đã hiện toast ở interceptor
        console.log("ERROR: get essay set detail: " + error);
        router.replace({ name: "User_EssaySet" });
    } finally {
        loading.value = false;
    }
};

const validate = () => {
    const name = formState.name.trim();
    if (name.length === 0) {
        message.error(t("essay_sets.form.name_required"));
        return false;
    }
    if (name.length > MAX_NAME) {
        message.error(t("essay_sets.form.name_too_long"));
        return false;
    }
    if (formState.description.trim().length > MAX_DESCRIPTION) {
        message.error(t("essay_sets.form.description_too_long"));
        return false;
    }
    return true;
};

const onSubmit = async () => {
    if (submitting.value || !validate()) return;
    submitting.value = true;
    try {
        const body = {
            name: formState.name.trim(),
            description: formState.description.trim(),
            visibilityMode: formState.visibilityMode,
        };
        if (isUpdate.value) {
            const result = await ApiEssaySet.Update(essaySetId.value, body);
            if (result.data.success) {
                message.success(t("message.updated_successfully"));
                router.push({ name: "User_EssaySet_Detail", params: { id: essaySetId.value } });
            }
        } else {
            const result = await ApiEssaySet.Create(body);
            if (result.data.success) {
                message.success(t("message.created_successfully"));
                router.replace({ name: "User_EssaySet_Detail", params: { id: result.data.data } });
            }
        }
    } catch (error) {
        // lỗi đã hiện toast ở interceptor
        console.log("ERROR: save essay set: " + error);
    } finally {
        submitting.value = false;
    }
};

const onCancel = () => {
    if (isUpdate.value) {
        router.push({ name: "User_EssaySet_Detail", params: { id: essaySetId.value } });
    } else {
        router.push({ name: "User_EssaySet" });
    }
};

onMounted(async () => {
    emit("updateSidebar", "essay");
    if (isUpdate.value) await loadDetail();
});
</script>
<template>
    <div class="page-container">
        <div class="content">
            <div class="content-item essay-form-card">
                <div class="content-item-title">
                    <div>
                        <span>
                            {{
                                isUpdate
                                    ? $t("essay_sets.form.title_update")
                                    : $t("essay_sets.form.title_create")
                            }}
                        </span>
                        <span>{{ $t("essay_sets.form.sub_title") }}</span>
                    </div>
                </div>
                <a-skeleton v-if="loading" active :paragraph="{ rows: 6 }" />
                <a-form v-else layout="vertical" class="essay-form" @finish="onSubmit">
                    <div class="essay-form-field">
                        <Input
                            v-model="formState.name"
                            :label="t('essay_sets.form.name')"
                            :placeholder="t('essay_sets.form.name_placeholder')"
                            :max-length="MAX_NAME"
                            :is-required="true"
                        />
                    </div>
                    <div class="essay-form-field">
                        <TextArea
                            v-model="formState.description"
                            :label="t('essay_sets.form.description')"
                            :placeholder="t('essay_sets.form.description_placeholder')"
                            :max-length="MAX_DESCRIPTION"
                        />
                    </div>
                    <div class="essay-form-field">
                        <div class="essay-form-label" id="essay-visibility-label">
                            {{ $t("essay_sets.form.visibility") }}
                        </div>
                        <div
                            class="essay-visibility"
                            role="radiogroup"
                            aria-labelledby="essay-visibility-label"
                        >
                            <button
                                v-for="option in visibilityOptions"
                                :key="option.value"
                                type="button"
                                role="radio"
                                :aria-checked="formState.visibilityMode === option.value"
                                :class="[
                                    'essay-visibility-option',
                                    {
                                        'essay-visibility-option--active':
                                            formState.visibilityMode === option.value,
                                    },
                                ]"
                                @click="formState.visibilityMode = option.value"
                            >
                                <i :class="option.icon"></i>
                                <span class="essay-visibility-text">
                                    <span class="essay-visibility-name">{{ option.label }}</span>
                                    <span class="essay-visibility-hint">{{ option.hint }}</span>
                                </span>
                            </button>
                        </div>
                    </div>
                    <div class="essay-form-actions">
                        <a-button size="large" class="essay-cancel-btn" @click="onCancel">
                            {{ $t("essay_sets.form.cancel") }}
                        </a-button>
                        <a-button
                            type="primary"
                            size="large"
                            class="main-color-btn essay-save-btn"
                            html-type="submit"
                            :loading="submitting"
                        >
                            {{
                                isUpdate
                                    ? $t("essay_sets.form.save_update")
                                    : $t("essay_sets.form.save_create")
                            }}
                        </a-button>
                    </div>
                </a-form>
            </div>
        </div>
    </div>
</template>
<style scoped>
.essay-form-card {
    width: 100%;
    max-width: 720px;
    margin: 0;
    padding: 24px;
    box-sizing: border-box;
    border-radius: var(--ui-r-xl);
    box-shadow: none;
}

.essay-form-field {
    margin-bottom: 18px;
}

.essay-form-label {
    margin-bottom: 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--c-text);
}

.essay-visibility {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
}

.essay-visibility-option {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    min-height: 56px;
    text-align: left;
    font-family: inherit;
    color: var(--c-text);
    background-color: var(--c-surface);
    border: 1px solid var(--content-item-border-color);
    border-radius: var(--ui-r-md);
    cursor: pointer;
    transition: border-color 0.15s ease-in-out;
}
.essay-visibility-option:hover {
    border-color: var(--main-color);
}
.essay-visibility-option--active {
    background-color: color-mix(in srgb, var(--main-color) 14%, var(--c-surface));
    border-color: var(--main-color);
}
.essay-visibility-option i {
    flex-shrink: 0;
    font-size: 20px;
    color: var(--c-primary-text);
}

.essay-visibility-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
}
.essay-visibility-name {
    font-size: 14px;
    font-weight: 600;
}
.essay-visibility-hint {
    font-size: 12px;
    color: var(--c-text-muted);
}

.essay-form-actions {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    margin-top: 8px;
}
.essay-cancel-btn,
.essay-save-btn {
    height: 40px;
    padding: 0 20px;
    font-size: 14px;
    font-weight: 600;
    border-radius: var(--ui-r-md);
}
.essay-save-btn {
    border: none;
}

@media (max-width: 575.98px) {
    .essay-form-card {
        padding: 16px;
    }
    .essay-visibility {
        grid-template-columns: 1fr;
    }
    .essay-form-actions {
        flex-direction: column-reverse;
    }
    .essay-cancel-btn,
    .essay-save-btn {
        width: 100%;
    }
}
</style>
