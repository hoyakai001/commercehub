import * as XLSX from 'xlsx';

/**
 * 專業級 Excel 服務 (Excel Service)
 */
export const excelService = {
  /**
   * 匯出多分頁報表
   */
  exportMultiSheet: (sheets: Record<string, any[]>, fileName: string = 'Report') => {
    const wb = XLSX.utils.book_new();

    Object.entries(sheets).forEach(([name, data]) => {
      if (!data || data.length === 0) return;

      // 自動生成欄位並美化標題
      const ws = XLSX.utils.json_to_sheet(data);

      // 設定欄寬 (簡單自動調整)
      const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
      const cols = [];
      for (let C = range.s.c; C <= range.e.c; ++C) {
        cols.push({ wch: 15 }); // 預設 15 字元寬
      }
      ws['!cols'] = cols;

      XLSX.utils.book_append_sheet(wb, ws, name);
    });

    const fullFileName = `${fileName}_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(wb, fullFileName);
  }
};
