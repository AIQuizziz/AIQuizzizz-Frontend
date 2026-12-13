<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";

// Logo ở đầu sidebar: từ 992px layout ẩn thanh Header nên logo chuyển vào đây.
// Ở chế độ drawer (< 992px) Header vẫn có logo nên ẩn bản này (responsive.css).
defineProps<{ to: RouteLocationRaw; compact?: boolean }>();
</script>
<template>
    <RouterLink :to="to" :class="['sidebar-logo', { compact }]" aria-label="AIQuizizz">
        <span aria-hidden="true">{{ compact ? "AQ" : "AIQuizizz" }}</span>
    </RouterLink>
</template>
<style scoped>
.sidebar-logo {
    display: flex;
    align-items: center;
    min-height: 44px;
    padding: 0 12px;
    text-decoration: none;
}
.sidebar-logo.compact {
    justify-content: center;
    padding: 0;
}
.sidebar-logo span {
    font-size: 28px;
    font-weight: 700;
    line-height: 1;
    letter-spacing: -0.3px;
    white-space: nowrap;
    background: var(--brand-gradient-text);
    -webkit-background-clip: text;
    background-clip: text;
    -webkit-text-fill-color: transparent;
}
.sidebar-logo.compact span {
    font-size: 24px;
}
</style>
