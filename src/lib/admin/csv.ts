/**
 * Tạo và tải file CSV chuẩn UTF-8 có BOM để mở trực tiếp trên Excel tiếng Việt không lỗi font.
 */
export function exportRowsToCsv<T>(params: {
  filename: string;
  columns: Array<{ header: string; value: (row: T) => string | number | null | undefined }>;
  rows: T[];
}): void {
  const escapeCell = (raw: string | number | null | undefined): string => {
    const str = raw === null || raw === undefined ? '' : String(raw);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headerLine = params.columns.map((c) => escapeCell(c.header)).join(',');
  const bodyLines = params.rows.map((row) =>
    params.columns.map((c) => escapeCell(c.value(row))).join(',')
  );

  const csvContent = `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = params.filename.endsWith('.csv')
    ? params.filename
    : `${params.filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
