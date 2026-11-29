# library CSV（選項庫／機制效果模板）

創建頁下拉同機制效果應同呢啲表相容；運行時以 `src/content/data` 為準，可由呢度匯出／匯入。

| 檔案                          | 用途                                                   |
| ----------------------------- | ------------------------------------------------------ |
| `oxygen-devices.csv`          | 8 款裝置＋可用欄位／單位                               |
| `oxygen-targets.csv`          | SpO2 目標                                              |
| `vital-bands.csv`             | 生命表徵／部分 lab band                                |
| `action-effects-template.csv` | 動作→影響項目（機制層模板；唔 hardcode 單一 scenario） |

Lab／radi 完整清單仍以 `order-catalog.json`／`results.json` 為主；`lab-catalog.csv` 可作匯出覆核。
