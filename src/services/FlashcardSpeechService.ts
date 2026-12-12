import { ref, watch } from "vue";
import type { Flashcard } from "@/models/flashcard";
import { safeHttpsUrl } from "@/services/FlashcardService";

/** Tự phát âm mặt trước thẻ từ vựng khi thẻ hiện ra (trang học, trang ôn). Lưu theo trình duyệt, mặc định bật. */
export const AUTOPLAY_STORAGE_KEY = "flashcard_autoplay";

export const readAutoplaySetting = (): boolean => {
    try {
        return localStorage.getItem(AUTOPLAY_STORAGE_KEY) !== "off";
    } catch {
        return true;
    }
};

export const flashcardAutoplay = ref<boolean>(readAutoplaySetting());

watch(flashcardAutoplay, (enabled) => {
    try {
        localStorage.setItem(AUTOPLAY_STORAGE_KEY, enabled ? "on" : "off");
    } catch {
        // chế độ ẩn danh / bị chặn lưu trữ: chỉ giữ trong phiên
    }
});

/** Bỏ thẻ HTML của mặt trước (có thể là văn bản định dạng) để đọc */
export const frontToSpeechText = (front: string | null | undefined): string => {
    if (!front) return "";
    const doc = new DOMParser().parseFromString(front, "text/html");
    return (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
};

/** Ngôn ngữ giọng đọc: ngôn ngữ nguồn của thẻ, mặc định tiếng Anh */
export const speechLang = (card: Flashcard | null | undefined): string => {
    const from = card?.lang?.from?.trim();
    return from ? from : "en";
};

let audio: HTMLAudioElement | null = null;

export const stopPronounce = (): void => {
    audio?.pause();
    audio = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window)
        window.speechSynthesis.cancel();
};

const speak = (text: string, lang: string): void => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    window.speechSynthesis.speak(utterance);
};

/**
 * Phát âm mặt trước: file âm thanh https của thẻ nếu có, không thì giọng đọc của trình duyệt.
 * Trình duyệt chặn tự phát (chưa có thao tác người dùng) thì bỏ qua, không báo lỗi.
 */
export const pronounce = async (
    front: string | null | undefined,
    card: Flashcard | null | undefined,
): Promise<void> => {
    stopPronounce();
    const text = frontToSpeechText(front);
    if (!text) return;
    const url = safeHttpsUrl(card?.back?.audioUrl);
    if (url) {
        try {
            audio = new Audio(url);
            await audio.play();
            return;
        } catch (error) {
            if (error instanceof DOMException && error.name === "NotAllowedError") return;
            // file hỏng / không tải được: đọc bằng giọng trình duyệt
        }
    }
    try {
        speak(text, speechLang(card));
    } catch {
        // trình duyệt không hỗ trợ giọng đọc
    }
};
