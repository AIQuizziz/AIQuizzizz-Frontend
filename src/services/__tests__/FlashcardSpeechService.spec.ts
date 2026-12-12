import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Flashcard } from "@/models/flashcard";
import {
    AUTOPLAY_STORAGE_KEY,
    frontToSpeechText,
    pronounce,
    readAutoplaySetting,
    speechLang,
} from "@/services/FlashcardSpeechService";

const card = (audioUrl?: string, from?: string): Flashcard => ({
    v: 1,
    back: { meanings: [], audioUrl },
    lang: from ? { from, to: "vi" } : null,
});

describe("FlashcardSpeechService", () => {
    const spoken: { text: string; lang: string }[] = [];
    const played: string[] = [];
    let playImpl: () => Promise<void>;

    beforeEach(() => {
        spoken.length = 0;
        played.length = 0;
        playImpl = () => Promise.resolve();
        localStorage.clear();
        class FakeUtterance {
            text: string;
            lang = "";
            constructor(text: string) {
                this.text = text;
            }
        }
        vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
        vi.stubGlobal("speechSynthesis", {
            cancel: vi.fn(),
            speak: (u: FakeUtterance) => spoken.push({ text: u.text, lang: u.lang }),
        });
        vi.stubGlobal(
            "Audio",
            class {
                src: string;
                constructor(src: string) {
                    this.src = src;
                }
                play() {
                    played.push(this.src);
                    return playImpl();
                }
                pause() {}
            },
        );
    });

    afterEach(() => vi.unstubAllGlobals());

    it("reads the setting, default on", () => {
        expect(readAutoplaySetting()).toBe(true);
        localStorage.setItem(AUTOPLAY_STORAGE_KEY, "off");
        expect(readAutoplaySetting()).toBe(false);
    });

    it("strips html from the front", () => {
        expect(frontToSpeechText("<p>take&nbsp;<b>off</b></p>")).toBe("take off");
        expect(frontToSpeechText(null)).toBe("");
    });

    it("uses the card source language, default english", () => {
        expect(speechLang(card(undefined, "ja"))).toBe("ja");
        expect(speechLang(null)).toBe("en");
    });

    it("plays the https audio file when present", async () => {
        await pronounce("cat", card("https://example.org/cat.ogg"));
        expect(played).toEqual(["https://example.org/cat.ogg"]);
        expect(spoken).toEqual([]);
    });

    it("speaks with the browser voice when there is no audio", async () => {
        await pronounce("cat", card(undefined, "en"));
        expect(played).toEqual([]);
        expect(spoken).toEqual([{ text: "cat", lang: "en" }]);
    });

    it("never plays a non-https url", async () => {
        await pronounce("cat", card("http://example.org/cat.ogg"));
        expect(played).toEqual([]);
        expect(spoken).toHaveLength(1);
    });

    it("falls back to speech when the file fails, stays silent when autoplay is blocked", async () => {
        playImpl = () => Promise.reject(new Error("404"));
        await pronounce("cat", card("https://example.org/cat.ogg"));
        expect(spoken).toHaveLength(1);

        spoken.length = 0;
        playImpl = () => Promise.reject(new DOMException("blocked", "NotAllowedError"));
        await pronounce("cat", card("https://example.org/cat.ogg"));
        expect(spoken).toEqual([]);
    });
});
