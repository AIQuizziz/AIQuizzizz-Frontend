import {
    renderContent,
    sanitizeHtml,
    normalizeTextFormat,
    type RenderOptions,
    type RenderedContent,
} from "@/services/RichContentService";

/**
 * Nội dung tự luận (câu hỏi + câu trả lời) lưu ảnh dưới dạng `media:<guid>`:
 *  - Markdown / PlainText: `![](media:<guid>)` (PlainText: mỗi ảnh một dòng riêng)
 *  - Html (TipTap): `<img src="media:<guid>">`
 * Backend trả kèm `media` (guid -> URL có hạn). Hiển thị / sửa thì đổi sang URL, lưu thì đổi ngược lại.
 */

/** guid (chữ thường) -> presigned URL */
export type MediaMap = Record<string, string>;

export const MEDIA_REF =
    /media:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/g;

const MARKDOWN_IMAGE_REF =
    /!\[[^\]]*\]\(\s*media:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\s*\)/g;
const HTML_IMAGE_REF =
    /<img\b[^>]*\bsrc\s*=\s*["']media:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})["'][^>]*>/gi;

const lookup = (media: MediaMap, guid: string): string | undefined =>
    media[guid] ?? media[guid.toLowerCase()];

/**
 * Thay toàn bộ map (giữ nguyên object reactive) bằng hợp của các nguồn: guid server không còn trả
 * (ảnh bị xoá / vi phạm) thì biến mất thay vì giữ URL cũ
 */
export const replaceMediaMap = (target: MediaMap, ...sources: (MediaMap | null | undefined)[]) => {
    const next: MediaMap = Object.assign({}, ...sources.map((source) => source ?? {}));
    for (const key of Object.keys(target)) if (!(key in next)) delete target[key];
    Object.assign(target, next);
};

/** Bỏ hẳn ảnh không còn trong map (đã xoá / vi phạm / chưa ký được) */
export const stripMissingRefs = (content: string, media: MediaMap): string =>
    content
        .replace(MARKDOWN_IMAGE_REF, (whole, guid: string) => (lookup(media, guid) ? whole : ""))
        .replace(HTML_IMAGE_REF, (whole, guid: string) => (lookup(media, guid) ? whole : ""));

/** media:<guid> -> URL (để hiển thị / nạp vào editor) */
export const toDisplay = (content: string, media: MediaMap): string =>
    stripMissingRefs(content ?? "", media).replace(
        MEDIA_REF,
        (whole, guid: string) => lookup(media, guid) ?? whole,
    );

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// URL ký của một ảnh (img/<guid>.webp|jpg + query), kể cả URL cũ đã hết hạn / đã được ký lại
const SIGNED_IMAGE_URL =
    /https?:\/\/[^\s"'()<>]*?\/img\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\.(?:webp|jpg)(?:\?[^\s"'()<>]*)?/g;

/**
 * URL -> media:<guid> (trước khi gửi lên server). So khớp đúng URL trong map (kể cả dạng `&amp;` của editor),
 * rồi mọi URL ký khác của ảnh (map được làm mới khi editor đang mở -> URL cũ vẫn còn trong nội dung)
 */
export const toStorage = (content: string, media: MediaMap): string => {
    let result = content ?? "";
    for (const [guid, url] of Object.entries(media)) {
        if (!url) continue;
        const variants = Array.from(new Set([url, url.replace(/&/g, "&amp;")]));
        for (const variant of variants) {
            result = result.replace(
                new RegExp(escapeRegExp(variant), "g"),
                `media:${guid.toLowerCase()}`,
            );
        }
    }
    return result.replace(
        SIGNED_IMAGE_URL,
        (_whole, guid: string) => `media:${guid.toLowerCase()}`,
    );
};

const escapeHtml = (text: string) =>
    text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const PLAIN_IMAGE_LINE = /^\s*!\[[^\]]*\]\(\s*(\S+?)\s*\)\s*$/;

const renderPlainText = (content: string): RenderedContent => {
    const html = content
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .map((line) => {
            const match = PLAIN_IMAGE_LINE.exec(line);
            return match ? `<img src="${escapeHtml(match[1])}" alt="">` : escapeHtml(line);
        })
        .join("<br>");
    return { kind: "html", value: sanitizeHtml(html, true) };
};

/** Hiển thị nội dung tự luận (có ảnh). Mọi HTML trả ra đã qua DOMPurify */
export const renderEssayContent = (
    content: string | null | undefined,
    format: string | null | undefined,
    media: MediaMap,
    options: Pick<RenderOptions, "copyLabel" | "copiedLabel"> = {},
): RenderedContent => {
    const display = toDisplay(content ?? "", media);
    const rendered =
        normalizeTextFormat(format) === "PlainText"
            ? renderPlainText(display)
            : renderContent(display, format, { ...options, allowImages: true });
    return keepKnownImages(rendered, media);
};

/**
 * Chỉ giữ ảnh có URL do server ký (có trong map): ảnh từ trang ngoài không qua kiểm duyệt / giới hạn gói,
 * và lộ IP người xem cho bên thứ ba
 */
const keepKnownImages = (rendered: RenderedContent, media: MediaMap): RenderedContent => {
    if (rendered.kind !== "html" || !/<img\b/i.test(rendered.value)) return rendered;
    const allowed = new Set(Object.values(media));
    const template = document.createElement("template");
    template.innerHTML = rendered.value;
    let removed = false;
    template.content.querySelectorAll("img").forEach((img) => {
        if (!allowed.has(img.getAttribute("src") ?? "")) {
            img.remove();
            removed = true;
        }
    });
    return removed ? { kind: "html", value: template.innerHTML } : rendered;
};
