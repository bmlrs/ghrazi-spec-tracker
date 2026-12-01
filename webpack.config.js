const path = require("path");

module.exports = {
    context: path.resolve(__dirname),
    entry: { "main": "./src/index.ts" },
    output: {
        path: path.resolve(__dirname, "dist"),
        library: { type: "umd", name: "GhraziSpecTracker" }
    },
    devtool: false,
    mode: "development",
    externals: ["sharp", "canvas", "electron/common"],
    resolve: { extensions: [".wasm", ".tsx", ".ts", ".mjs", ".jsx", ".js"] },
    module: {
        rules: [
            // .data.png must be excluded here so the imagedata-loader rule below handles it
            { test: /\.(png|jpg|jpeg|gif|webp)$/, exclude: /\.data\.png$/, type: "asset/resource", generator: { filename: "[base]" } },
            { test: /\.(ogg|wav|mp3)$/, type: "asset/resource", generator: { filename: "[base]" } },
            { test: /\.tsx?$/, loader: "ts-loader" },
            { test: /\.(html|json)$/, type: "asset/resource", generator: { filename: "[base]" } },
            { test: /\.data\.png$/, loader: "alt1/imagedata-loader", type: "javascript/auto" },
        ]
    }
};
