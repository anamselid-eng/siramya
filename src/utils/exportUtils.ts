export function downloadCSV<T extends Record<string, unknown>>(filename: string, rows: T[]): boolean {
  if (!rows || rows.length === 0) return false;
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((header) => `"${String(row[header] ?? '').replace(/"/g, '""')}"`)
        .join(',')
    ),
  ];
  const csvContent = csvLines.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}_SIPRAMUKA.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}

export function downloadJSON(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function copyJSONToClipboard(data: unknown): Promise<boolean> {
  const jsonText = JSON.stringify(data, null, 2);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(jsonText);
    return true;
  }
  const textarea = document.createElement('textarea');
  textarea.value = jsonText;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const success = document.execCommand('copy');
  document.body.removeChild(textarea);
  return success;
}

export function formatJakartaTimeNow(): string {
  try {
    const formatter = new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Jakarta',
    });
    return `${formatter.format(new Date()).replace('.', ':')} WIB`;
  } catch {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${hh}:${mm} WIB`;
  }
}

export function todayISODate(): string {
  return new Date().toISOString().split('T')[0];
}

export function generateTicketCode(existingCodes: string[]): string {
  let candidate = '';
  let attempts = 0;
  do {
    const num = Math.floor(1000 + Math.random() * 9000);
    candidate = `PRK-${num}`;
    attempts++;
  } while (existingCodes.includes(candidate) && attempts < 20);
  return candidate;
}
