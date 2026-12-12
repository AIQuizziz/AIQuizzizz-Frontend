import type { FolderPathItem } from "@/models/response/folder/folder";

/** Dấu ngăn đường dẫn hiển thị (U+203A, có dấu cách hai bên) */
const PATH_SEPARATOR = " › ";

/** Nối tên các cấp thành đường dẫn hiển thị: "Tiếng Anh › IELTS" */
export function formatFolderPath(path: FolderPathItem[] | null | undefined): string {
    if (!path || path.length === 0) {
        return "";
    }
    return path.map((item) => item.name).join(PATH_SEPARATOR);
}

/** Owner hoặc Editable: được sửa nội dung, thêm thư mục con, chia sẻ */
export function canEditFolder(shareMode: string): boolean {
    return shareMode === "Owner" || shareMode === "Editable";
}

export function isFolderOwner(shareMode: string): boolean {
    return shareMode === "Owner";
}

/**
 * Nút trong hộp "Chuyển thư mục" bị mờ khi là chính thư mục đang chuyển.
 * Con cháu của nó không hiện ra vì nút của nó không mở được.
 */
export function isMoveTargetDisabled(targetId: string, movingId: string): boolean {
    return targetId === movingId;
}

//#region dòng chia sẻ kế thừa (hộp Chia sẻ của thư mục)

/** Dòng chia sẻ của thư mục: dòng kế thừa có inheritedFromFolderId, dòng trực tiếp thì null */
export interface FolderShareRow {
    userId: string;
    shareMode: string;
    inheritedFromFolderId?: string | null;
    inheritedFromFolderName?: string | null;
}

const SHARE_MODE_RANK: Record<string, number> = { ViewOnly: 1, Editable: 2, Owner: 3 };

/** Owner > Editable > ViewOnly; chuỗi lạ xếp thấp nhất */
export function shareModeRank(shareMode: string): number {
    return SHARE_MODE_RANK[shareMode] ?? 0;
}

export function isInheritedShareRow(row: FolderShareRow): boolean {
    return !!row.inheritedFromFolderId;
}

/**
 * Tên thư mục cha cho chữ "từ {tên}". Trả null khi không có tên để hiện:
 * nguồn trùng chính thư mục này nghĩa là người gọi không thấy nguồn thật.
 */
export function inheritedSourceName(row: FolderShareRow, currentFolderId: string): string | null {
    if (!isInheritedShareRow(row)) return null;
    if (row.inheritedFromFolderId === currentFolderId) return null;
    return row.inheritedFromFolderName || null;
}

/** Mức cao nhất mà một người đang kế thừa từ thư mục cha (null nếu không kế thừa gì) */
export function highestInheritedMode(rows: FolderShareRow[], userId: string): string | null {
    let best: string | null = null;
    for (const row of rows) {
        if (row.userId !== userId || !isInheritedShareRow(row)) continue;
        if (best === null || shareModeRank(row.shareMode) > shareModeRank(best)) {
            best = row.shareMode;
        }
    }
    return best;
}

//#endregion
