import { onBeforeUnmount, onMounted, type Ref } from "vue";

/** link ảnh có hạn: quay lại tab sau 10 phút thì tải lại */
export const STALE_AFTER_MS = 10 * 60 * 1000;
/** ảnh lỗi tải: tải lại tối đa 1 lần / phút */
export const IMAGE_RETRY_MS = 60 * 1000;

/**
 * Tải lại dữ liệu (để lấy URL ảnh ký mới) khi quay lại tab sau STALE_AFTER_MS, hoặc khi một ảnh trong `root`
 * tải lỗi (tối đa 1 lần / IMAGE_RETRY_MS). Gọi `markLoaded()` sau mỗi lần tải thành công.
 */
export const useSignedImageRefresh = (root: Ref<HTMLElement | null>, reload: () => unknown) => {
    let lastLoadedAt = Date.now();
    let lastImageRetryAt = 0;

    const markLoaded = () => {
        lastLoadedAt = Date.now();
    };

    const onVisibilityChange = () => {
        if (document.visibilityState !== "visible") return;
        if (Date.now() - lastLoadedAt >= STALE_AFTER_MS) void reload();
    };

    // sự kiện error của <img> không nổi bọt: nghe ở pha capture
    const onImageError = (event: Event) => {
        if ((event.target as HTMLElement | null)?.tagName !== "IMG") return;
        if (Date.now() - lastImageRetryAt < IMAGE_RETRY_MS) return;
        lastImageRetryAt = Date.now();
        void reload();
    };

    onMounted(() => {
        document.addEventListener("visibilitychange", onVisibilityChange);
        root.value?.addEventListener("error", onImageError, true);
    });

    onBeforeUnmount(() => {
        document.removeEventListener("visibilitychange", onVisibilityChange);
        root.value?.removeEventListener("error", onImageError, true);
    });

    return { markLoaded };
};
