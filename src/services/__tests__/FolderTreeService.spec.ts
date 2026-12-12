import { describe, expect, it } from "vitest";

import {
    canEditFolder,
    formatFolderPath,
    highestInheritedMode,
    inheritedSourceName,
    isFolderOwner,
    isInheritedShareRow,
    isMoveTargetDisabled,
    shareModeRank,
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

    describe("dòng chia sẻ kế thừa", () => {
        const direct = { userId: "u1", shareMode: "ViewOnly" };
        const fromParent = {
            userId: "u1",
            shareMode: "Editable",
            inheritedFromFolderId: "p1",
            inheritedFromFolderName: "Tiếng Anh",
        };

        it("shareModeRank xếp Owner > Editable > ViewOnly", () => {
            expect(shareModeRank("Owner")).toBeGreaterThan(shareModeRank("Editable"));
            expect(shareModeRank("Editable")).toBeGreaterThan(shareModeRank("ViewOnly"));
        });

        it("isInheritedShareRow nhận dòng có inheritedFromFolderId", () => {
            expect(isInheritedShareRow(direct)).toBe(false);
            expect(isInheritedShareRow({ ...direct, inheritedFromFolderId: null })).toBe(false);
            expect(isInheritedShareRow(fromParent)).toBe(true);
        });

        it("inheritedSourceName ẩn tên khi nguồn là chính thư mục này", () => {
            expect(inheritedSourceName(fromParent, "current")).toBe("Tiếng Anh");
            expect(inheritedSourceName(fromParent, "p1")).toBeNull();
            expect(inheritedSourceName(direct, "current")).toBeNull();
        });

        it("highestInheritedMode lấy mức kế thừa cao nhất của một người", () => {
            const rows = [
                direct,
                fromParent,
                { userId: "u1", shareMode: "ViewOnly", inheritedFromFolderId: "p0" },
                { userId: "u2", shareMode: "Owner", inheritedFromFolderId: "p0" },
            ];
            expect(highestInheritedMode(rows, "u1")).toBe("Editable");
            expect(highestInheritedMode(rows, "u2")).toBe("Owner");
            expect(highestInheritedMode([direct], "u1")).toBeNull();
        });
    });
});
