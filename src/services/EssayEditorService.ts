import { convertContent } from "@/services/ContentModeService";
import {
    MEDIA_REF,
    stripMissingRefs,
    toStorage,
    type MediaMap,
} from "@/services/EssayContentService";
import { normalizeTextFormat } from "@/services/RichContentService";

/**
 * Logic thuần của editor tự luận (EssayEditor.vue): chèn ảnh tại con trỏ, đổi chế độ nội dung,
 * chuẩn bị nội dung trước khi gửi lên server. Mọi hàm làm việc trên chuỗi lưu trữ (ảnh là `media:<guid>`).
 */

export type EssayFormat = "PlainText" | "Markdown" | "Html";

export const ESSAY_FORMATS: readonly EssayFormat[] = ["PlainText", "Markdown", "Html"];

export const ESSAY_MAX_LENGTH = 20000;

/** Định dạng không rõ (dữ liệu lạ) coi như văn bản thường, giống mặc định của Backend */
export const toEssayFormat = (format?: string | null): EssayFormat =>
    normalizeTextFormat(format) ?? "PlainText";

/** Câu hỏi mới dùng định dạng của câu cuối trong bộ (người soạn thường giữ một kiểu), bộ rỗng: Rich text */
export const defaultEssayFormat = (questions: ReadonlyArray<{ format: string }>): EssayFormat =>
    questions.length > 0 ? toEssayFormat(questions[questions.length - 1].format) : "Html";

//#region chèn ảnh vào textarea (Markdown / văn bản thường)
export interface InsertResult {
    value: string;
    /** Vị trí con trỏ sau đoạn vừa chèn */
    cursor: number;
}

/**
 * Chèn `![](media:<guid>)` thay cho vùng chọn [start, end), luôn nằm trên một dòng riêng
 * (văn bản thường chỉ nhận ảnh ở dòng riêng). Chỉ thêm xuống dòng khi cần.
 */
export const insertImageRef = (
    text: string,
    start: number,
    end: number,
    guid: string,
): InsertResult => {
    const value = text ?? "";
    const from = Math.max(0, Math.min(start, value.length));
    const to = Math.max(from, Math.min(end, value.length));
    const before = value.slice(0, from);
    const after = value.slice(to);

    const prefix = before.length > 0 && !before.endsWith("\n") ? "\n" : "";
    const suffix = after.startsWith("\n") ? "" : "\n";
    const snippet = `${prefix}![](media:${guid.toLowerCase()})${suffix}`;

    return { value: before + snippet + after, cursor: before.length + snippet.length };
};
//#endregion

//#region đổi chế độ
const escapeHtml = (text: string) =>
    text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const decodeAttribute = (text: string) =>
    text
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&#x27;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&");

const HTML_IMG = /<img\b[^>]*>/gi;
const IMG_SRC = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
const IMG_ALT = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
const MARKDOWN_IMAGE = /!\[([^\]\n]*)\]\(\s*([^)\s]+)\s*\)/g;
// chỉ nhận ảnh đã lưu (media:) hoặc http(s); kiểu khác giữ nguyên là chữ
const KEEPABLE_SRC = /^(media:|https?:\/\/)/i;

interface ImageRef {
    src: string;
    alt: string;
}

// chuỗi chỉ gồm chữ + số: không bị Markdown/HTML escape hay hiểu thành cú pháp
const TOKEN_PREFIX = "EssayImgTok";
const tokenOf = (index: number) => `${TOKEN_PREFIX}${index}x`;
const TOKEN_RE = new RegExp(`${TOKEN_PREFIX}(\\d+)x`, "g");

const markdownImage = ({ src, alt }: ImageRef) =>
    `![${alt.replace(/[[\]\n]/g, "")}](${src.replace(/\s/g, "%20").replace(/\)/g, "%29")})`;

const htmlImage = ({ src, alt }: ImageRef) =>
    `<img src="${escapeHtml(src)}"${alt ? ` alt="${escapeHtml(alt)}"` : ""}>`;

/** Thay mọi <img> bằng token để bộ chuyển HTML -> Markdown (bỏ qua ảnh) không làm mất ảnh */
const protectHtmlImages = (html: string) => {
    const images: ImageRef[] = [];
    const text = html.replace(HTML_IMG, (tag) => {
        const src = IMG_SRC.exec(tag);
        const value = decodeAttribute((src?.[1] ?? src?.[2] ?? src?.[3] ?? "").trim());
        if (!KEEPABLE_SRC.test(value)) return "";
        const alt = IMG_ALT.exec(tag);
        images.push({ src: value, alt: decodeAttribute(alt?.[1] ?? alt?.[2] ?? "") });
        return tokenOf(images.length - 1);
    });
    return { text, images };
};

const protectMarkdownImages = (markdown: string) => {
    const images: ImageRef[] = [];
    const text = markdown.replace(MARKDOWN_IMAGE, (whole, alt: string, src: string) => {
        if (!KEEPABLE_SRC.test(src)) return whole;
        images.push({ src, alt });
        return tokenOf(images.length - 1);
    });
    return { text, images };
};

const restoreTokens = (text: string, images: ImageRef[], render: (image: ImageRef) => string) =>
    text.replace(TOKEN_RE, (whole, index: string) => {
        const image = images[Number(index)];
        return image ? render(image) : whole;
    });

/** Rich text -> Markdown (best-effort của ContentModeService) giữ ảnh dưới dạng `![](src)` */
export const essayHtmlToMarkdown = (html: string): string => {
    const { text, images } = protectHtmlImages(html ?? "");
    return restoreTokens(convertContent(text, "markdown"), images, markdownImage);
};

/** Markdown -> Rich text giữ ảnh dưới dạng `<img src>` (ảnh đứng riêng một đoạn thì bỏ thẻ <p> bao ngoài) */
export const essayMarkdownToHtml = (markdown: string): string => {
    const { text, images } = protectMarkdownImages(markdown ?? "");
    const html = convertContent(text, "rich").replace(
        new RegExp(`<p>\\s*(${TOKEN_PREFIX}\\d+x)\\s*</p>`, "g"),
        "$1",
    );
    return restoreTokens(html, images, htmlImage);
};

const BLOCK_TAGS = new Set([
    "p",
    "div",
    "pre",
    "blockquote",
    "ul",
    "ol",
    "li",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "hr",
    "table",
    "tr",
    "section",
    "article",
]);

/** Rich text -> văn bản thường: mỗi khối một dòng, ảnh thành dòng `![](src)` */
export const essayHtmlToPlainText = (html: string): string => {
    const source = html ?? "";
    if (!source.trim()) return "";
    const document = new DOMParser().parseFromString(source, "text/html");
    let out = "";
    // ngay sau dấu "- " của mục danh sách: khối con (<li><p>) không xuống dòng thêm
    let bulletEnd = -1;
    const newline = () => {
        if (out.length > 0 && !out.endsWith("\n") && out.length !== bulletEnd) out += "\n";
    };
    const walk = (node: Node) => {
        if (node.nodeType === Node.TEXT_NODE) {
            out += node.textContent ?? "";
            return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        const element = node as HTMLElement;
        const tag = element.tagName.toLowerCase();
        if (tag === "br") {
            out += "\n";
            return;
        }
        if (tag === "img") {
            const src = (element.getAttribute("src") ?? "").trim();
            if (!KEEPABLE_SRC.test(src)) return;
            newline();
            out += `${markdownImage({ src, alt: element.getAttribute("alt") ?? "" })}\n`;
            return;
        }
        const isBlock = BLOCK_TAGS.has(tag);
        if (isBlock) newline();
        if (tag === "li") {
            out += "- ";
            bulletEnd = out.length;
        }
        element.childNodes.forEach(walk);
        if (isBlock) newline();
    };
    document.body.childNodes.forEach(walk);
    return out.replace(/\n{3,}/g, "\n\n").trim();
};

const PLAIN_IMAGE_LINE = /^\s*!\[([^\]]*)\]\(\s*(\S+?)\s*\)\s*$/;

/** Văn bản thường -> Rich text: mỗi dòng một đoạn, dòng ảnh thành <img> */
export const essayPlainTextToHtml = (text: string): string => {
    const source = (text ?? "").replace(/\r\n?/g, "\n");
    if (!source.trim()) return "";
    return source
        .split("\n")
        .map((line) => {
            const match = PLAIN_IMAGE_LINE.exec(line);
            if (match && KEEPABLE_SRC.test(match[2])) {
                return htmlImage({ src: match[2], alt: match[1] });
            }
            return `<p>${escapeHtml(line)}</p>`;
        })
        .join("");
};

/**
 * Chuyển nội dung sang chế độ khác:
 *  - Rich text <-> Markdown: bộ chuyển của ContentModeService, giữ ảnh
 *  - Markdown <-> văn bản thường: giữ nguyên chuỗi (cùng cú pháp ảnh `![](...)`)
 *  - Rich text <-> văn bản thường: bỏ / thêm thẻ HTML, giữ chữ và ảnh
 */
export const switchEssayFormat = (content: string, from: EssayFormat, to: EssayFormat): string => {
    const value = content ?? "";
    if (from === to) return value;
    if (from === "Html") {
        return to === "Markdown" ? essayHtmlToMarkdown(value) : essayHtmlToPlainText(value);
    }
    if (to === "Html") {
        return from === "Markdown" ? essayMarkdownToHtml(value) : essayPlainTextToHtml(value);
    }
    return value;
};

/** Đổi chế độ có thể làm mất định dạng (có nội dung và đi qua Rich text, trừ văn bản thường -> Rich text) */
export const switchNeedsConfirm = (content: string, from: EssayFormat, to: EssayFormat): boolean =>
    from !== to &&
    (from === "Html" || (to === "Html" && from === "Markdown")) &&
    !isEssayContentEmpty(content, from);
//#endregion

//#region lưu
/** Có tham chiếu ảnh `media:<guid>` không (MEDIA_REF có cờ g nên tạo regex mới, không dùng lastIndex chung) */
export const hasMediaRef = (content: string | null | undefined): boolean =>
    new RegExp(MEDIA_REF.source, "i").test(content ?? "");

/** Rỗng theo nghĩa của Backend: không có chữ (bỏ thẻ HTML ở Rich text) và không có ảnh */
export const isEssayContentEmpty = (
    content: string | null | undefined,
    format: string | null | undefined,
): boolean => {
    const value = content ?? "";
    if (hasMediaRef(value) || /<img\b/i.test(value)) return false;
    const text =
        toEssayFormat(format) === "Html"
            ? value.replace(/<[^>]*>/g, "").replace(/&nbsp;| /g, " ")
            : value;
    return text.trim().length === 0;
};

/**
 * Chuỗi gửi lên API: URL ảnh -> `media:<guid>` (không bao giờ lưu presigned URL),
 * rồi bỏ tham chiếu không còn trong bản đồ (ảnh đã xoá / vi phạm sẽ bị server từ chối).
 */
export const prepareEssayContentForSave = (content: string, media: MediaMap): string =>
    stripMissingRefs(toStorage(content ?? "", media), media);
//#endregion
