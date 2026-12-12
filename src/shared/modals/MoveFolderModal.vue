<script setup lang="ts">
import ApiFolder from "@/api/ApiFolder";
import FOLDER_SHARE_MODE from "@/constants/folderShareMode";
import type { Folder } from "@/models/response/folder/folder";
import { isFolderOwner, isMoveTargetDisabled } from "@/services/FolderTreeService";

import { computed, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";

const props = defineProps<{ folderId: string }>();
const emit = defineEmits<{ (e: "moved"): void }>();

const { t } = useI18n();

const PAGE_SIZE = 100;
const ROOT_KEY = "root";

/** Nạp dần: khóa = id thư mục cha (hoặc "root"), giá trị = các thư mục con đã nạp */
const childrenByParent = reactive<Record<string, Folder[]>>({});
const expanded = reactive<Record<string, boolean>>({});
const loadingKeys = reactive<Record<string, boolean>>({});

/** undefined = chưa chọn; null = đưa ra gốc; chuỗi = id thư mục đích */
const selected = ref<string | null | undefined>(undefined);
const loading = ref(false);
const isMoving = ref(false);
const modal_open = ref(false);

/** Lấy hết các thư mục Owner ở một cấp (API giới hạn 100 / trang) */
const fetchLevel = async (parentId?: string): Promise<Folder[]> => {
    const items: Folder[] = [];
    for (let pageNumber = 1; ; pageNumber++) {
        const result = await ApiFolder.GetAllByLimit({
            pageNumber,
            pageSize: PAGE_SIZE,
            folderName: "",
            shareMode: parentId ? "" : FOLDER_SHARE_MODE.OWNER,
            parentId,
        });
        const data = result?.data?.data;
        if (!result?.data?.success || !data) break;
        items.push(...data.items);
        if (pageNumber * PAGE_SIZE >= data.totalCount) break;
    }
    return items.filter((x) => isFolderOwner(x.shareMode));
};

const loadLevel = async (key: string, parentId?: string) => {
    loadingKeys[key] = true;
    try {
        childrenByParent[key] = await fetchLevel(parentId);
    } catch (error) {
        console.log("ERROR: load folders for move modal", error);
        childrenByParent[key] = [];
    } finally {
        loadingKeys[key] = false;
    }
};

const toggle = async (folder: Folder) => {
    const key = folder.folderTestId;
    if (isMoveTargetDisabled(key, props.folderId)) return;
    if (expanded[key]) {
        expanded[key] = false;
        return;
    }
    expanded[key] = true;
    if (!childrenByParent[key]) await loadLevel(key, key);
};

interface TreeRow {
    folder: Folder;
    depth: number;
    disabled: boolean;
}

/** Danh sách phẳng theo thứ tự hiển thị, chỉ gồm các nhánh đang mở */
const rows = computed<TreeRow[]>(() => {
    const result: TreeRow[] = [];
    const walk = (key: string, depth: number) => {
        for (const folder of childrenByParent[key] ?? []) {
            const disabled = isMoveTargetDisabled(folder.folderTestId, props.folderId);
            result.push({ folder, depth, disabled });
            if (expanded[folder.folderTestId] && !disabled) walk(folder.folderTestId, depth + 1);
        }
    };
    walk(ROOT_KEY, 0);
    return result;
});

const openModal = async () => {
    for (const key of Object.keys(childrenByParent)) delete childrenByParent[key];
    for (const key of Object.keys(expanded)) delete expanded[key];
    selected.value = undefined;
    modal_open.value = true;
    loading.value = true;
    await loadLevel(ROOT_KEY);
    loading.value = false;
};

const closeModal = () => {
    modal_open.value = false;
};

defineExpose({ openModal, closeModal });

const onSelect = (id: string | null) => {
    selected.value = id;
};

const onMove = async () => {
    if (selected.value === undefined) return;
    isMoving.value = true;
    try {
        const result = await ApiFolder.Move(props.folderId, selected.value);
        if (result?.data?.success) {
            message.success(t("folder_move.message.moved"));
            closeModal();
            emit("moved");
        }
    } catch (error) {
        // lỗi (vào chính nó, quá sâu, trùng tên, không đủ quyền) đã hiện toast ở interceptor
        console.log("ERROR: move folder", error);
    } finally {
        isMoving.value = false;
    }
};
</script>
<template>
    <a-modal
        centered
        wrap-class-name="medium-modal"
        :open="modal_open"
        @cancel="closeModal"
    >
        <div class="modal-container">
            <div class="modal-title-container">
                <a-row class="w-100 d-flex align-items-center">
                    <a-col :span="4">
                        <RouterLink @click="closeModal" :to="{ name: '' }">
                            <i class="bx bx-chevron-left navigator-back-button"></i>
                        </RouterLink>
                    </a-col>
                    <a-col class="main-title" :span="20">
                        <span>{{ t("folder_move.title") }}</span>
                    </a-col>
                </a-row>
            </div>
            <div class="move-tree" role="tree">
                <div
                    class="move-row"
                    :class="{ 'move-row--selected': selected === null }"
                    role="treeitem"
                    :aria-selected="selected === null"
                    @click="onSelect(null)"
                >
                    <i class="bx bx-home-alt move-row-icon"></i>
                    <span class="move-row-name">{{ t("folder_move.move_to_root") }}</span>
                </div>
                <a-skeleton v-if="loading" active :paragraph="{ rows: 3 }" />
                <template v-else>
                    <div
                        v-for="row in rows"
                        :key="row.folder.folderTestId"
                        class="move-row"
                        :class="{
                            'move-row--selected': selected === row.folder.folderTestId,
                            'move-row--disabled': row.disabled,
                        }"
                        :style="{ paddingLeft: `${10 + row.depth * 20}px` }"
                        role="treeitem"
                        :aria-selected="selected === row.folder.folderTestId"
                        :aria-disabled="row.disabled"
                        @click="!row.disabled && onSelect(row.folder.folderTestId)"
                    >
                        <button
                            v-if="row.folder.hasChildren && !row.disabled"
                            type="button"
                            class="move-row-toggle"
                            :aria-label="
                                expanded[row.folder.folderTestId]
                                    ? t('folder_move.collapse')
                                    : t('folder_move.expand')
                            "
                            :aria-expanded="!!expanded[row.folder.folderTestId]"
                            @click.stop="toggle(row.folder)"
                        >
                            <i
                                class="bx"
                                :class="
                                    loadingKeys[row.folder.folderTestId]
                                        ? 'bx-loader-alt bx-spin'
                                        : expanded[row.folder.folderTestId]
                                          ? 'bx-chevron-down'
                                          : 'bx-chevron-right'
                                "
                            ></i>
                        </button>
                        <span v-else class="move-row-toggle move-row-toggle--empty"></span>
                        <i class="bx bx-folder move-row-icon"></i>
                        <span class="move-row-name">{{ row.folder.name }}</span>
                    </div>
                    <div v-if="rows.length === 0" class="move-empty">
                        {{ t("folder_move.empty") }}
                    </div>
                </template>
            </div>
        </div>
        <template #footer>
            <a-button
                :loading="isMoving"
                :disabled="selected === undefined"
                class="main-color-btn"
                type="primary"
                @click="onMove"
            >
                {{ t("folder_move.buttons.move") }}
            </a-button>
        </template>
    </a-modal>
</template>
<style scoped>
.move-tree {
    max-height: 50vh;
    overflow-y: auto;
    padding: 4px;
    border: 1px solid var(--content-item-border-color);
    border-radius: var(--ui-r-md);
    background-color: var(--c-surface-subtle);
}

.move-row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    padding: 6px 10px;
    border: 1px solid transparent;
    border-radius: var(--ui-r-sm);
    color: var(--c-text);
    cursor: pointer;
    transition: border-color 0.15s ease-in-out;
}
.move-row:hover {
    border-color: var(--main-color);
}
.move-row--selected {
    border-color: var(--main-color);
    background-color: color-mix(in srgb, var(--main-color) 14%, var(--c-surface));
}
.move-row--disabled {
    cursor: not-allowed;
    opacity: 0.5;
}
.move-row--disabled:hover {
    border-color: transparent;
}

.move-row-toggle {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    border-radius: var(--ui-r-xs);
    background: transparent;
    color: var(--c-text-muted);
    cursor: pointer;
}
.move-row-toggle:hover {
    color: var(--c-primary-text);
}
.move-row-toggle--empty {
    cursor: default;
}

.move-row-icon {
    flex: none;
    font-size: 18px;
    color: var(--c-primary-text);
}
.move-row-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 14px;
}

.move-empty {
    padding: 12px;
    font-size: 13px;
    color: var(--c-text-muted);
}
</style>
