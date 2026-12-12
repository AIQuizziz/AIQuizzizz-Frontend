import { describe, expect, it } from "vitest";

import {
    canEditFolder,
    formatFolderPath,
    isFolderOwner,
    isMoveTargetDisabled,
} from "@/services/FolderTreeService";

describe("FolderTreeService", () => {
    it("formatFolderPath nối tên bằng dấu ›", () => {
        expect(
            formatFolderPath([
                { id: "1", name: "Tiếng Anh" },
                { id: "2", name: "IELTS" },
            ]),
        ).toBe("Tiếng Anh › IELTS");
    });

    it("formatFolderPath trả chuỗi rỗng khi đường dẫn rỗng hoặc thiếu", () => {
        expect(formatFolderPath([])).toBe("");
        expect(formatFolderPath(undefined)).toBe("");
    });

    it("canEditFolder chỉ đúng với Owner và Editable", () => {
        expect(canEditFolder("ViewOnly")).toBe(false);
        expect(canEditFolder("Editable")).toBe(true);
        expect(canEditFolder("Owner")).toBe(true);
    });

    it("isFolderOwner chỉ đúng với Owner", () => {
        expect(isFolderOwner("Owner")).toBe(true);
        expect(isFolderOwner("Editable")).toBe(false);
        expect(isFolderOwner("ViewOnly")).toBe(false);
    });

    it("isMoveTargetDisabled chỉ vô hiệu chính thư mục đang chuyển", () => {
        expect(isMoveTargetDisabled("a", "a")).toBe(true);
        expect(isMoveTargetDisabled("b", "a")).toBe(false);
    });
});
