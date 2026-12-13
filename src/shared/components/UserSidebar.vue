<script setup lang="ts">
import UserAvatar from "@/shared/components/Common/UserAvatar.vue";
import SidebarLogo from "@/shared/components/SidebarLogo.vue";

import { ref, onBeforeMount, computed, nextTick, onMounted, watch, onBeforeUnmount } from "vue";
import { useAuthStore } from "@/stores/AuthStore";
import { Modal } from "ant-design-vue";
import { useRoute } from "vue-router";
import {
    sidebarOpen,
    isDrawerMode,
    isCompact,
    closeSidebarDrawer,
} from "@/shared/composables/useSidebar";
import { useI18n } from "vue-i18n";

interface type_user {
    id: string;
    email: string;
    gender: boolean;
    image: string;
    fullName: string;
    dob: string;
    roles: string[];
}

// const user = ref<type_user>({
//     id: "",
//     email: "",
//     gender: true,
//     image: "",
//     fullName: "",
//     dob: "",
//     roles: [],
// });

const user = computed(() => authStore.getUserInfo());

const { t } = useI18n();

const { activeItem } = defineProps(["activeItem"]);

// tablet/laptop nhỏ (< 1200px): tự thu gọn thành mini sidebar; < 992px: dùng drawer nên không thu gọn
const isShrinkView = ref(isCompact.value && !isDrawerMode.value);
watch([isCompact, isDrawerMode], ([compact, drawer]) => {
    isShrinkView.value = compact && !drawer;
});

const route = useRoute();
watch(
    () => route.fullPath,
    () => closeSidebarDrawer(),
);
const onKeydown = (e: KeyboardEvent) => {
    if (e.key === "Escape") closeSidebarDrawer();
};
onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => {
    window.removeEventListener("keydown", onKeydown);
    closeSidebarDrawer();
});
// chạm vào một liên kết trong drawer thì đóng drawer (kể cả khi liên kết trỏ về trang hiện tại)
const onSidebarClick = (e: MouseEvent) => {
    if (isDrawerMode.value && (e.target as HTMLElement).closest("a")) closeSidebarDrawer();
};

const toggleSidebar = () => {
    isShrinkView.value = !isShrinkView.value;
};

const authStore = useAuthStore();
const isAdmin = computed(() => {
    // return user.value?.roles?.includes("Administrator",) ?? false;
    return (
        user.value?.roles?.some(
            (role: string) => role === "Administrator" || role === "Moderator",
        ) ?? false
    );
});
onMounted(async () => {});

const onSignOut = () => {
    Modal.confirm({
        title: t("sidebar.popUp.signOut.message"),
        content: t("sidebar.popUp.signOut.content"),
        centered: true,
        okText: t("sidebar.buttons.ok"),
        cancelText: t("sidebar.buttons.cancel"),
        onOk: () => {
            authStore.logOut();
        },
        onCancel: () => {},
    });
};
</script>
<template>
    <div
        v-if="isDrawerMode && sidebarOpen"
        class="sidebar-backdrop"
        aria-hidden="true"
        @click="closeSidebarDrawer"
    ></div>
    <div
        :class="[
            'sidebar-container',
            { shrink: isShrinkView && !isDrawerMode, drawer: isDrawerMode, open: sidebarOpen },
        ]"
        :aria-hidden="isDrawerMode && !sidebarOpen ? 'true' : undefined"
        :inert="isDrawerMode && !sidebarOpen ? true : undefined"
        @click="onSidebarClick"
    >
        <button
            class="sidebar-viewButton"
            type="button"
            :aria-label="isShrinkView ? 'Expand Sidebar' : 'Shrink Sidebar'"
            :aria-expanded="!isShrinkView"
            @click="toggleSidebar"
        >
            <i class="bx bx-left-arrow-alt"></i>
        </button>
        <div class="sidebar-wrapper">
            <SidebarLogo :to="{ name: 'User_Dashboard' }" :compact="isShrinkView" />
            <ul class="sidebar-list">
                <li :class="['sidebar-listItem', { active: activeItem === 'dashboard' }]">
                    <RouterLink :to="{ name: 'User_Dashboard' }">
                        <i class="bx bxs-dashboard"></i>
                        <span class="sidebar-listItemText">
                            {{ $t("sidebar.navigators.dashboards") }}
                        </span>
                    </RouterLink>
                </li>
                <li :class="['sidebar-listItem', { active: activeItem === 'library' }]">
                    <RouterLink :to="{ name: 'User_Library' }">
                        <i class="bx bx-book-open"></i>
                        <span class="sidebar-listItemText">
                            {{ $t("sidebar.navigators.quiz") }}
                        </span>
                    </RouterLink>
                </li>
                <li :class="['sidebar-listItem', { active: activeItem === 'essay' }]">
                    <RouterLink :to="{ name: 'User_EssaySet' }">
                        <i class="bx bx-edit"></i>
                        <span class="sidebar-listItemText">
                            {{ $t("sidebar.navigators.essay") }}
                        </span>
                    </RouterLink>
                </li>
                <li :class="['sidebar-listItem', { active: activeItem === 'folder' }]">
                    <RouterLink :to="{ name: 'User_Folder' }">
                        <i class="bx bxs-folder-open"></i>
                        <span class="sidebar-listItemText">
                            {{ $t("sidebar.navigators.folder") }}
                        </span>
                    </RouterLink>
                </li>
                <li :class="['sidebar-listItem', { active: activeItem === 'schedule' }]">
                    <RouterLink :to="{ name: 'User_Schedule' }">
                        <i class="bx bxs-calendar"></i>
                        <span class="sidebar-listItemText">
                            {{ $t("sidebar.navigators.examSchedule") }}
                        </span>
                    </RouterLink>
                </li>
                <li :class="['sidebar-listItem', { active: activeItem === 'class' }]">
                    <RouterLink :to="{ name: 'User_Class' }">
                        <i class="bx bx-group"></i>
                        <span class="sidebar-listItemText">
                            {{ $t("sidebar.navigators.class") }}
                        </span>
                    </RouterLink>
                </li>
                <a-divider
                    class="divider"
                    orientation="left"
                    orientation-margin="0px"
                    style="margin-bottom: 0px; color: var(--text-color)"
                >
                    {{ $t("sidebar.others.Manage") }}
                </a-divider>
                <a-divider
                    class="divider"
                    style="margin-top: 0px; background-color: var(--border-color-contrast)"
                />

                <li :class="['sidebar-listItem', { active: activeItem === 'settings' }]">
                    <RouterLink :to="{ name: 'User_Settings' }">
                        <i class="bx bx-cog"></i>
                        <span class="sidebar-listItemText">
                            {{ $t("sidebar.navigators.settings") }}
                        </span>
                    </RouterLink>
                </li>
                <li :class="['sidebar-listItem', { active: activeItem === 'guide' }]">
                    <RouterLink :to="{ name: 'guide' }">
                        <i class="bx bx-help-circle"></i>
                        <span class="sidebar-listItemText">
                            {{ $t("guide.short") }}
                        </span>
                    </RouterLink>
                </li>
                <li v-if="isAdmin" :class="['sidebar-listItem']">
                    <RouterLink :to="{ name: 'Admin_Manager_Account' }">
                        <i class="bx bx-cog"></i>
                        <span class="sidebar-listItemText">
                            {{ $t("admin.manage_acc.title") }}
                        </span>
                    </RouterLink>
                </li>
                <li :class="['sidebar-listItem sign-out']" @click="onSignOut">
                    <RouterLink :to="{}">
                        <i class="bx bx-download bx-rotate-270"></i>
                        <span class="sidebar-listItemText">
                            {{ $t("sidebar.buttons.signOut") }}
                        </span>
                    </RouterLink>
                </li>
            </ul>
            <div class="sidebar-profileSection">
                <UserAvatar :avatar-id="user?.avatarId" :size="60" :alt="user?.fullName" />
                <div>
                    <span>{{ user.fullName }}</span>
                    <span class="sign-out-btn" @click="onSignOut">
                        {{ $t("sidebar.buttons.signOut") }}
                        <i class="bx bx-download bx-rotate-270"></i>
                    </span>
                </div>
            </div>
        </div>
    </div>
</template>
<style scoped>
* {
    box-sizing: border-box;
}
</style>
