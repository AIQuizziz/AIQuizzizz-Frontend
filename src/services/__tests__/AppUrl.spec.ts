import { afterEach, describe, expect, it, vi } from "vitest";
import { appPath } from "../AppUrl";

describe("appPath", () => {
    afterEach(() => vi.unstubAllEnvs());

    it("gắn base vào đường dẫn trong app", () => {
        expect(appPath("/login", "/aiquizziz/")).toBe("/aiquizziz/login");
        expect(appPath("/user/class/invitation/AB12", "/aiquizziz/")).toBe("/aiquizziz/user/class/invitation/AB12");
    });

    it("trang chủ app giữ dấu / cuối", () => {
        expect(appPath("/", "/aiquizziz/")).toBe("/aiquizziz/");
    });

    it("base / thì giữ nguyên đường dẫn", () => {
        expect(appPath("/login", "/")).toBe("/login");
    });

    it("mặc định lấy base của bản build (BASE_URL)", () => {
        vi.stubEnv("BASE_URL", "/khac/");
        expect(appPath("/login")).toBe("/khac/login");
    });
});
