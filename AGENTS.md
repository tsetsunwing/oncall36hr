# oncall36hr UI 合約

玩家畫面跟 Layout G。數值只可以來自 `src/ui/tokens/`。控制項只可以來自 `src/ui/primitives/`（或先改元件，再改 `#/ui-kit`）。不要為按鈕、chip、badge、輸入、彈層另寫一套 class 或 inline style。

`#/creator` 仍用舊的 `--accent`（`#107c67`），這次不遷移。

## Token

- 來源：`src/ui/tokens/tokens.json` → `src/ui/tokens/buildCss.ts` → `src/ui/tokens/tokens.css`。
- 新畫面只用 `--ui-*`。不要寫死 hex、rgb、hsl、`font-size` / `fontSize`、`border-radius` / `borderRadius`。
- `--g-*` 是 Layout G 示範的別名。`--bg`、`--accent`、`--fs-*`、`--mon-*` 是舊畫面別名，數值保持原樣，給未遷移畫面和 `#/creator`。
- 正式監察儀仍是 `--mon-*`（黑底）。Layout G 波形用 `--ui-mon-*` 與 `--ui-wave-*`。不要在 `:root` 把 `--mon-green` 改成 Layout G 綠色。
- 主色是 `--ui-teal: #0d7380`。語義色是 `--ui-tone-neutral|info|warn|danger|success|critical-*`。MEWS 是 `--ui-mews-low|mid|high`。途徑是 `--ui-route-po|iv|ivf|im|sc|neb|sl`。結果旗標是 `--ui-flag-h|l|n`。

## 15 個標準元件

路徑：`src/ui/primitives`。不要在畫面裡重做這些東西。

1. `Button` — `primary` / `secondary` / `ghost` / `danger` / `hud`；`sm` / `md` / `lg`
2. `IconButton` — 必須有 `aria-label`
3. `Chip`、`ChipGroup`、`ChipOverflowSelect` — 常用 3–4 個 chip，其餘用 `▾`
4. `Badge` — `neutral` / `info` / `warn` / `danger` / `success` / `mews` / `route` / `result-flag`
5. `Card` — `floating` / `paper` / `solid`
6. `TextInput`、`TextArea`
7. `Select` — 長清單與 `▾` 觸發
8. `Stepper` — `[−] [數值] [單位 chip] [+]`
9. `ListRow`
10. `Popover`、`CascadeMenu` — 底欄 L1 → L2 → L3
11. `Modal`
12. `Banner` — `info` / `warn` / `danger` / `critical`
13. `Tabs`、`SegmentedControl`
14. `ProgressMeter` — 單袋進度條，以及多袋 `O----O`（例如 2D1S 三點、3D2S 五點）
15. `EmptyState`、`PreviewStrip` — 每張 L3 落單面板底部都要有 MAR 預覽

元件只收預定的 variant、tone、size。不要加任意 `color`、`fontSize` 或 `style`（座標槽位除外）。

## 畫面規則

- 新玩家畫面放在 `src/ui/screens/`（或 `shell`、`overlays`、`layout-g`、`kit`）。這些目錄禁止原生 `<button>`、`<select>`、`<input>`、`<textarea>`。
- 原生標籤只可以出現在 `src/ui/primitives/`。
- 未遷移、仍可使用原生標籤：`src/ui/pages/`、`ward/`、`game/`、`shift/`、`saves/`、`components/`、`frame/`，以及 `src/ui/IconButton.tsx`。不要把新畫面放進這些目錄。
- `src/ui/primitives/` 不可 import `engine`、`ai`、`view`、`storage`、`demo`、`app`，也不可 import 上列功能目錄。可以 import `react`、`lucide-react`、`i18n`、`content`、`src/ui/tokens` 和其他 primitive。
- `src/ui/**` 不可 import `src/demo/**`。
- 落單：短枚舉用 3–4 個 chip；較長的選項用 chip 加 `▾`；數字用 Stepper。單位是獨立尾 chip，不要寫進每個數值裡。
- L2 已選的裝置，不要在 L3 再問一次。
- L3 底部要有全寬確認，以及 `PreviewStrip`。
- 介面 chrome 用書面繁體中文，醫學名詞和縮寫用英文（IV、PO、CBC、MEWS、FiO2、藥名）。角色對白用廣東話。不要把每個標籤都做成中英各一行。
- 先做桌面／平板橫向 16:9，由 `1280×720` 流暢放大到 `2560×1440`。窄的手機直向只顯示旋轉或改用桌面的提示，不要為每塊卡片重做直向版。
- 開局直接進入 `00b Setup`（`ONCALL 36h`、繼續存檔、AI 設定）。樓層是 19 床：Zone A 14 張、Zone B 5 張。
- 沒有 Figma 稿的畫面（復甦、死亡、安全門、交班、回顧、設定、存檔、委派）用這 15 個元件在程式裡組，不要另起視覺語言。

## 要新互動時

先改 `src/ui/primitives` 的對應元件，並在 `#/ui-kit` 展示每個 variant，然後畫面才使用它。不要新增 `.btn`、`.chip`、`.lg-chip`、`.fal-chip` 這類一次性 class，也不要在 `style={{ }}` 寫色號或字級。

`npm run style:check` 會擋住 `src/ui/tokens/` 以外的新色號、字級和圓角。`src/ui/primitives/**` 與任何新檔案都是零容忍。
