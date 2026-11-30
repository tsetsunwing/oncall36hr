# content-review

這些是「交出去覆核」的試算表，不是遊戲直接讀的檔案。遊戲讀的是 `src/content/data/`。

匯出嘅 CSV 一律用 UTF-8 並帶 BOM，Excel 直接開中文不會變亂碼。匯入時兩種（有 BOM 或冇 BOM）都接受；寫回 `src/content/data` 時保留原檔嘅 BOM 狀態。

每張表第一行是欄名，下面有一至幾行範例，可以直接改成你的答案或刪掉。範例數字是佔位，未經臨床審核。

## 可以直接匯入的三張

| 檔案                | 對應模板頁      | 匯出指令                 | 匯入指令                        |
| ------------------- | --------------- | ------------------------ | ------------------------------- |
| `drug-review.csv`   | 第七節 藥物覆核 | `npm run content:drugs`  | `npm run content:import:drugs`  |
| `case-review.csv`   | 第六節 病例     | `npm run content:cases`  | `npm run content:import:cases`  |
| `rounds-topics.csv` | 巡房題          | `npm run content:rounds` | `npm run content:import:rounds` |

一次過匯入三張：`npm run content:import`（任何一張有錯，三張都唔會寫）。

### 安全規則

- **先驗證、後寫入**：只要有一行出錯，所有檔案都唔會改。錯誤逐行列出檔案、行號同原因，行號係試算表嘅實際行（欄名係第 1 行，備註入面有換行都會計算）。
- **寫入前備份**：舊檔會複製到 `.content-kit-backup/<時間>/`（已加入 `.gitignore`）。要還原就把備份檔複製返去。
- **預覽**：任何指令加 `--dry-run` 只會列出新增、更新、不變嘅行，唔寫檔。例：`npm run content:import -- --dry-run`。
- **匯出唔會靜靜覆蓋**：覆核表已存在時匯出會拒絕；要用最新資料重新產生就加 `--force`（會先備份舊的覆核表）。
- **空白唔會覆蓋原值**：巡房題嘅空白欄保留原題目、原要點、原關鍵字；藥物 ACTIVE 列嘅空白欄會報錯，唔會寫成空白。
- **未改動嘅列原樣保留**：`drug-effect-overrides.csv` 入面 EXAMPLE 等非 ACTIVE 列同未改動嘅 ACTIVE 列都唔會變。重複匯入同一份覆核表第二次會顯示「冇需要改動」，唔寫檔、唔建新備份。

### 藥物欄名（`drug-review.csv`）

匯出與匯入統一用下面呢組欄名，同 `drug-effect-overrides.csv` 一致：

`usual_dose_min`、`usual_dose_max`、`dose_unit`、`ordinary_routes`、`delta_sbp`、`delta_hr`、`delta_rr`、`delta_temp_c`、`sets_flags`、`status`、`note`

舊版覆核表用過 `dose_min`、`dose_max`、`routes`。匯入時仍會讀取，規則如下：

- 只有舊欄名：照用。
- 新舊欄名都有值，而且一樣：照用。
- 新舊欄名都有值，但唔一樣：報錯（例如 `usual_dose_min 同 dose_min 兩欄都有值但唔同`），請只留一欄。
- 一邊空白、一邊有值：用有值嗰邊。

舊版匯出一直係空白嘅原因：舊程式用 `parseCsv` 讀類別表，但 `parseCsv` 會把欄名轉成內部鍵（例如 `usualDoseMin`），所以用 `usual_dose_min` 取值一律係 `undefined`，類別預設值冇寫入。而家已修正，匯出會填入類別預設值（只係佔位，未經覆核，要改 `status` 先會生效）。

### 藥物 ACTIVE 列要求

| 欄                                                  | 規則                                                                                   |
| --------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `name`                                              | 必須同 `treatment-drugs.json` 嘅藥名完全一致（唔分大小寫）；同一隻藥只可一個 ACTIVE 列 |
| `usual_dose_min`、`usual_dose_max`                  | 必填、數字、唔可以係負數，下限唔可以大過上限                                           |
| `dose_unit`                                         | 必填，只可以係 `mg`、`g`、`microgram`、`mL`、`mmol`、`unit`                            |
| `ordinary_routes`                                   | 必填，用 `\|` 分隔，只可以係 `PO`、`IV`、`IV Infusion`、`IM`、`SC`、`SL`、`NEB`、`IO`  |
| `delta_sbp`、`delta_hr`、`delta_rr`、`delta_temp_c` | 必填、數字；無變化請填 `0`，唔可以留空                                                 |
| `sets_flags`                                        | 可留空；多個用 `\|` 分隔，只可用小寫英文、數字、點、底線、減號（例如 `ppi.iv`）        |
| `status`                                            | 只可以係 `ACTIVE`、`PROVISIONAL`、`EXAMPLE`，或留空；只有 `ACTIVE` 會導入              |

非 ACTIVE 列唔會被驗證，亦唔會寫入。

撤銷已導入嘅覆寫：匯入只會新增或更新 ACTIVE 列，唔會刪除。要撤銷，直接喺 `src/content/data/drug-effect-overrides.csv` 把該列改成 `PROVISIONAL` 或 `EXAMPLE`，或刪除該列；然後跑 `npm run content:validate`。

### 病例（`case-review.csv`）

病例表**冇**年齡同性別欄：每個病人開局由遊戲隨機抽（範圍同女性比例見 `src/content/config/config.json` 嘅 `patient.demographics`）。舊覆核表仍有 `age`、`sex` 欄時會忽略並提示。

`cases:import` 只新增病例，唔會更新現有病例（`case_id` 已存在就跳過）。`code` 只可以係 `FULL` 或 `DNR`；`diagnosis_id` 要喺下面「兩個容易踩的洞」嘅名單入面。

### 巡房題（`rounds-topics.csv`）

只可以改現有題目。`id` 唔存在會報錯，唔支援喺 CSV 新增題目；唔可以喺 CSV 新增第三個要點（`fact3_*`），除非題目本身已有第三個要點。`diagnosis_id`、`category`、`focus` 係唯讀欄，改動會顯示提示但唔會寫入。`review_status` 只可以係 `PENDING_CLINICAL_REVIEW` 或 `REVIEWED`。

### 每個指令做咩

| 指令                               | 讀                  | 寫                                                          |
| ---------------------------------- | ------------------- | ----------------------------------------------------------- |
| `npm run content:drugs [--force]`  | 藥典、類別表        | `content-review/drug-review.csv`                            |
| `npm run content:cases [--force]`  | 病例 JSON、狀態機   | `content-review/case-review.csv`                            |
| `npm run content:rounds [--force]` | 巡房題 JSON         | `content-review/rounds-topics.csv`                          |
| `npm run content:import:drugs`     | `drug-review.csv`   | `drug-effect-overrides.csv`                                 |
| `npm run content:import:cases`     | `case-review.csv`   | `case-templates.json`、`case-fsm.json`、`trajectories.json` |
| `npm run content:import:rounds`    | `rounds-topics.csv` | `rounds-topics.json`                                        |
| `npm run content:import`           | 三張覆核表          | 以上全部（一次過；任何錯誤就全部唔寫）                      |

以上指令都可以加 `--dry-run`。匯入後跑 `npm run content:validate` 做交叉驗證（例如醫囑引用嘅旗標、診斷 id）；失敗就用備份還原。

匯出會覆蓋覆核表，順序係：先匯入你改過嘅檔，再匯出新檔。

## 其他七張（等內容交回來才接上引擎）

| 檔案                    | 對應模板頁             | 欄位重點                                                       |
| ----------------------- | ---------------------- | -------------------------------------------------------------- |
| `drug-renal.csv`        | 一、藥物腎劑量         | 每隻藥可多行，一個 eGFR 分級一行                               |
| `drug-interactions.csv` | 二、藥物相互作用       | 同一組合只寫一次，A＋B 與 B＋A 不要重複                        |
| `lab-catalog.csv`       | 三、第二階段化驗與影像 | 檢查清單；`aliases` 用分號分隔                                 |
| `lab-results.csv`       | 三、第二階段化驗與影像 | 報告內容；每個 `result_id` 都要有一行 `*`＋`*` 後備            |
| `ux-audit.csv`          | 四、畫面與 UX 稽核     | 一行只講一個問題                                               |
| `new-drug.csv`          | 五、新增藥物           | 一行同時寫藥典和醫囑兩張表；`DRUG` 類必須 `pharmacy_gate=true` |
| `lab-effects.csv`       | 五、化驗受影響規則     | `flag` 必須存在於某張醫囑的 `setsFlags`                        |

## 創建頁雙軌（病例包）

| 目錄                         | 用途                                                         |
| ---------------------------- | ------------------------------------------------------------ |
| [`case-pack/`](./case-pack/) | 一個 scenario 拆成多張 CSV（同創建頁 Schema v1 相容）        |
| [`library/`](./library/)     | 選項庫／機制效果模板（O2 裝置、vital bands、action-effects） |

創建頁路由：`#/creator`（匯出／匯入 JSON 或 CSV 包）。遊戲仍讀 `src/content/data/`。

## 兩個容易踩的洞

1. 旗標（`sets_flags`）引擎不會讀 CSV。真正的旗標要寫在 `src/content/data/order-catalog.json` 的 `setsFlags`。
2. 診斷 id 只有 11 個，寫錯一個字就對不上：`pneumonia`、`sepsis`、`cellulitis`、`uti`、`copd`、`hypertension`、`heart-failure`、`gi-bleed`、`pe`、`acs`、`end-stage-malignancy`。
