<script setup lang="ts">
import ApiFolder from "@/api/ApiFolder";

import { ref, onMounted, reactive, computed, onUpdated, h, watch } from "vue";
import { useI18n } from "vue-i18n";
import Validator from "@/services/Validator";
import ApiReview from "@/api/ApiReview";
import ReviewCountBadge from "@/shared/components/Review/ReviewCountBadge.vue";
import type { ReviewCountItem } from "@/models/response/review/review";
import { fetchFolderReviewCounts } from "@/services/ReviewCountService";

import type {
    Folder,
    FolderDetail,
    FolderPathItem,
    FolderQuestionSet,
} from "@/models/response/folder/folder";
import { canEditFolder, isFolderOwner } from "@/services/FolderTreeService";
import type FolderQuestionSetPageParams from "@/models/request/folder/folderQuestionSetPageParams";

import { useRoute, useRouter } from "vue-router";
import Input from "@/shared/components/Common/Input.vue";
import { Modal, message } from "ant-design-vue";

const route = useRoute();
const router = useRouter();

const { t } = useI18n();
const emit = defineEmits(["updateSidebar"]);

const folderId = computed(() => route.params.id?.toString() || "");
const folderData = ref({
    name: "",
    shareMode: "ViewOnly",
    path: [] as FolderPathItem[],
});
const subFolders = ref<Folder[]>([]);
const canEdit = computed(() => canEditFolder(folderData.value.shareMode));
const isOwner = computed(() => isFolderOwner(folderData.value.shareMode));

const pageParams = reactive({
    pageNumber: route.query.pageNumber || 1,
    pageSize: route.query.pageSize || 10,
    questionSetName: route.query.questionSetName?.toString() || "",
    totalCount: 0,
    statusFilter: false, //serve as a flag to check if pageParams is in url
});

const question_set_data = ref<FolderQuestionSet[]>([]);
const loading = ref(false);
// số câu mới / đến hạn (đã gồm cả cây con) của thư mục này và từng thư mục con: một lần gọi
const review_counts = ref<Record<string, ReviewCountItem>>({});
const currentReviewCounts = computed(() => review_counts.value[folderId.value] ?? null);
let reviewCountsRequest = 0; // chỉ nhận phản hồi của lần gọi mới nhất
const loadReviewCounts = async () => {
    const request = ++reviewCountsRequest;
    const ids = [folderId.value, ...subFolders.value.map((x) => x.folderTestId)];
    // backend nhận tối đa 100 id mỗi lần: chia nhóm, thư mục hiện tại nằm ở nhóm đầu
    const counts = await fetchFolderReviewCounts(ids, async (chunk) => {
        const result = await ApiReview.getCounts([], chunk);
        if (!result.data.success) return [];
        return result.data.data.folders as ReviewCountItem[];
    });
    if (request === reviewCountsRequest) review_counts.value = counts;
};

const onRedirectToReview = (id: string = folderId.value) => {
    router.push({ name: "User_Review", query: { scope: "Folder", id } });
};

const onRedirectToSubFolder = (id: string) => {
    router.push({ name: "User_Folder_Detail", params: { id } });
};

let getDataRequest = 0; // đổi thư mục giữa chừng: bỏ phản hồi của lần gọi cũ
const getData = async () => {
    const request = ++getDataRequest;
    try {
        loading.value = true;
        if (!folderId.value || !Validator.isValidGuid(folderId.value)) {
            router.push({ name: "404" });
            return;
        }

        let result = await ApiFolder.GetAllQuestionSetByLimit(
            folderId.value,
            pageParams as FolderQuestionSetPageParams,
        );
        if (request !== getDataRequest) return;
        if (result.data.success) {
            let resultData: FolderDetail = result.data.data;
            question_set_data.value = resultData.questionSets.items;
            folderData.value = {
                name: resultData.folderName,
                shareMode: resultData.shareMode,
                path: resultData.path ?? [],
            };
            subFolders.value = resultData.subFolders ?? [];
            loadReviewCounts();

            pageParams.pageNumber = resultData.questionSets.pageNumber;
            pageParams.pageSize = resultData.questionSets.pageSize;
            pageParams.totalCount = resultData.questionSets.totalCount;
            if (pageParams.statusFilter) {
                //check if filter is active
                if (
                    pageParams.pageNumber > (resultData.questionSets.totalPages ?? 1) &&
                    pageParams.totalCount > 0
                ) {
                    pageParams.pageNumber = 1;
                    router.push({
                        name: "User_Folder_Detail",
                        params: {
                            id: folderId.value,
                        },
                        query: {
                            pageNumber: 1,
                            pageSize: pageParams.pageSize,
                            questionSetName: pageParams.questionSetName,
                        },
                    });
                } else {
                    router.push({
                        name: "User_Folder_Detail",
                        params: {
                            id: folderId.value,
                        },
                        query: {
                            pageNumber: pageParams.pageNumber,
                            pageSize: pageParams.pageSize,
                            questionSetName: pageParams.questionSetName,
                        },
                    });
                }
                pageParams.statusFilter = !pageParams.statusFilter; //toggle filter status
            }
        }
    } catch (error) {
        console.log("ERROR: GETALLBYLIMIT folder question set: " + error);
    } finally {
        if (request === getDataRequest) loading.value = false;
    }
};

//update when page change (url)
// onUpdated(() => {
//     if (Object.keys(route.query).length === 0) {
//         pageParams.pageNumber = route.query.pageNumber || 1;
//         pageParams.pageSize = route.query.pageSize || 10;
//         pageParams.questionSetName = route.query.questionSetName?.toString() || "";
//         pageParams.statusFilter = true;

//         getData();
//     }
// });

// đổi query (lọc, lật trang) hoặc đổi thư mục (bấm vào thư mục con / đường dẫn) thì nạp lại
watch(
    [() => route.params.id, () => Object.keys(route.query).length],
    ([newId], [oldId]) => {
        if (route.name !== "User_Folder_Detail") return; // đang rời trang
        const folderChanged = newId !== oldId;
        if (folderChanged) {
            folderData.value = { name: "", shareMode: "ViewOnly", path: [] };
            subFolders.value = [];
            review_counts.value = {};
        }
        pageParams.pageNumber = route.query.pageNumber || 1;
        pageParams.pageSize = route.query.pageSize || 10;
        pageParams.questionSetName = route.query.questionSetName?.toString() || "";
        pageParams.statusFilter = !folderChanged;

        getData();
    },
);

// //change when page change (pageParams)
const onPaginationChange = (page: number, pageSize: number) => {
    pageParams.pageNumber = page;
    pageParams.pageSize = pageSize;
    pageParams.statusFilter = true;
    getData();
};

const onRemoveQuestionSet = (questionSetId: string) => {
    Modal.confirm({
        title: t("folder_detail.modal.remove_question_set_warning"),
        content: t("folder_detail.modal.remove_question_set_ins"),
        okText: t("sidebar.buttons.ok"),
        cancelText: t("sidebar.buttons.cancel"),
        onOk: async () => {
            const result = await ApiFolder.DeleteQuestionSet(
                folderId.value.toString(),
                questionSetId,
            );
            if (!result.data.success) {
                message.error(t("message.removed_failed"));
                return;
            }
            message.success(t("message.removed_successfully"));
            await getData();
        },
    });
};

/* delete folder */
const onOpenConfirmDelete = () => {
    Modal.confirm({
        title: t("folder_detail.modal.delete_folder_warning"),
        content: h("div", { style: "color: var(--c-danger-text)" }, [
            t("folder_detail.danger_zone.warning_explain"),
            h("div", { class: "mt-2" }, t("folder_detail.modal.delete_subtree")),
        ]),
        centered: true,
        okText: t("sidebar.buttons.ok"),
        cancelText: t("sidebar.buttons.cancel"),
        onOk: async () => {
            // thư mục cha là cấp áp chót của đường dẫn (nếu người gọi xem được)
            const parent = folderData.value.path[folderData.value.path.length - 2];
            let result = await ApiFolder.DeleteFolder(folderId.value);
            if (!result.data.success) {
                message.error(t("message.deleted_failed"));
                return;
            }
            message.success(t("message.deleted_successfully"));
            if (parent) router.push({ name: "User_Folder_Detail", params: { id: parent.id } });
            else router.push({ name: "User_Folder" });
        },
    });
};

//#region update folder modal

const rules = {
    name: [
        {
            required: true,
            whitespace: true, // chỉ toàn khoảng trắng cũng coi là rỗng
            message: t("message.required"),
            trigger: "change",
        },
        {
            max: 100,
            message: t("message.out_of_range", { max_length: 100 }),
            trigger: "change",
        },
    ],
};

const modal_update_open = ref(false);

const updateFolderFormRef = ref();
const updateFolderFormState = reactive({
    name: folderData.value.name,
});

const openUpdateModal = () => {
    modal_update_open.value = true;
    updateFolderFormState.name = folderData.value.name;
    updateFolderFormRef.value?.validate();
};

const isUpdateLoading = ref(false);
const onUpdateFolder = async () => {
    isUpdateLoading.value = true;
    try {
        await updateFolderFormRef.value?.validate(); //this will throw err to catch
        const name = updateFolderFormState.name.trim();
        if (!name) return; // không gửi PATCH khi tên rỗng
        let result = await ApiFolder.Update(folderId.value.toString(), {
            folderId: folderId.value,
            name,
        });
        if (!result.data.success) {
            message.error(t("message.updated_failed"));
            return;
        }
        message.success(t("message.updated_successfully"));
        modal_update_open.value = false;
        await getData();
    } catch (error) {
        console.log(error);
    } finally {
        isUpdateLoading.value = false;
    }
};
//#endregion

//#region tạo thư mục con
const createRules = {
    folderName: rules.name,
};
const modal_create_open = ref(false);
const createFolderFormRef = ref();
const createFolderFormState = reactive({ folderName: "" });
const isCreateLoading = ref(false);

const openCreateSubFolderModal = () => {
    createFolderFormState.folderName = "";
    modal_create_open.value = true;
};

const onCreateSubFolder = async () => {
    isCreateLoading.value = true;
    try {
        await createFolderFormRef.value.validate(); //this will throw err to catch
        const folderName = createFolderFormState.folderName.trim();
        if (!folderName) return; // không gửi POST khi tên rỗng
        createFolderFormState.folderName = folderName;
        let result = await ApiFolder.Create({ folderName, parentId: folderId.value });
        if (!result.data.success) {
            message.error(t("message.created_failed"));
            return;
        }
        message.success(t("message.created_successfully"));
        modal_create_open.value = false;
        await getData();
    } catch (error) {
        console.log(error);
    } finally {
        isCreateLoading.value = false;
    }
};
//#endregion

//#region chuyển thư mục
import MoveFolderModal from "@/shared/modals/MoveFolderModal.vue";
const moveFolderModalRef = ref<InstanceType<typeof MoveFolderModal> | null>(null);

// chuyển xong: đường dẫn và quyền hiệu lực có thể đổi, nạp lại cả trang
const onFolderMoved = async () => {
    await getData();
};
//#endregion

const onMenuClick = ({ key }: { key: string | number }) => {
    if (key === "rename") openUpdateModal();
    else if (key === "move") moveFolderModalRef.value?.openModal();
    else if (key === "delete") onOpenConfirmDelete();
};

//#region share modal
import ShareModal from "@/shared/modals/ShareModal.vue";
import VISIBILITY from "@/constants/visibility";
const shareModalRef = ref<InstanceType<typeof ShareModal> | null>(null);

const onOpenShareModal = () => {
    shareModalRef.value?.openModal();
};

//#endregion

//#region thêm bộ câu hỏi (của mình / được chia sẻ quyền sửa) vào thư mục
import ChooseQuestionSetModal from "@/shared/modals/ChooseQuestionSetModal.vue";
const questionSetModalRef = ref<InstanceType<typeof ChooseQuestionSetModal> | null>(null);

const addedQuestionSetIds = ref<string[]>([]);
const pendingQuestionSetIds = ref<string[]>([]);

/** lấy id mọi bộ đang nằm trong thư mục (API giới hạn 100 bộ / trang) */
const loadAddedQuestionSetIds = async () => {
    const ids: string[] = [];
    const pageSize = 100;
    try {
        for (let pageNumber = 1; ; pageNumber++) {
            const result = await ApiFolder.GetAllQuestionSetByLimit(folderId.value.toString(), {
                pageNumber,
                pageSize,
                questionSetName: "",
            });
            const questionSets = result?.data?.data?.questionSets;
            if (!result?.data?.success || !questionSets) break;
            ids.push(...questionSets.items.map((x: FolderQuestionSet) => x.questionSetId));
            if (pageNumber * pageSize >= questionSets.totalCount) break;
        }
    } catch (error) {
        console.log("ERROR: load question set ids of folder", error);
    }
    addedQuestionSetIds.value = ids;
};

const onOpenAddQuestionSet = async () => {
    await loadAddedQuestionSetIds();
    questionSetModalRef.value?.openModal();
};

const onAddQuestionSet = async (questionSetId: string) => {
    if (pendingQuestionSetIds.value.includes(questionSetId)) return;
    pendingQuestionSetIds.value.push(questionSetId);
    try {
        const result = await ApiFolder.AddQuestionSet(folderId.value.toString(), questionSetId);
        if (result?.data?.success) {
            message.success(t("folder_detail.message.question_set_added"));
            addedQuestionSetIds.value.push(questionSetId);
            await getData();
        }
    } catch (error) {
        // lỗi (đã có trong thư mục / không có quyền sửa bộ) đã hiện toast ở interceptor
        console.log("ERROR: add question set to folder", error);
    } finally {
        pendingQuestionSetIds.value = pendingQuestionSetIds.value.filter((x) => x !== questionSetId);
    }
};
//#endregion

const onRedirectToDetail = (questionSetId: string) => {
    router.push({
        name: "User_QuestionSet_Detail",
        params: { id: questionSetId },
        // trang chi tiết dùng để giữ mục "Thư mục" trên sidebar và quay lại đúng thư mục này
        query: { folder: folderId.value },
    });
};

onMounted(async () => {
    const sidebarActiveItem = "folder";
    emit("updateSidebar", sidebarActiveItem);

    // await getFolderData();
    await getData();
});
</script>
<template>
    <div class="page-container">
        <div class="title-container">
            <div class="main-title">
                <nav class="folder-path" :aria-label="$t('folder_index.title')">
                    <RouterLink class="folder-path-item" :to="{ name: 'User_Folder' }">
                        {{ $t("folder_index.title") }}
                    </RouterLink>
                    <template v-for="(item, index) in folderData.path" :key="item.id">
                        <span class="folder-path-sep" aria-hidden="true">›</span>
                        <span
                            v-if="index === folderData.path.length - 1"
                            class="folder-path-item folder-path-current"
                            aria-current="page"
                        >
                            {{ item.name }}
                        </span>
                        <RouterLink
                            v-else
                            class="folder-path-item"
                            :to="{ name: 'User_Folder_Detail', params: { id: item.id } }"
                        >
                            {{ item.name }}
                        </RouterLink>
                    </template>
                </nav>
            </div>
            <div class="title-button-container">
                <ReviewCountBadge :counts="currentReviewCounts" />
                <a-button
                    v-if="currentReviewCounts && currentReviewCounts.new + currentReviewCounts.due > 0"
                    type="primary"
                    class="ms-3 main-color-btn"
                    size="large"
                    @click="onRedirectToReview()"
                >
                    <i class="me-2 bx bx-revision"></i>
                    {{ $t("review.start") }}
                </a-button>
                <a-button
                    v-if="canEdit"
                    type="primary"
                    class="ms-3 main-color-btn"
                    size="large"
                    @click="onOpenShareModal"
                >
                    <i class="me-2 bx bx-share-alt"></i>
                    {{ $t("folder_detail.buttons.share_folder") }}
                </a-button>
                <a-button
                    v-if="canEdit"
                    type="primary"
                    class="ms-3 main-color-btn"
                    size="large"
                    @click="onOpenAddQuestionSet"
                >
                    <i class="me-2 bx bx-plus"></i>
                    {{ $t("folder_detail.buttons.add_question_set") }}
                </a-button>
                <a-dropdown v-if="canEdit" :trigger="['click']" placement="bottomRight">
                    <a-button
                        class="ms-3 folder-more-btn"
                        size="large"
                        :aria-label="$t('folder_detail.buttons.more')"
                    >
                        <i class="bx bx-dots-horizontal-rounded"></i>
                    </a-button>
                    <template #overlay>
                        <a-menu @click="onMenuClick">
                            <a-menu-item key="rename">
                                <i class="me-2 bx bx-edit"></i>
                                {{ $t("folder_detail.menu.rename") }}
                            </a-menu-item>
                            <a-menu-item v-if="isOwner" key="move">
                                <i class="me-2 bx bx-transfer"></i>
                                {{ $t("folder_detail.menu.move") }}
                            </a-menu-item>
                            <a-menu-item v-if="isOwner" key="delete" danger>
                                <i class="me-2 bx bx-trash-alt"></i>
                                {{ $t("folder_detail.menu.delete") }}
                            </a-menu-item>
                        </a-menu>
                    </template>
                </a-dropdown>
            </div>
        </div>
        <div class="content">
            <div v-if="canEdit || subFolders.length > 0" class="content-item mb-4">
                <div class="content-item-title section-header">
                    <span>{{ $t("folder_detail.sections.subfolders") }}</span>
                    <a-button
                        v-if="canEdit"
                        class="subfolder-add-btn"
                        @click="openCreateSubFolderModal"
                    >
                        <i class="bx bx-plus"></i>
                        {{ $t("folder_detail.buttons.create_subfolder") }}
                    </a-button>
                </div>
                <div v-if="subFolders.length > 0" class="folder-container">
                    <div
                        class="folder"
                        v-for="folder in subFolders"
                        :key="folder.folderTestId"
                        @click="onRedirectToSubFolder(folder.folderTestId)"
                    >
                        <div class="folder-icon">
                            <div class="folder-top"></div>
                            <div class="folder-body"></div>
                        </div>
                        <div class="folder-name">
                            {{ folder.name }}
                            <div v-if="review_counts[folder.folderTestId]" class="folder-review">
                                <ReviewCountBadge :counts="review_counts[folder.folderTestId]" />
                                <a-button
                                    v-if="
                                        review_counts[folder.folderTestId].new +
                                            review_counts[folder.folderTestId].due >
                                        0
                                    "
                                    size="small"
                                    class="folder-review-btn"
                                    @click.stop="onRedirectToReview(folder.folderTestId)"
                                >
                                    {{ $t("review.start") }}
                                </a-button>
                            </div>
                        </div>
                    </div>
                </div>
                <div v-else-if="!loading" class="subfolder-empty">
                    {{ $t("folder_detail.empty.no_subfolders") }}
                </div>
            </div>
            <div class="content-item">
                <div class="content-item-title">
                    <span>{{ $t("folder_detail.sections.question_sets") }}</span>
                </div>
                <div class="content-item-functions">
                    <div class="filter-container">
                        <div style="width: 300px; padding: 0px">
                            <Input
                                @input="getData"
                                v-model="pageParams.questionSetName"
                                :placeholder="t('folder_detail.search_placeholder')"
                            >
                                <template #icon>
                                    <i class="bx bx-search"></i>
                                </template>
                            </Input>
                        </div>
                    </div>
                </div>
                <template v-if="loading">
                    <a-skeleton :loading="loading"></a-skeleton>
                    <a-skeleton :loading="loading"></a-skeleton>
                    <a-skeleton :loading="loading"></a-skeleton>
                </template>
                <template v-else>
                    <div v-if="question_set_data.length > 0" class="quiz-item-container">
                        <div class="quiz-item" v-for="set in question_set_data" :key="set.questionSetId">
                            <i class="bx bx-book-open quiz-item-icon"></i>
                            <div>
                                <div class="quiz-item-title">
                                    {{ set.name }}
                                </div>
                                <div class="quiz-item-info quiz-info-detail">
                                    <div class="quiz-item-questions">
                                        <i class="bx bx-message-square-edit bx-rotate-270"></i>
                                        {{ $t("dashboards.list_items.quiz.questions", set.numberOfQuestion) }}
                                    </div>
                                    <div class="quiz-item-created-by">
                                        {{ $t("class_question_set.other.created_by") }}
                                        {{ set.createBy }}
                                    </div>
                                </div>
                            </div>
                            <div class="exam-item-actions">
                                <a-button
                                    type="primary"
                                    class="me-3 main-color-btn"
                                    @click="onRedirectToDetail(set.questionSetId)"
                                >
                                    {{ $t("class_question_set.buttons.view") }}
                                </a-button>
                                <i
                                    v-if="canEdit"
                                    class="text-danger bx bx-trash-alt"
                                    @click="onRemoveQuestionSet(set.questionSetId)"
                                ></i>
                            </div>
                        </div>
                    </div>
                    <template v-else>
                        <div class="w-100 d-flex justify-content-center">
                            <a-empty>
                                <template #description>
                                    <span> {{ $t("class_index.other.no_data_matches") }}</span>
                                </template>
                            </a-empty>
                        </div>
                    </template>
                </template>
                <div class="pagination-container">
                    <a-pagination
                        @change="onPaginationChange"
                        v-model:current="pageParams.pageNumber"
                        :total="pageParams.totalCount"
                        :pageSize="pageParams.pageSize"
                        :show-total="
                            (total: any, range: any) =>
                                `${range[0]}-${range[1]} of ${total} ${t('folder_detail.other.items')}`
                        "
                        show-size-changer
                        class="crud-layout-pagination"
                        :locale="{
                            items_per_page: t('folder_index.other.pages'),
                        }"
                    ></a-pagination>
                </div>
            </div>
        </div>
    </div>

    <a-modal
        centered
        wrap-class-name="medium-modal"
        :open="modal_update_open"
        @cancel="modal_update_open = false"
    >
        <div class="modal-container">
            <div class="modal-title-container">
                <a-row class="w-100 d-flex align-items-center">
                    <a-col :span="4">
                        <RouterLink @click="modal_update_open = false" :to="{ name: '' }">
                            <i class="bx bx-chevron-left navigator-back-button"></i>
                        </RouterLink>
                    </a-col>
                    <a-col class="main-title" :span="20">
                        <span>{{ t("folder_detail.modal.create_title") }}</span>
                    </a-col>
                </a-row>
            </div>
            <a-form
                ref="updateFolderFormRef"
                layout="vertical"
                :rules="rules"
                :model="updateFolderFormState"
            >
                <Input
                    :label="'Folder name'"
                    :name="'name'"
                    v-model="updateFolderFormState.name"
                    :placeholder="t('folder_index.modal.create_folder_name_placeholder')"
                    :is-required="true"
                    :max-length="100"
                ></Input>
            </a-form>
        </div>
        <template #footer>
            <a-button
                :loading="isUpdateLoading"
                class="main-color-btn"
                key="submit"
                type="primary"
                @click="onUpdateFolder"
            >
                {{ $t("update_QS.buttons.update") }}
            </a-button>
        </template>
    </a-modal>

    <a-modal
        centered
        wrap-class-name="medium-modal"
        :open="modal_create_open"
        @cancel="modal_create_open = false"
    >
        <div class="modal-container">
            <div class="modal-title-container">
                <a-row class="w-100 d-flex align-items-center">
                    <a-col :span="4">
                        <RouterLink @click="modal_create_open = false" :to="{ name: '' }">
                            <i class="bx bx-chevron-left navigator-back-button"></i>
                        </RouterLink>
                    </a-col>
                    <a-col class="main-title" :span="20">
                        <span>{{ t("folder_detail.modal.create_subfolder_title") }}</span>
                    </a-col>
                </a-row>
            </div>
            <a-form
                ref="createFolderFormRef"
                layout="vertical"
                :rules="createRules"
                :model="createFolderFormState"
            >
                <Input
                    :label="t('folder_index.modal.create_folder_name_label')"
                    :name="'folderName'"
                    v-model:value="createFolderFormState.folderName"
                    :placeholder="t('folder_index.modal.create_folder_name_placeholder')"
                    :is-required="true"
                    :max-length="100"
                ></Input>
            </a-form>
        </div>
        <template #footer>
            <a-button
                :loading="isCreateLoading"
                class="main-color-btn"
                key="submit"
                type="primary"
                @click="onCreateSubFolder"
            >
                {{ t("folder_index.buttons.create") }}
            </a-button>
        </template>
    </a-modal>

    <MoveFolderModal ref="moveFolderModalRef" :folder-id="folderId" @moved="onFolderMoved" />

    <ChooseQuestionSetModal
        ref="questionSetModalRef"
        hide-folder-tab
        :action-label="$t('folder_detail.buttons.add')"
        :added-label="$t('folder_detail.buttons.added')"
        :added-ids="addedQuestionSetIds"
        :pending-ids="pendingQuestionSetIds"
        @open-question-set="onAddQuestionSet"
    />
    <ShareModal
        ref="shareModalRef"
        :id="folderId"
        :name="folderData.name"
        :mode="'folder'"
        :options="[VISIBILITY.PRIVATE]"
        :visibility="VISIBILITY.PRIVATE"
    />
</template>
<style scoped>
.content-item {
    padding: 20px;
}

/* đường dẫn: mỗi cấp bấm được */
.folder-path {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-size: 22px;
    font-weight: 700;
}
.folder-path-item {
    min-width: 0;
    color: var(--c-text-muted);
    text-decoration: none;
    overflow-wrap: anywhere;
}
a.folder-path-item:hover {
    color: var(--c-primary-text);
    text-decoration: underline;
}
.folder-path-current {
    color: var(--c-text);
}
.folder-path-sep {
    color: var(--c-text-muted);
}

.folder-more-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
}
.folder-more-btn i {
    font-size: 20px;
}

.section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
}
.subfolder-add-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--c-primary-text);
    border: none;
    box-shadow: none;
}
.subfolder-empty {
    font-size: 14px;
    color: var(--c-text-muted);
}

/* ô thư mục con: cùng kiểu với trang danh sách thư mục */
.folder-container {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    grid-auto-rows: min-content;
    gap: 12px;
    align-content: start;
    height: auto;
}
.folder {
    flex-direction: row;
    align-items: center;
    justify-content: flex-start;
    gap: 12px;
    min-width: 0;
    margin: 0;
    padding: 12px 14px;
    background-color: var(--content-item-background-color);
    border: 1px solid var(--content-item-border-color);
    border-radius: var(--ui-r-md);
    transition: border-color 0.15s ease-in-out;
}
.folder:hover {
    background-color: var(--content-item-background-color);
    border-color: var(--main-color);
}
.folder-icon {
    flex: none;
    width: 44px;
    height: 32px;
    border-radius: var(--ui-r-xs);
}
.folder-top {
    height: 25%;
    border-radius: var(--ui-r-xs);
    background-color: color-mix(in srgb, var(--main-color) 70%, var(--c-surface));
}
.folder-body {
    height: 88%;
    border-radius: var(--ui-r-xs);
    background: var(--main-color);
}
.folder-review {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-top: 4px;
    font-weight: 400;
}
.folder-review-btn {
    color: var(--main-color);
    border-color: var(--main-color);
}
.folder-name {
    flex: 1;
    width: auto;
    min-width: 0;
    max-width: none;
    margin-top: 0;
    font-size: 14px;
    font-weight: 600;
    text-align: left;
}

.quiz-item {
    margin: 0 0 10px;
    padding: 12px 14px;
    background-color: var(--content-item-background-color);
    border: 1px solid var(--content-item-border-color);
    border-radius: var(--ui-r-md);
    cursor: default;
    transition: border-color 0.15s ease-in-out;
}
.quiz-item:hover {
    border: 1px solid var(--main-color);
    transform: none;
    box-shadow: none;
}
.quiz-item-icon {
    display: flex;
    width: 36px;
    height: 36px;
    justify-content: center;
    align-items: center;
    flex-shrink: 0;
    aspect-ratio: 1/1;
    font-size: 18px;
    border-radius: 50%;
    background: var(--main-color-theme);
    color: var(--c-primary-text);
    margin-right: 12px;
}
.quiz-item-title {
    font-size: 15px;
}
.quiz-item-created-by {
    font-size: 13px;
    color: var(--c-text-muted);
}
.quiz-info-detail {
    margin-top: 4px;
    padding-top: 0;
    font-size: 13px;
    color: var(--c-text-muted);
}
.quiz-info-detail i {
    margin-right: 4px;
}

.exam-item-actions {
    gap: 8px;
}
.exam-item-actions .me-3 {
    margin-right: 0 !important;
}
.exam-item-actions .bx-trash-alt {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    font-size: 18px;
    border-radius: var(--ui-r-md);
    cursor: pointer;
    transition: background-color 0.15s ease-in-out;
}
.exam-item-actions .bx-trash-alt:hover {
    background-color: color-mix(in srgb, var(--c-danger) 14%, var(--c-surface));
}

.text-danger {
    color: var(--c-danger-text) !important;
}
.title-container {
    width: auto;
    flex-wrap: wrap;
    gap: 12px;
}
.title-button-container {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 0;
    margin-right: 36px;
}

.content-item-title {
    align-items: center;
    margin-bottom: 16px;
    font-size: 20px;
}
</style>
