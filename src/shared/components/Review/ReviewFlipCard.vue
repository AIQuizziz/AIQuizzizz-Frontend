<script setup lang="ts">
import { computed } from "vue";
import type { ReviewCard } from "@/models/response/review/review";
import RichContent from "@/shared/components/Common/RichContent.vue";
import FlashcardBack from "@/shared/components/Flashcard/FlashcardBack.vue";

/**
 * Thẻ từ vựng ở trang ôn: mặt trước là questionText, khi `revealed` thì hiện mặt sau (FlashcardBack) ngay bên dưới,
 * như Anki. Slot mặc định nằm dưới mặt trước (trang ôn đặt media của câu vào đây).
 */
const props = defineProps<{ card: ReviewCard; revealed: boolean }>();

const flashcard = computed(() => props.card.question.questionData?.flashcard ?? null);
</script>

<template>
    <div :class="['review-flip-card', revealed ? 'revealed' : '']">
        <div class="review-flip-front">
            <RichContent
                class="review-flip-term html"
                :content="card.question.questionText"
                :format="card.question.textFormat"
            />
            <slot />
        </div>
        <Transition name="review-flip">
            <div v-if="revealed" class="review-flip-back">
                <FlashcardBack :card="flashcard" />
            </div>
        </Transition>
    </div>
</template>

<style scoped>
.review-flip-card {
    padding: 24px;
    border: 1px solid var(--content-item-border-color);
    border-radius: var(--ui-r-xl);
    background-color: var(--c-surface);
    perspective: 1200px;
}

.review-flip-front {
    text-align: center;
}

.review-flip-term {
    font-size: 26px;
    font-weight: 600;
    line-height: 1.4;
    overflow-wrap: anywhere;
}

.review-flip-back {
    margin-top: 20px;
    padding-top: 16px;
    border-top: 1px solid var(--content-item-border-color);
    transform-origin: top center;
}

.review-flip-enter-active {
    transition:
        transform 0.25s ease,
        opacity 0.25s ease;
}

.review-flip-enter-from {
    opacity: 0;
    transform: rotateX(-70deg);
}

@media (prefers-reduced-motion: reduce) {
    .review-flip-enter-active {
        transition: none;
    }
}
</style>
