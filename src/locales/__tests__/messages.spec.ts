import { describe, expect, it } from "vitest";
import { baseCompile } from "@intlify/message-compiler";
import en from "../en.json";
import vn from "../vn.json";

// vue-i18n bản production (esm-bundler) biên dịch chuỗi lúc chạy và ném lỗi nếu chuỗi sai cú pháp
// (vd: "@:" là liên kết tin nhắn, "{", "}", "|" chưa thoát). Test này biên dịch mọi chuỗi để bắt sớm.
const flatten = (node: unknown, prefix = ""): Record<string, string> => {
    const out: Record<string, string> = {};
    if (typeof node === "string") {
        out[prefix] = node;
    } else if (Array.isArray(node)) {
        node.forEach((item, i) => Object.assign(out, flatten(item, `${prefix}[${i}]`)));
    } else if (node && typeof node === "object") {
        for (const [key, value] of Object.entries(node)) {
            Object.assign(out, flatten(value, prefix ? `${prefix}.${key}` : key));
        }
    }
    return out;
};

const compileErrors = (messages: Record<string, string>): string[] => {
    const errors: string[] = [];
    for (const [key, source] of Object.entries(messages)) {
        baseCompile(source, {
            jit: true,
            onError: (error) => errors.push(`${key}: ${error.message} (code ${error.code})`),
        });
    }
    return errors;
};

describe("locale messages", () => {
    it.each([
        ["en", en],
        ["vn", vn],
    ])("%s: mọi chuỗi biên dịch được bằng message compiler của vue-i18n", (_name, json) => {
        expect(compileErrors(flatten(json))).toEqual([]);
    });
});
