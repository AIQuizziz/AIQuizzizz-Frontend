import { beforeEach, describe, expect, it } from "vitest";
import {
    renderEssayContent,
    replaceMediaMap,
    toDisplay,
    toStorage,
    type MediaMap,
} from "@/services/EssayContentService";
import { clearRenderCache } from "@/services/RichContentService";

const G1 = "11111111-2222-3333-4444-555555555555";
const G2 = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const URL1 = `https://h.test/img/${G1}.webp?X-Amz-Signature=abc&ttl=60`;
const media: MediaMap = { [G1]: URL1 };

const parse = (html: string) =>
    new DOMParser().parseFromString(`<body>${html}</body>`, "text/html").body;

beforeEach(() => clearRenderCache());

describe("toDisplay", () => {
    it("toDisplay replaces known refs", () => {
        expect(toDisplay(`![](media:${G1})`, media)).toBe(`![](${URL1})`);
        expect(toDisplay(`<p><img src="media:${G1}"></p>`, media)).toBe(
            `<p><img src="${URL1}"></p>`,
        );
    });

    it("toDisplay drops unknown markdown and html refs", () => {
        const markdown = toDisplay(`chữ ![ảnh](media:${G2}) còn`, media);
        expect(markdown).not.toContain("media:");
        expect(markdown).toContain("chữ");
        expect(markdown).toContain("còn");
        const html = toDisplay(`<p>chữ<img src="media:${G2}" alt="x"></p>`, media);
        expect(html).not.toContain("media:");
        expect(html).toBe("<p>chữ</p>");
    });
});

describe("toStorage", () => {
    it("toStorage reverses toDisplay", () => {
        const samples = [
            `Đề bài\n![](media:${G1})\nhết`,
            `# Tiêu đề\n\n![ảnh](media:${G1}) và chữ`,
            `<p>a</p><img src="media:${G1}"><p>b</p>`,
        ];
        for (const sample of samples) {
            expect(toStorage(toDisplay(sample, media), media)).toBe(sample);
        }
    });

    it("toStorage handles html-escaped url from the editor", () => {
        const escaped = URL1.replace(/&/g, "&amp;");
        expect(toStorage(`<p><img src="${escaped}"></p>`, media)).toBe(
            `<p><img src="media:${G1}"></p>`,
        );
    });

    it("leaves foreign urls untouched", () => {
        expect(toStorage("![](https://other.test/a.png)", media)).toBe(
            "![](https://other.test/a.png)",
        );
    });
});

describe("renderEssayContent", () => {
    it("renderEssayContent PlainText renders image line and escapes text", () => {
        const rendered = renderEssayContent(`<b>x</b>\n![](media:${G1})`, "PlainText", media);
        expect(rendered.kind).toBe("html");
        expect(rendered.value).toContain("&lt;b&gt;");
        const images = parse(rendered.value).querySelectorAll("img");
        expect(images).toHaveLength(1);
        expect(images[0].getAttribute("src")).toBe(URL1);
    });

    it("renders markdown and html images", () => {
        expect(
            parse(renderEssayContent(`a ![](media:${G1})`, "Markdown", media).value).querySelector(
                "img",
            ),
        ).not.toBeNull();
        expect(
            parse(
                renderEssayContent(`<p>a<img src="media:${G1}"></p>`, "Html", media).value,
            ).querySelector("img"),
        ).not.toBeNull();
    });

    it("renderEssayContent blocks data: and javascript: img src", () => {
        for (const format of ["Html", "Markdown", "PlainText"]) {
            for (const src of ["data:image/png;base64,AAAA", "javascript:alert(1)"]) {
                const content = format === "Html" ? `<p>t<img src="${src}"></p>` : `![](${src})`;
                const body = parse(renderEssayContent(content, format, media).value);
                expect(body.querySelector("img")).toBeNull();
            }
        }
    });
});

describe("external images", () => {
    const EVIL = "https://evil.test/pixel.png";

    it("drops images that are not media refs in every format", () => {
        const md = renderEssayContent(`a\n\n![](${EVIL})\n\n![](media:${G1})`, "Markdown", media);
        const html = renderEssayContent(
            `<p>a</p><img src="${EVIL}"><img src="media:${G1}">`,
            "Html",
            media,
        );
        const plain = renderEssayContent(`a\n![](${EVIL})\n![](media:${G1})`, "PlainText", media);
        for (const rendered of [md, html, plain]) {
            const imgs = [...parse(rendered.value).querySelectorAll("img")];
            expect(imgs.map((img) => img.getAttribute("src"))).toEqual([URL1]);
        }
    });
});

describe("toStorage with stale URLs", () => {
    it("maps any signed URL of an image key back to media:<guid>", () => {
        const stale = `https://h.test/img/${G1}.webp?X-Amz-Signature=old&ttl=1`;
        expect(toStorage(`<img src="${stale.replace(/&/g, "&amp;")}">`, media)).toBe(
            `<img src="media:${G1}">`,
        );
        expect(toStorage(`![](https://h.test/b/img/${G2.toUpperCase()}.jpg?a=b)`, {})).toBe(
            `![](media:${G2})`,
        );
    });
});

describe("replaceMediaMap", () => {
    it("keeps the same object, drops keys no source has any more", () => {
        const target: MediaMap = { [G1]: "old", [G2]: "gone" };
        const same = target;
        replaceMediaMap(target, { [G1]: "upload" }, { [G1]: "new" }, null);
        expect(same).toBe(target);
        expect(target).toEqual({ [G1]: "new" });
    });
});
