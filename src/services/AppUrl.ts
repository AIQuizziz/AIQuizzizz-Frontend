/**
 * App chạy dưới /aiquizziz/ (vite base). Đường dẫn dùng ngoài vue-router (window.location, link chia sẻ,
 * redirect_uri của Google) phải gắn base này vào, router.push thì không cần.
 */
export const appPath = (path: string, base: string = import.meta.env.BASE_URL): string =>
    base.replace(/\/+$/, "") + (path.startsWith("/") ? path : `/${path}`);

/** URL tuyệt đối tới một trang của app, vd link mời vào lớp. */
export const appUrl = (path: string): string => window.location.origin + appPath(path);
