import { fileURLToPath, URL } from "node:url";

import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import vueJsx from "@vitejs/plugin-vue-jsx";
import vueDevTools from "vite-plugin-vue-devtools";
// import nightwatchPlugin from "vite-plugin-nightwatch";

// https://vite.dev/config/
export default defineConfig({
    plugins: [
        vue(),
        vueJsx(),
        vueDevTools(),
        // nightwatchPlugin()
    ],
    resolve: {
        alias: {
            "@": fileURLToPath(new URL("./src", import.meta.url)),
        },
    },
    // đường dẫn app trên tên miền, vd "/aiquizziz/". Bản deploy lấy từ deploy/paths.env (APP_PATH); chạy local thì ở gốc
    base: process.env.VITE_BASE_PATH || "/",
});
