import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import QuestionSetLearners from "@/shared/components/QuestionSet/QuestionSetLearners.vue";
import ApiQuestionSet from "@/api/ApiQuestionSet";
import i18n from "@/services/i18n";
import type { QuestionSetLearner } from "@/models/response/question_set/learners";

vi.mock("@/api/ApiQuestionSet", () => ({ default: { GetLearners: vi.fn() } }));

const learner = (patch: Partial<QuestionSetLearner> = {}): QuestionSetLearner => ({
    displayName: "b.learner",
    isMe: false,
    learnCorrect: 2,
    reviewStarted: 2,
    reviewDue: 1,
    lastActivity: "2026-12-16T08:30:00Z",
    ...patch,
});

const respond = (learners: QuestionSetLearner[], totalQuestions = 4) =>
    vi.mocked(ApiQuestionSet.GetLearners).mockResolvedValue({
        data: { success: true, data: { totalQuestions, learners } },
    } as never);

const render = async (locale = "vn") => {
    i18n.global.locale.value = locale as "vn" | "en";
    const wrapper = mount(QuestionSetLearners, {
        props: { questionSetId: "set-1" },
        global: {
            plugins: [i18n],
            stubs: {
                "a-progress": {
                    props: ["percent"],
                    template: "<div class='progress' :data-percent='percent' />",
                },
                "a-skeleton": { template: "<div class='skeleton' />" },
                "a-button": { template: "<button><slot /></button>" },
            },
        },
    });
    await flushPromises();
    return wrapper;
};

describe("QuestionSetLearners", () => {
    beforeEach(() => vi.clearAllMocks());

    it("hiện tên, tiến độ Học x/y, Ôn tập x/y thẻ và số đến hạn", async () => {
        respond([learner()]);
        const wrapper = await render();
        expect(ApiQuestionSet.GetLearners).toHaveBeenCalledWith("set-1");
        const row = wrapper.find(".learner-row");
        expect(row.text()).toContain("b.learner");
        expect(row.find(".learner-cell-learn").text()).toContain("2/4");
        expect(row.find(".learner-cell-review").text()).toContain("2/4");
        expect(row.find(".learner-cell-review .learner-cell-value").text()).toBe(
            "2/4 thẻ · 1 đến hạn",
        );
        expect(row.find(".learner-due").classes()).toContain("is-due");
        expect(row.find(".progress").attributes("data-percent")).toBe("50");
    });

    it("người gọi có nhãn (bạn) / (you)", async () => {
        respond([learner({ isMe: true })]);
        expect((await render("vn")).find(".learner-row").text()).toContain("(bạn)");
        expect((await render("en")).find(".learner-row").text()).toContain("(you)");
    });

    it("tên rỗng: hiện nhãn Người dùng / User, không hiện chuỗi rỗng", async () => {
        respond([learner({ displayName: "" })]);
        expect((await render("vn")).find(".learner-name").text()).toBe("Người dùng");
        expect((await render("en")).find(".learner-name").text()).toBe("User");
    });

    it("không có ai học: hiện chuỗi trống", async () => {
        respond([], 4);
        const vn = await render("vn");
        expect(vn.text()).toContain("Chưa có ai học bộ này");
        expect(vn.find(".learner-row").exists()).toBe(false);
        expect((await render("en")).text()).toContain("No one has studied this set yet");
    });

    it("bộ không có câu nào: không chia cho 0", async () => {
        respond([learner({ learnCorrect: 0, reviewStarted: 0, reviewDue: 0 })], 0);
        const row = (await render()).find(".learner-row");
        expect(row.find(".progress").attributes("data-percent")).toBe("0");
        expect(row.find(".learner-cell-learn").text()).toContain("0/0");
    });

    it("không còn thẻ đến hạn: phần đến hạn không được tô màu nhấn", async () => {
        respond([learner({ reviewDue: 0 })]);
        const row = (await render()).find(".learner-row");
        expect(row.find(".learner-due").classes()).not.toContain("is-due");
    });

    it("tải lỗi: hiện thông báo, không phát loaded, bấm Thử lại thì gọi API lại", async () => {
        vi.mocked(ApiQuestionSet.GetLearners).mockRejectedValueOnce(new Error("500"));
        const wrapper = await render();
        expect(wrapper.text()).toContain("Không tải được danh sách người học");
        expect(wrapper.find(".learner-row").exists()).toBe(false);
        expect(wrapper.emitted("loaded")).toBeUndefined();

        respond([learner()]);
        await wrapper.find(".learners-retry").trigger("click");
        await flushPromises();
        expect(ApiQuestionSet.GetLearners).toHaveBeenCalledTimes(2);
        expect(wrapper.find(".learner-row").exists()).toBe(true);
        expect(wrapper.emitted("loaded")).toEqual([[1]]);
    });

    it("phát loaded với số người", async () => {
        respond([learner(), learner({ displayName: "c" })]);
        const wrapper = await render();
        expect(wrapper.emitted("loaded")).toEqual([[2]]);
    });

    it("đang tải: hiện skeleton rồi thay bằng danh sách", async () => {
        respond([learner()]);
        i18n.global.locale.value = "vn";
        const wrapper = mount(QuestionSetLearners, {
            props: { questionSetId: "set-1" },
            global: {
                plugins: [i18n],
                stubs: {
                    "a-skeleton": { template: "<div class='skeleton' />" },
                    "a-progress": true,
                    "a-button": true,
                },
            },
        });
        expect(wrapper.find(".skeleton").exists()).toBe(true);
        await flushPromises();
        expect(wrapper.find(".skeleton").exists()).toBe(false);
    });

    it("hoạt động gần nhất hiện ngày giờ DD/MM/YYYY HH:mm", async () => {
        respond([learner({ lastActivity: "2026-12-16T08:30:00" })]);
        const wrapper = await render();
        expect(wrapper.find(".learner-cell-activity").text()).toContain("16/12/2026 08:30");
    });
});
