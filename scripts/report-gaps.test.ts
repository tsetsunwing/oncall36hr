import { describe, expect, it } from 'vitest';
import { getContent } from '../src/content';
import { buildReportGapList, checkReportGapList } from '../src/engine/results/gaps';
import { nodeContent } from './node-content';

describe('report-gaps 命令使用的缺口清單', () => {
  it('以磁碟內容產生的清單完整，並與遊戲載入的內容產生的清單一致', () => {
    const fromDisk = nodeContent().tables;
    const list = buildReportGapList(fromDisk);
    expect(checkReportGapList(fromDisk, list)).toEqual([]);
    expect(JSON.stringify(list)).toBe(JSON.stringify(buildReportGapList(getContent().tables)));
  });
});
