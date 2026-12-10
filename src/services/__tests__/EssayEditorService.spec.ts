import { describe, expect, it } from "vitest";
import {
    defaultEssayFormat,
    essayHtmlToMarkdown,
    essayHtmlToPlainText,
    essayMarkdownToHtml,
    essayPlainTextToHtml,
    hasMediaRef,
    insertImageRef,
    isEssayContentEmpty,
    prepareEssayContentForSave,
    switchEssayFormat,
    switchNeedsConfirm,
    toEssayFormat,
} from "@/services/EssayEditorService";
import type { MediaMap } from "@/services/EssayContentService";

const G1 = "11111111-2222-3333-4444-555555555555";
const G2 = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const URL1 = `https://h.test/img/${G1}.webp?X-Amz-Signature=abc&ttl=60`;
const media: MediaMap = { [G1]: URL1 };

const parse = (html: string) =>
    new DOMParser().parseFromString(`<body>${html}</body>`, "text/html").body;

describe("toEssayFormat / defaultEssayFormat", () => {
    it("normalizes known formats and falls back to PlainText", () => {
        expect(toEssayFormat("markdown")).toBe("Markdown");
        expect(toEssayFormat("HTML")).toBe("Html");
        expect(toEssayFormat("weird")).toBe("PlainText");
        expect(toEssayFormat(null)).toBe("PlainText");
    });

    it("uses the last question's format, Html for an empty set", () => {
        expect(defaultEssayFormat([])).toBe("Html");
        expect(defaultEssayFormat([{ format: "Html" }, { format: "Markdown" }])).toBe("Markdown");
    });
});

describe("insertImageRef", () => {
    const ref = `![](media:${G1})`;

    it("inserts on its own line in the middle of a line", () => {
        const result = insertImageRef("abcdef", 3, 3, G1);
        expect(result.value).toBe(`abc\n${ref}\ndef`);
        expect(result.cursor).toBe(`abc\n${ref}\n`.length);
    });

    it("does not add extra newlines at the start or before an existing line break", () => {
        expect(insertImageRef("", 0, 0, G1).value).toBe(`${ref}\n`);
        expect(insertImageRef("ab\ncd", 3, 3, G1).value).toBe(`ab\n${ref}\ncd`);
        // con trỏ ở dòng trống: ảnh chiếm luôn dòng đó
        expect(insertImageRef("ab\n\ncd", 3, 3, G1).value).toBe(`ab\n${ref}\ncd`);
    });

    it("replaces the selection and clamps out-of-range positions", () => {
        expect(insertImageRef("abXXcd", 2, 4, G1).value).toBe(`ab\n${ref}\ncd`);
        expect(insertImageRef("ab", 10, 20, G1).value).toBe(`ab\n${ref}\n`);
    });

    it("lowercases the guid", () => {
        expect(insertImageRef("", 0, 0, G2.toUpperCase()).value).toBe(`![](media:${G2})\n`);
    });
});

describe("switchEssayFormat", () => {
    it("keeps the string between Markdown and PlainText", () => {
        const text = `**a**\n![](media:${G1})`;
        expect(switchEssayFormat(text, "Markdown", "PlainText")).toBe(text);
        expect(switchEssayFormat(text, "PlainText", "Markdown")).toBe(text);
        expect(switchEssayFormat(text, "Html", "Html")).toBe(text);
    });

    it("keeps images when converting Html -> Markdown", () => {
        const markdown = essayHtmlToMarkdown(
            `<p><strong>Đề</strong></p><img src="media:${G1}"><p>tiếp</p>`,
        );
        expect(markdown).toBe(`**Đề**\n\n![](media:${G1})\n\ntiếp`);
    });

    it("keeps an image-only Html content", () => {
        expect(essayHtmlToMarkdown(`<img src="media:${G1}">`)).toBe(`![](media:${G1})`);
    });

    it("drops unsafe image sources when converting", () => {
        expect(essayHtmlToMarkdown(`<p>a</p><img src="javascript:alert(1)">`)).toBe("a");
    });

    it("keeps images when converting Markdown -> Html (block image without wrapping <p>)", () => {
        const html = essayMarkdownToHtml(`Đề **bài**\n\n![](media:${G1})\n\nhết`);
        expect(html).toContain(`<img src="media:${G1}">`);
        expect(html).not.toMatch(/<p>\s*<img/);
        const body = parse(html);
        expect(body.querySelector("strong")?.textContent).toBe("bài");
        expect(body.querySelectorAll("img")).toHaveLength(1);
    });

    it("round-trips Html -> Markdown -> Html keeping images", () => {
        const html = `<p>a</p><img src="media:${G1}"><p>b</p>`;
        const back = essayMarkdownToHtml(essayHtmlToMarkdown(html));
        expect(back).toContain(`<img src="media:${G1}">`);
        expect(parse(back).textContent?.replace(/\s/g, "")).toBe("ab");
    });

    it("converts Html -> PlainText with images on their own line", () => {
        expect(
            essayHtmlToPlainText(
                `<p>Một <strong>hai</strong></p><img src="media:${G1}"><ul><li><p>x</p></li></ul>`,
            ),
        ).toBe(`Một hai\n![](media:${G1})\n- x`);
    });

    it("converts PlainText -> Html escaping text and turning image lines into <img>", () => {
        const html = essayPlainTextToHtml(`a <b>\n![](media:${G1})\nc`);
        expect(html).toBe(`<p>a &lt;b&gt;</p><img src="media:${G1}"><p>c</p>`);
    });

    it("dispatches by direction", () => {
        expect(switchEssayFormat(`<p>x</p>`, "Html", "PlainText")).toBe("x");
        expect(switchEssayFormat("x", "PlainText", "Html")).toBe("<p>x</p>");
        expect(switchEssayFormat("**x**", "Markdown", "Html")).toContain("<strong>x</strong>");
        expect(switchEssayFormat("<p><em>x</em></p>", "Html", "Markdown")).toBe("*x*");
    });
});

describe("switchNeedsConfirm", () => {
    it("asks only when content exists and formatting may be lost", () => {
        expect(switchNeedsConfirm("<p>x</p>", "Html", "Markdown")).toBe(true);
        expect(switchNeedsConfirm("<p>x</p>", "Html", "PlainText")).toBe(true);
        expect(switchNeedsConfirm("**x**", "Markdown", "Html")).toBe(true);
        expect(switchNeedsConfirm("x", "PlainText", "Html")).toBe(false);
        expect(switchNeedsConfirm("x", "Markdown", "PlainText")).toBe(false);
        expect(switchNeedsConfirm("<p></p>", "Html", "Markdown")).toBe(false);
        expect(switchNeedsConfirm("", "Markdown", "Html")).toBe(false);
    });
});

describe("isEssayContentEmpty / hasMediaRef", () => {
    it("treats whitespace and empty editor html as empty", () => {
        expect(isEssayContentEmpty("   \n", "PlainText")).toBe(true);
        expect(isEssayContentEmpty("<p></p><p>&nbsp;</p>", "Html")).toBe(true);
        expect(isEssayContentEmpty("<p>x</p>", "Html")).toBe(false);
    });

    it("an image alone is not empty", () => {
        expect(isEssayContentEmpty(`![](media:${G1})`, "Markdown")).toBe(false);
        expect(isEssayContentEmpty(`<img src="media:${G1}">`, "Html")).toBe(false);
    });

    it("hasMediaRef does not keep regex state between calls", () => {
        const text = `![](media:${G1})`;
        expect(hasMediaRef(text)).toBe(true);
        expect(hasMediaRef(text)).toBe(true);
        expect(hasMediaRef("media:123")).toBe(false);
    });
});

describe("prepareEssayContentForSave", () => {
    it("never sends a presigned url and drops refs missing from the map", () => {
        const escaped = URL1.replace(/&/g, "&amp;");
        const html = `<p>a</p><img src="${escaped}"><img src="media:${G2}">`;
        expect(prepareEssayContentForSave(html, media)).toBe(`<p>a</p><img src="media:${G1}">`);

        const markdown = `x ![](${URL1}) ![](media:${G2}) y`;
        const saved = prepareEssayContentForSave(markdown, media);
        expect(saved).toBe(`x ![](media:${G1})  y`);
        expect(saved).not.toContain("https://");
    });
});
