<script setup lang="ts">
import ApiEssaySet from "@/api/ApiEssaySet";
import type { EssaySetListItem } from "@/models/response/essay_set/essaySet";
import Input from "@/shared/components/Common/Input.vue";

import { onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { Modal, message } from "ant-design-vue";

const TAB = { MINE: "mine", PUBLIC: "public" } as const;
type Tab = (typeof TAB)[keyof typeof TAB];

const router = useRouter();
const route = useRoute();
const { t } = useI18n();

const emit = defineEmits(["updateSidebar"]);

const queryToString = (value: unknown, fallback = "") =>
    Array.isArray(value) ? String(value[0] ?? fallback) : String(value ?? fallback);

const loading = ref(false);
const essaySets = ref<EssaySetListItem[]>([]);

const pageParams = reactive({
    tab: (queryToString(route.query.tab) === TAB.PUBLIC ? TAB.PUBLIC : TAB.MINE) as Tab,
    pageNumber: Number(queryToString(route.query.pageNumber)) || 1,
    pageSize: Number(queryToString(route.query.pageSize)) || 10,
    keyword: queryToString(route.query.keyword),
    totalCount: 0,
});

// đồng bộ tab/tìm kiếm/phân trang lên URL (replace, không thêm history) để quay lại từ trang chi tiết vẫn giữ nguyên
const syncUrlQuery = () => {
    if (route.name !== "User_EssaySet") return; // response về muộn khi người dùng đã rời trang
    const query: Record<string, string> = {
        tab: pageParams.tab,
        pageNumber: String(pageParams.pageNumber),
        pageSize: String(pageParams.pageSize),
        keyword: pageParams.keyword,
    };
    const isSame = Object.entries(query).every(
        ([key, value]) => queryToString(route.query[key]) === value,
    );
    if (isSame) return;
    router.replace({ name: "User_EssaySet", query });
};

// chỉ nhận response của request mới nhất (gõ tìm kiếm nhanh / đổi tab liên tục)
let requestSeq = 0;
const getData = async () => {
    const seq = ++requestSeq;
    loading.value = true;
    try {
        const search =
            pageParams.tab === TAB.MINE ? ApiEssaySet.SearchMine : ApiEssaySet.SearchPublic;
        const result = await search({
            pageNumber: pageParams.pageNumber,
            pageSize: pageParams.pageSize,
            keyword: pageParams.keyword,
        });
        if (seq !== requestSeq) return;
        if (result.data.success) {
            const data = result.data.data;
            essaySets.value = data.items;
            pageParams.pageNumber = data.pageNumber;
            pageParams.pageSize = data.pageSize;
            pageParams.totalCount = data.totalCount;

            // trang hiện tại vượt quá tổng số trang (vd: vừa xoá mục cuối) -> lùi về trang cuối rồi tải lại
            if (data.pageNumber > data.totalPages && data.totalCount > 0) {
                pageParams.pageNumber = data.totalPages;
                await getData();
                return;
            }
            syncUrlQuery();
        }
    } catch (error) {
        // lỗi đã hiện toast ở interceptor
        console.log("ERROR: search essay sets: " + error);
    } finally {
        if (seq === requestSeq) loading.value = false;
    }
};

const onTabChange = (tab: Tab) => {
    if (pageParams.tab === tab) return;
    pageParams.tab = tab;
    pageParams.pageNumber = 1;
    getData();
};

let searchTimer: ReturnType<typeof setTimeout> | undefined;
const onSearchChange = () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        pageParams.pageNumber = 1;
        getData();
    }, 300);
};

const onPaginationChange = (page: number, pageSize: number) => {
    pageParams.pageNumber = page;
    pageParams.pageSize = pageSize;
    getData();
};

const onRedirectToDetail = (essaySetId: string) => {
    router.push({ name: "User_EssaySet_Detail", params: { id: essaySetId } });
};

const onRedirectToCreate = () => {
    router.push({ name: "User_EssaySet_Create" });
};

const onRedirectToUpdate = (essaySetId: string) => {
    router.push({ name: "User_EssaySet_Update", params: { id: essaySetId } });
};

const onDelete = (essaySet: EssaySetListItem) => {
    Modal.confirm({
        title: t("essay_sets.delete_title"),
        content: t("essay_sets.delete_content", { name: essaySet.name }),
        okText: t("sidebar.buttons.ok"),
        cancelText: t("sidebar.buttons.cancel"),
        centered: true,
        onOk: async () => {
            const result = await ApiEssaySet.Delete(essaySet.id);
            if (!result.data.success) {
                message.error(t("message.deleted_failed"));
                return;
            }
            message.success(t("message.deleted_successfully"));
            await getData();
        },
    });
};

onBeforeUnmount(() => clearTimeout(searchTimer));

onMounted(async () => {
    emit("updateSidebar", "essay");
    await getData();
});
</script>
<template>
    <div class="page-container">
        <div class="content">
            <div class="content-item essay-card">
                <div class="content-item-title">
                    <div>
                        <span>{{ $t("essay_sets.title") }}</span>
                        <span>{{ $t("essay_sets.sub_title") }}</span>
                    </div>
                </div>
                <div class="essay-toolbar">
                    <div class="navigator-container essay-tabs" role="tablist">
                        <button
                            type="button"
                            role="tab"
                            :aria-selected="pageParams.tab === TAB.MINE"
                            :class="[
                                'navigator-item',
                                'essay-tab',
                                { 'navigator-active': pageParams.tab === TAB.MINE },
                            ]"
                            @click="onTabChange(TAB.MINE)"
                        >
                            {{ $t("essay_sets.tabs.mine") }}
                        </button>
                        <button
                            type="button"
                            role="tab"
                            :aria-selected="pageParams.tab === TAB.PUBLIC"
                            :class="[
                                'navigator-item',
                                'essay-tab',
                                { 'navigator-active': pageParams.tab === TAB.PUBLIC },
                            ]"
                            @click="onTabChange(TAB.PUBLIC)"
                        >
                            {{ $t("essay_sets.tabs.public") }}
                        </button>
                    </div>
                    <div class="essay-search">
                        <Input
                            v-model="pageParams.keyword"
                            :placeholder="t('essay_sets.search_placeholder')"
                            @input="onSearchChange"
                        >
                            <template #icon>
                                <i class="bx bx-search"></i>
                            </template>
                        </Input>
                    </div>
                    <a-button
                        type="primary"
                        size="large"
                        class="main-color-btn essay-create-btn"
                        @click="onRedirectToCreate"
                    >
                        <i class="bx bx-plus"></i>
                        {{ $t("essay_sets.create_button") }}
                    </a-button>
                </div>

                <div class="essay-list">
                    <div v-if="loading">
                        <a-skeleton active></a-skeleton>
                        <a-skeleton active></a-skeleton>
                    </div>
                    <template v-else>
                        <template v-if="essaySets.length > 0">
                            <div
                                v-for="essaySet in essaySets"
                                :key="essaySet.id"
                                class="essay-item"
                                role="link"
                                tabindex="0"
                                @click="onRedirectToDetail(essaySet.id)"
                                @keydown.enter="onRedirectToDetail(essaySet.id)"
                            >
                                <i class="bx bx-edit essay-item-icon"></i>
                                <div class="essay-item-body">
                                    <div class="essay-item-title">{{ essaySet.name }}</div>
                                    <div class="essay-item-description">
                                        {{
                                            essaySet.description || $t("essay_sets.no_description")
                                        }}
                                    </div>
                                    <div class="essay-item-meta">
                                        <span>
                                            <i class="bx bx-message-square-edit"></i>
                                            {{
                                                $t("essay_sets.question_count", {
                                                    count: essaySet.questionCount,
                                                })
                                            }}
                                        </span>
                                        <span v-if="essaySet.answeredCount > 0">
                                            <i class="bx bx-check-circle"></i>
                                            {{
                                                $t("essay_sets.answered_count", {
                                                    count: essaySet.answeredCount,
                                                })
                                            }}
                                        </span>
                                        <span
                                            :class="[
                                                'essay-badge',
                                                essaySet.visibilityMode === 'Public'
                                                    ? 'essay-badge--public'
                                                    : 'essay-badge--private',
                                            ]"
                                        >
                                            {{
                                                $t(
                                                    `essay_sets.visibility.${essaySet.visibilityMode}`,
                                                )
                                            }}
                                        </span>
                                    </div>
                                </div>
                                <div
                                    v-if="pageParams.tab === TAB.MINE"
                                    class="essay-item-actions"
                                    @click.stop
                                    @keydown.enter.stop
                                >
                                    <a-tooltip :title="$t('essay_sets.edit')">
                                        <button
                                            type="button"
                                            class="essay-icon-btn"
                                            :aria-label="$t('essay_sets.edit')"
                                            @click="onRedirectToUpdate(essaySet.id)"
                                        >
                                            <i class="bx bx-pencil"></i>
                                        </button>
                                    </a-tooltip>
                                    <a-tooltip :title="$t('essay_sets.delete')">
                                        <button
                                            type="button"
                                            class="essay-icon-btn essay-icon-btn--danger"
                                            :aria-label="$t('essay_sets.delete')"
                                            @click="onDelete(essaySet)"
                                        >
                                            <i class="bx bx-trash"></i>
                                        </button>
                                    </a-tooltip>
                                </div>
                            </div>
                        </template>
                        <a-empty v-else>
                            <template #description>
                                <span>
                                    {{
                                        pageParams.tab === TAB.MINE && !pageParams.keyword
                                            ? $t("essay_sets.empty_mine")
                                            : $t("essay_sets.empty_public")
                                    }}
                                </span>
                            </template>
                        </a-empty>
                    </template>
                </div>

                <div class="pagination-container">
                    <a-pagination
                        @change="onPaginationChange"
                        v-model:current="pageParams.pageNumber"
                        :total="pageParams.totalCount"
                        :pageSize="pageParams.pageSize"
                        :show-total="
                            (total: number, range: [number, number]) =>
                                `${range[0]}-${range[1]} of ${total} ${t('class_question_set.other.items')}`
                        "
                        show-size-changer
                        class="crud-layout-pagination"
                        :locale="{
                            items_per_page: t('class_index.other.pages'),
                        }"
                    ></a-pagination>
                </div>
            </div>
        </div>
    </div>
</template>
<style scoped>
.essay-card {
    width: 100%;
    max-width: 100%;
    margin: 0;
    padding: 20px;
    box-sizing: border-box;
    border-radius: var(--ui-r-xl);
    box-shadow: none;
}

.essay-toolbar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
    margin-bottom: 16px;
}

.essay-tab {
    border: none;
    background: transparent;
    cursor: pointer;
    font-family: inherit;
    font-weight: 500;
    border-radius: var(--ui-r-xs);
}
.essay-tab.navigator-active {
    background-color: var(--main-color);
}
.essay-tabs {
    border-radius: var(--ui-r-md);
    background-color: var(--c-surface-subtle);
}

.essay-search {
    flex: 1;
    min-width: 200px;
    max-width: 360px;
    margin-left: auto;
}

.essay-create-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 40px;
    padding: 0 16px;
    font-size: 14px;
    font-weight: 600;
    border: none;
    border-radius: var(--ui-r-md);
}
.essay-create-btn i {
    font-size: 18px;
}

.essay-list {
    min-height: 200px;
}

.essay-item {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    box-sizing: border-box;
    margin-bottom: 10px;
    padding: 12px 14px;
    background-color: var(--content-item-background-color);
    border: 1px solid var(--content-item-border-color);
    border-radius: var(--ui-r-md);
    cursor: pointer;
    transition: border-color 0.15s ease-in-out;
}
.essay-item:hover {
    border-color: var(--main-color);
}

.essay-item-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    font-size: 18px;
    background: var(--main-color-theme);
    color: var(--c-primary-text);
}

.essay-item-body {
    flex: 1;
    min-width: 0;
}

.essay-item-title {
    font-size: 15px;
    font-weight: 600;
    overflow-wrap: anywhere;
}

.essay-item-description {
    margin: 2px 0 6px;
    font-size: 13px;
    color: var(--c-text-muted);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
}

.essay-item-meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 14px;
    font-size: 13px;
    color: var(--c-text-muted);
}
.essay-item-meta i {
    margin-right: 4px;
    font-size: 14px;
    vertical-align: middle;
}

.essay-badge {
    padding: 1px 8px;
    font-size: 12px;
    font-weight: 500;
    line-height: 18px;
    border: 1px solid var(--content-item-border-color);
    border-radius: var(--ui-r-xs);
}
.essay-badge--public {
    color: var(--c-success-text);
    background-color: color-mix(in srgb, var(--c-success) 14%, var(--c-surface));
    border-color: color-mix(in srgb, var(--c-success) 40%, var(--c-surface));
}
.essay-badge--private {
    color: var(--c-text-muted);
    background-color: var(--c-surface-subtle);
}

.essay-item-actions {
    display: flex;
    flex-shrink: 0;
    gap: 6px;
}

.essay-icon-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    padding: 0;
    font-size: 18px;
    color: var(--c-text);
    background: transparent;
    border: 1px solid var(--content-item-border-color);
    border-radius: var(--ui-r-md);
    cursor: pointer;
    transition:
        border-color 0.15s ease-in-out,
        color 0.15s ease-in-out;
}
.essay-icon-btn:hover {
    border-color: var(--main-color);
    color: var(--c-primary-text);
}
.essay-icon-btn--danger:hover {
    border-color: var(--c-danger);
    color: var(--c-danger-text);
}

.pagination-container {
    margin-top: 16px;
}

@media (max-width: 575.98px) {
    .essay-card {
        padding: 12px;
    }
    .essay-search {
        max-width: none;
        flex-basis: 100%;
        order: 3;
        margin-left: 0;
    }
    .essay-create-btn {
        flex: 1;
    }
    .essay-item {
        flex-wrap: wrap;
    }
    .essay-item-actions {
        margin-left: auto;
    }
}
</style>
