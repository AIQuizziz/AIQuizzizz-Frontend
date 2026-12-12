import { computed, ref } from "vue";

import type { Folder, FolderPathItem } from "@/models/response/folder/folder";

/**
 * Vị trí đang đứng khi đi vào các thư mục con trong hộp chọn thư mục.
 * Rỗng = đang ở danh sách thư mục gốc.
 */
export function useFolderStack() {
    const stack = ref<FolderPathItem[]>([]);

    const currentParentId = computed<string | undefined>(() =>
        stack.value.length > 0 ? stack.value[stack.value.length - 1].id : undefined,
    );

    /** Đi vào thư mục con */
    const enter = (folder: Folder) => {
        stack.value = [...stack.value, { id: folder.folderTestId, name: folder.name }];
    };

    /** Quay lên cấp có chỉ số index (-1 = về danh sách gốc) */
    const goTo = (index: number) => {
        stack.value = stack.value.slice(0, index + 1);
    };

    const reset = () => {
        stack.value = [];
    };

    return { stack, currentParentId, enter, goTo, reset };
}
