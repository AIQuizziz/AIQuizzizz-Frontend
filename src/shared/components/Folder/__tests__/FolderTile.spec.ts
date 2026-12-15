import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import FolderTile from "@/shared/components/Folder/FolderTile.vue";
import i18n from "@/services/i18n";

const render = (counts: { id: string; new: number; due: number } | null, path?: string) => {
    i18n.global.locale.value = "vn";
    return mount(FolderTile, {
        props: { name: "TOEIC", path, counts },
        global: { plugins: [i18n], stubs: { "a-button": { template: "<button><slot /></button>" } } },
    });
};

describe("FolderTile", () => {
    it("có thẻ cần ôn: hiện số đếm và nút Ôn tập trên cùng một dòng", () => {
        const row = render({ id: "f", new: 12, due: 3 }).find(".folder-tile-review");
        expect(row.text()).toContain("Mới 12 · Đến hạn 3");
        expect(row.find(".folder-tile-review-btn").text()).toBe("Ôn tập");
    });

    it("không có gì cần ôn: vẫn có dòng ôn tập (giữ chiều cao) nhưng không có nút", () => {
        const wrapper = render({ id: "f", new: 0, due: 0 });
        expect(wrapper.find(".folder-tile-review").exists()).toBe(true);
        expect(wrapper.find(".folder-tile-review-btn").exists()).toBe(false);
    });

    it("bấm nút Ôn tập chỉ phát review, bấm ô phát open", async () => {
        const wrapper = render({ id: "f", new: 1, due: 0 });
        await wrapper.find(".folder-tile-review-btn").trigger("click");
        expect(wrapper.emitted("review")).toHaveLength(1);
        expect(wrapper.emitted("open")).toBeUndefined();
        await wrapper.find(".folder-tile").trigger("click");
        expect(wrapper.emitted("open")).toHaveLength(1);
    });

    it("nút Hạn mức luôn có (kể cả khi không có gì cần ôn), bấm chỉ phát limits", async () => {
        const wrapper = render({ id: "f", new: 0, due: 0 });
        await wrapper.find(".folder-tile-limits-btn").trigger("click");
        expect(wrapper.emitted("limits")).toHaveLength(1);
        expect(wrapper.emitted("open")).toBeUndefined();
        expect(wrapper.emitted("review")).toBeUndefined();
    });

    it("chưa có số đếm: vẫn có nút Hạn mức, không có nút Ôn tập", async () => {
        const wrapper = render(null);
        expect(wrapper.find(".folder-tile-review").exists()).toBe(true);
        expect(wrapper.find(".folder-tile-review-btn").exists()).toBe(false);
        await wrapper.find(".folder-tile-limits-btn").trigger("click");
        expect(wrapper.emitted("limits")).toHaveLength(1);
    });

    it("hiện đường dẫn thư mục cha khi có", () => {
        expect(render(null, "A › B").find(".folder-tile-path").text()).toBe("A › B");
        expect(render(null).find(".folder-tile-path").exists()).toBe(false);
    });
});
