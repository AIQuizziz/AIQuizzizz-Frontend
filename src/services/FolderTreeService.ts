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
