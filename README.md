# 排字

一個簡潔嘅字海報工具。喺瀏覽器打字、揀字型同顏色、搬位，然後下載 PNG，可以直接貼去 Instagram 限時動態。

網址（GitHub Pages）：

**https://henma8888.github.io/paizi/**

網頁係靜態嘅。作品同你上傳嘅字型只留喺呢部瀏覽器，唔會上傳到伺服器，亦冇帳戶、冇登入。

Instagram 唔會用你電腦入面嘅字型，所以呢度下載出嚟係一張圖，唔係一段可以複製嘅文字。

## 尺寸

- 限時動態 1080×1920
- 直向貼文 1080×1350
- 正方形 1080×1080
- 橫向 1920×1080

## 下載

撳「下載 PNG」。背景可以係純色，或者透明。檔名會標明尺寸同背景，例如 `排字-限時動態-1080x1920-透明.png`。

## 字型

內置三款，中文同英文都有：

- 昭源黑體（Chiron Hei HK）
- 思源黑體（Noto Sans HK）
- 思源明體（Noto Serif HK）

亦可以上傳自己嘅 ttf、otf、woff 或 woff2。自訂字型會記喺呢部瀏覽器。第一次用內置字型要有網絡；上傳咗嘅字型之後可以離線再用。

## 點用

1. 打開網頁。一開始有張示範海報，可以直接改字。
2. 撳海報上面嘅字拖去想要嘅位置，或者用「左／右／上／下」同「置中」。
3. 改字型、字重、大小、顏色、對齊、行距、字距。
4. 背景揀純色或者透明。
5. 撳「下載 PNG」。

電話都可以用：上面係海報，下面可以捲動去改字。

## 本機開啟

需要 [Node.js](https://nodejs.org/) 18 或以上。

```bash
npm install
npm test
npm run dev
```

瀏覽器打開終端機顯示嘅本機網址即可。

產出靜態檔：

```bash
npm run build
npm run preview
```

`docs/` 就係個靜態網站。GitHub Pages 用 `main` 分支嘅 `/docs` 資料夾。`vite` 嘅 `base` 係 `/paizi/`，對應 https://henma8888.github.io/paizi/ 。改完程式要再跑 `npm run build`，再提交更新咗嘅 `docs/`。

## 私隱

海報內容用 localStorage。上傳嘅字型用 IndexedDB。兩者都只喺你部瀏覽器。呢個專案冇後端、冇帳戶、冇密碼。
