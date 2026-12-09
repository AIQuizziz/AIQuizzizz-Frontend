<script setup lang="ts">
// Trang tạm: nội dung thật được làm ở task sau
const emit = defineEmits(["updateSidebar"]);
emit("updateSidebar", "essay");
</script>
<template>
    <div class="page-container">
        <div class="content-item placeholder-card">
            <h1 class="placeholder-title">{{ $t("essay_sets.title") }}</h1>
            <p class="placeholder-text">{{ $t("essay_sets.question.placeholder") }}</p>
            <RouterLink :to="{ name: 'User_EssaySet' }" class="placeholder-back">
                <i class="bx bx-left-arrow-alt"></i>
                {{ $t("essay_sets.back_to_list") }}
            </RouterLink>
        </div>
    </div>
</template>
<style scoped>
.placeholder-card {
    margin-top: 16px;
    padding: 24px;
    border-radius: var(--ui-r-xl);
    box-shadow: none;
}
.placeholder-title {
    font-size: 22px;
    font-weight: 700;
    margin: 0 0 8px;
}
.placeholder-text {
    color: var(--c-text-muted);
    margin-bottom: 12px;
}
.placeholder-back {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--c-primary-text);
    font-weight: 600;
}
</style>
