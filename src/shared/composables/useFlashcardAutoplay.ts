import { onBeforeUnmount, watch } from "vue";
import type { Flashcard } from "@/models/flashcard";
import { flashcardAutoplay, pronounce, stopPronounce } from "@/services/FlashcardSpeechService";

export interface AutoplayTarget {
    /** Đổi khi một thẻ mới hiện ra (id câu + lượt) */
    key: string;
    front: string | null | undefined;
    card: Flashcard | null | undefined;
}

/** Phát âm mặt trước mỗi khi một thẻ từ vựng mới hiện ra; getter trả null khi không phải thẻ từ vựng */
export const useFlashcardAutoplay = (target: () => AutoplayTarget | null): void => {
    watch(
        () => target()?.key ?? null,
        (key) => {
            if (!key) return;
            const current = target();
            if (!current || !flashcardAutoplay.value) return;
            void pronounce(current.front, current.card);
        },
        { immediate: true },
    );
    watch(flashcardAutoplay, (enabled) => {
        if (!enabled) stopPronounce();
    });
    onBeforeUnmount(stopPronounce);
};
