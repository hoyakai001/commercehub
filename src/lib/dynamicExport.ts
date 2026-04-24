import * as XLSX from 'xlsx';

/**
 * 動態 Excel 匯出工具
 */
export const dynamicExport = {
  /**
   * 匯出多個 Sheet
   * @param {Object} sheets - { 'SheetName': [data], ... }
   * @param {Object} columnConfig - { 'SheetName': [{header, key}, ...], ... }
   */
  exportToExcel: (sheets: Record<string, any[]>, columnConfig: Record<string, any[]> = {}) => {
    const wb = XLSX.utils.book_new();

    Object.entries(sheets).forEach(([sheetName, data]) => {
      let wsData = data;
      
      // 如果有配置欄位，則進行映射
      if (columnConfig[sheetName]) {
        const config = columnConfig[sheetName];
        wsData = data.map(item => {
          const row: any = {};
          config.forEach(col => {
            row[col.header] = item[col.key];
          });
          return row;
        });
      }

      const ws = XLSX.utils.json_to_sheet(wsData);
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
    });

    const fileName = `Report_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(wb, fileName);
  }
};
