<script setup lang="ts">
import { flashcardAutoplay } from "@/services/FlashcardSpeechService";
</script>
<template>
    <label class="flashcard-autoplay-toggle" :title="$t('flashcard.autoplay_hint')">
        <a-switch v-model:checked="flashcardAutoplay" size="small" />
        <span>{{ $t("flashcard.autoplay") }}</span>
    </label>
</template>
<style scoped>
.flashcard-autoplay-toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: var(--c-text-muted);
    cursor: pointer;
    user-select: none;
}
</style>
