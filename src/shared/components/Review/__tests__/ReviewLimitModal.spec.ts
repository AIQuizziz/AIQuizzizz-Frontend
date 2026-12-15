import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import i18n from "@/services/i18n";
import ReviewLimitModal from "../ReviewLimitModal.vue";
import ApiReview from "@/api/ApiReview";

vi.mock("@/api/ApiReview", () => ({
    default: { getLimit: vi.fn(), updateLimit: vi.fn(), getSettings: vi.fn() },
}));
vi.mock("ant-design-vue", async (importOriginal) => ({
    ...(await importOriginal<typeof import("ant-design-vue")>()),
    message: { success: vi.fn(), error: vi.fn() },
}));

const getLimit = vi.mocked(ApiReview.getLimit);
const updateLimit = vi.mocked(ApiReview.updateLimit);
const getSettings = vi.mocked(ApiReview.getSettings);

const stubs = {
    "a-modal": {
        props: ["open"],
        template: "<div v-if='open'><slot /><slot name='footer' /></div>",
    },
    "a-button": { template: "<button type='button'><slot /></button>" },
    "a-skeleton": { template: "<div />" },
    "a-input-number": {
        props: ["value"],
        emits: ["update:value"],
        template:
            "<input class='num' :value='value' @input=\"$emit('update:value', $event.target.value === '' ? null : Number($event.target.value))\" />",
    },
};

let wrapper: VueWrapper | null = null;

const render = (
    props: { folderId?: string; questionSetId?: string; title: string } = {
        folderId: "f1",
        title: "TOEIC",
    },
) => {
    wrapper = mount(ReviewLimitModal, { props, global: { plugins: [i18n], stubs } });
    return wrapper;
};
const open = async () => {
    (wrapper!.vm as unknown as { openModal: () => Promise<void> }).openModal();
    await flushPromises();
};
const inputs = () => wrapper!.findAll<HTMLInputElement>("input.num");
const buttonByText = (text: string) => wrapper!.findAll("button").find((b) => b.text() === text)!;

describe("ReviewLimitModal", () => {
    beforeEach(() => {
        i18n.global.locale.value = "vn";
        getLimit.mockReset();
        updateLimit.mockReset();
        getSettings.mockReset();
        getLimit.mockResolvedValue({
            data: {
                success: true,
                data: {
                    folderId: "f1",
                    questionSetId: null,
                    newCardsPerDay: 5,
                    maxReviewsPerDay: null,
                },
            },
        } as never);
        getSettings.mockResolvedValue({
            data: { success: true, data: { newCardsPerDay: 20, maxReviewsPerDay: 200 } },
        } as never);
        updateLimit.mockResolvedValue({ data: { success: true, data: {} } } as never);
    });

    afterEach(() => {
        wrapper?.unmount();
        wrapper = null;
    });

    it("mở modal gọi getLimit theo thư mục và điền sẵn giá trị, kèm dòng nhắc hạn mức chung", async () => {
        render();
        await open();
        expect(getLimit).toHaveBeenCalledWith({ folderId: "f1" });
        expect(inputs()[0].element.value).toBe("5");
        expect(inputs()[1].element.value).toBe("");
        expect(wrapper!.text()).toContain("20");
        expect(wrapper!.text()).toContain("200");
    });

    it("bộ câu hỏi: gọi getLimit và updateLimit theo questionSetId", async () => {
        render({ questionSetId: "q1", title: "Bộ 1" });
        await open();
        expect(getLimit).toHaveBeenCalledWith({ questionSetId: "q1" });
        await buttonByText("Lưu").trigger("click");
        await flushPromises();
        expect(updateLimit).toHaveBeenCalledWith({
            questionSetId: "q1",
            newCardsPerDay: 5,
            maxReviewsPerDay: null,
        });
    });

    it("xoá trắng hai ô rồi lưu gửi cả hai null", async () => {
        render();
        await open();
        await inputs()[0].setValue("");
        await buttonByText("Lưu").trigger("click");
        await flushPromises();
        expect(updateLimit).toHaveBeenCalledWith({
            folderId: "f1",
            newCardsPerDay: null,
            maxReviewsPerDay: null,
        });
    });

    it("nút Xoá hạn mức gửi cả hai null dù ô đang có số", async () => {
        render();
        await open();
        await buttonByText("Xoá hạn mức").trigger("click");
        await flushPromises();
        expect(updateLimit).toHaveBeenCalledWith({
            folderId: "f1",
            newCardsPerDay: null,
            maxReviewsPerDay: null,
        });
        expect(wrapper!.emitted("saved")).toHaveLength(1);
    });

    it("lưu thành công phát saved và đóng modal", async () => {
        render();
        await open();
        await inputs()[1].setValue("50");
        await buttonByText("Lưu").trigger("click");
        await flushPromises();
        expect(updateLimit).toHaveBeenCalledWith({
            folderId: "f1",
            newCardsPerDay: 5,
            maxReviewsPerDay: 50,
        });
        expect(wrapper!.emitted("saved")).toHaveLength(1);
        expect(wrapper!.find("input.num").exists()).toBe(false);
    });

    it("lưu thất bại thì không phát saved và giữ modal mở", async () => {
        updateLimit.mockRejectedValue(new Error("400"));
        render();
        await open();
        await buttonByText("Lưu").trigger("click");
        await flushPromises();
        expect(wrapper!.emitted("saved")).toBeUndefined();
        expect(wrapper!.find("input.num").exists()).toBe(true);
    });

    it("đọc hạn mức thất bại thì đóng modal, không để form trống để lưu", async () => {
        getLimit.mockRejectedValue(new Error("500"));
        render();
        await open();
        expect(wrapper!.find("input.num").exists()).toBe(false);
        expect(updateLimit).not.toHaveBeenCalled();
    });

    it("đọc hạn mức trả success=false thì cũng đóng modal", async () => {
        getLimit.mockResolvedValue({ data: { success: false, data: null } } as never);
        render();
        await open();
        expect(wrapper!.find("input.num").exists()).toBe(false);
        expect(updateLimit).not.toHaveBeenCalled();
    });
});
