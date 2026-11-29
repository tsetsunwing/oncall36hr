# case-pack CSV（創建頁相容層）

這些表同創建頁「病例包 Schema v1」對齊：同一個 scenario 可以係 JSON，亦可以拆成多張 CSV（同一 `case_id`）。

遊戲真正讀嘅仍然係 `src/content/data/`。創建頁匯出 CSV 方便 Excel 改；匯入後再 merge。

| 檔案                         | 用途                                               |
| ---------------------------- | -------------------------------------------------- |
| `case-pack-meta.csv`         | 病例／診斷／病人（**無姓名**）                     |
| `case-pack-states.csv`       | 病程階段＋ vital bands                             |
| `case-pack-transitions.csv`  | 轉折、達標鍵、時間窗                               |
| `case-pack-labs.csv`         | 化驗點選＋數／band                                 |
| `case-pack-radiology.csv`    | 影像文字報告（按診斷）                             |
| `case-pack-oxygen.csv`       | 給氧：裝置＋單位欄＋目標                           |
| `case-pack-fluids.csv`       | 完整液體處方                                       |
| `case-pack-abx-regimens.csv` | 抗生素方案（第一版只 `inpatient_ward_non_severe`） |
| `case-pack-rounds.csv`       | 巡房＋ chip                                        |

庫選項（裝置、band、檢查清單）見 `content-review/library/`。

全部 UTF-8 **帶 BOM**，方便 Excel。
