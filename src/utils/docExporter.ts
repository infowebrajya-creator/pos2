export interface ExportableDoc {
  id: string;
  title: string;
  filename: string;
  content: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatInlineHtml(text: string): string {
  let out = escapeHtml(text);
  out = out.replace(/`([^`]+)`/g, '<code style="background:#F3EFE6;padding:1px 5px;border-radius:4px;font-family:Consolas,monospace;font-size:12px;">$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return out;
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
}

/**
 * Converts Markdown into clean, Word- and browser-safe HTML.
 */
export function markdownToHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let inUl = false;
  let inOl = false;
  let inCode = false;
  let inTable = false;
  let tableHeaderDone = false;

  const closeLists = () => {
    if (inUl) { html.push('</ul>'); inUl = false; }
    if (inOl) { html.push('</ol>'); inOl = false; }
  };

  const closeTable = () => {
    if (inTable) {
      html.push('</tbody></table>');
      inTable = false;
      tableHeaderDone = false;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (trimmed.startsWith('```')) {
      closeLists();
      closeTable();
      if (!inCode) {
        inCode = true;
        html.push('<pre style="background:#F7F4EE;border:1px solid #E5E0D5;border-radius:8px;padding:12px;font-family:Consolas,monospace;font-size:12px;white-space:pre-wrap;margin:10px 0;">');
      } else {
        inCode = false;
        html.push('</pre>');
      }
      continue;
    }

    if (inCode) {
      html.push(`${escapeHtml(raw)}\n`);
      continue;
    }

    if (!trimmed) {
      closeLists();
      closeTable();
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      closeLists();
      closeTable();
      html.push('<hr style="border:none;border-top:1px solid #E5E0D5;margin:14px 0;" />');
      continue;
    }

    // Markdown table row
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      closeLists();
      const cells = trimmed.slice(1, -1).split('|').map((c) => c.trim());
      const isSeparator = cells.every((c) => /^:?-{2,}:?$/.test(c));
      if (isSeparator) {
        tableHeaderDone = true;
        continue;
      }
      if (!inTable) {
        inTable = true;
        tableHeaderDone = false;
        html.push('<table style="width:100%;border-collapse:collapse;margin:12px 0;font-size:13px;"><thead><tr>');
        for (const cell of cells) {
          html.push(`<th style="text-align:left;padding:8px 10px;background:#F7F4EE;border:1px solid #DDD6C8;font-weight:600;">${formatInlineHtml(cell)}</th>`);
        }
        html.push('</tr></thead><tbody>');
      } else {
        html.push('<tr>');
        for (const cell of cells) {
          const tag = !tableHeaderDone ? 'th' : 'td';
          html.push(`<${tag} style="padding:7px 10px;border:1px solid #E5E0D5;vertical-align:top;">${formatInlineHtml(cell)}</${tag}>`);
        }
        html.push('</tr>');
      }
      continue;
    } else {
      closeTable();
    }

    if (trimmed.startsWith('### ')) {
      closeLists();
      html.push(`<h3 style="font-size:14px;font-weight:700;color:#1F1B16;margin:14px 0 6px;">${formatInlineHtml(trimmed.slice(4))}</h3>`);
      continue;
    }
    if (trimmed.startsWith('## ')) {
      closeLists();
      html.push(`<h2 style="font-size:16px;font-weight:700;color:#1F1B16;margin:18px 0 8px;padding-bottom:4px;border-bottom:1px solid #E5E0D5;">${formatInlineHtml(trimmed.slice(3))}</h2>`);
      continue;
    }
    if (trimmed.startsWith('# ')) {
      closeLists();
      html.push(`<h1 style="font-size:20px;font-weight:700;color:#1F1B16;margin:0 0 10px;padding-bottom:6px;border-bottom:2px solid #1F1B16;">${formatInlineHtml(trimmed.slice(2))}</h1>`);
      continue;
    }

    if (trimmed.startsWith('> ')) {
      closeLists();
      html.push(`<blockquote style="margin:10px 0;padding:8px 12px;background:#F7F4EE;border-left:3px solid #1F1B16;color:#3D362E;font-size:13px;">${formatInlineHtml(trimmed.slice(2))}</blockquote>`);
      continue;
    }

    const ulMatch = raw.match(/^\s*[-*]\s+(.*)$/);
    if (ulMatch) {
      if (inOl) { html.push('</ol>'); inOl = false; }
      if (!inUl) {
        inUl = true;
        html.push('<ul style="margin:6px 0 10px 20px;padding:0;">');
      }
      html.push(`<li style="margin:3px 0;line-height:1.5;">${formatInlineHtml(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = raw.match(/^\s*\d+\.\s+(.*)$/);
    if (olMatch) {
      if (inUl) { html.push('</ul>'); inUl = false; }
      if (!inOl) {
        inOl = true;
        html.push('<ol style="margin:6px 0 10px 20px;padding:0;">');
      }
      html.push(`<li style="margin:3px 0;line-height:1.5;">${formatInlineHtml(olMatch[1])}</li>`);
      continue;
    }

    closeLists();
    html.push(`<p style="margin:6px 0;line-height:1.55;">${formatInlineHtml(trimmed)}</p>`);
  }

  closeLists();
  closeTable();
  if (inCode) html.push('</pre>');

  return html.join('\n');
}

function getBaseFilename(filename: string): string {
  return filename.replace(/\.md$/i, '');
}

/**
 * Downloads one or more documents as a Word-compatible .doc file.
 */
export function downloadAsWordDoc(docs: ExportableDoc[], outputName?: string): void {
  const sections = docs
    .map(
      (doc, idx) =>
        `${idx > 0 ? '<br clear="all" style="page-break-before:always" />' : ''}<div class="doc-section">${markdownToHtml(doc.content)}</div>`
    )
    .join('\n');

  const wordHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(outputName || docs[0]?.title || 'WebRajya Document')}</title>
  <style>
    @page { margin: 0.75in; }
    body { font-family: Calibri, "Segoe UI", Arial, sans-serif; color: #1F1B16; font-size: 11pt; line-height: 1.5; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #D5CFC2; padding: 6px 8px; text-align: left; }
    th { background-color: #F7F4EE; }
  </style>
</head>
<body>
  ${sections}
</body>
</html>`;

  const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = outputName || `${getBaseFilename(docs[0]?.filename || 'Document')}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generates and downloads a real multi-page A4 PDF using jsPDF.
 */
export async function downloadAsPdf(docs: ExportableDoc[], outputName?: string): Promise<void> {
  const mod = await import('jspdf');
  const JsPDF = (mod as any).jsPDF || (mod as any).default?.jsPDF || (mod as any).default;

  const pdf = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const marginX = 14;
  const maxWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 16;

  let y = 16;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      pdf.addPage();
      y = 16;
    }
  };

  docs.forEach((doc, docIndex) => {
    if (docIndex > 0) {
      pdf.addPage();
      y = 16;
    }

    const lines = doc.content.replace(/\r\n/g, '\n').split('\n');

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();

      if (!trimmed) {
        y += 2.5;
        continue;
      }

      if (/^---+$/.test(trimmed)) {
        ensureSpace(5);
        pdf.setDrawColor(210, 204, 192);
        pdf.line(marginX, y, pageWidth - marginX, y);
        y += 4;
        continue;
      }

      // Table separator line: skip
      if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
        const cells = trimmed.slice(1, -1).split('|').map((c) => c.trim());
        if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
        const rowText = cells.map(stripInlineMarkdown).join('   |   ');
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(9.5);
        pdf.setTextColor(31, 27, 22);
        const wrapped = pdf.splitTextToSize(rowText, maxWidth);
        ensureSpace(wrapped.length * 4.5 + 2);
        pdf.text(wrapped, marginX, y);
        y += wrapped.length * 4.5 + 1;
        continue;
      }

      if (trimmed.startsWith('# ')) {
        const text = stripInlineMarkdown(trimmed.slice(2));
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(15);
        pdf.setTextColor(31, 27, 22);
        const wrapped = pdf.splitTextToSize(text, maxWidth);
        ensureSpace(wrapped.length * 6.5 + 4);
        pdf.text(wrapped, marginX, y);
        y += wrapped.length * 6.5 + 1;
        pdf.setDrawColor(31, 27, 22);
        pdf.line(marginX, y, pageWidth - marginX, y);
        y += 4;
        continue;
      }

      if (trimmed.startsWith('## ')) {
        const text = stripInlineMarkdown(trimmed.slice(3));
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(12);
        pdf.setTextColor(31, 27, 22);
        const wrapped = pdf.splitTextToSize(text, maxWidth);
        ensureSpace(wrapped.length * 5.5 + 4);
        y += 2;
        pdf.text(wrapped, marginX, y);
        y += wrapped.length * 5.5 + 1.5;
        continue;
      }

      if (trimmed.startsWith('### ')) {
        const text = stripInlineMarkdown(trimmed.slice(4));
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10.5);
        pdf.setTextColor(60, 52, 42);
        const wrapped = pdf.splitTextToSize(text, maxWidth);
        ensureSpace(wrapped.length * 5 + 2);
        pdf.text(wrapped, marginX, y);
        y += wrapped.length * 5 + 1;
        continue;
      }

      const isBullet = /^\s*[-*]\s+/.test(rawLine) || /^\s*\d+\.\s+/.test(rawLine);
      const cleanText = stripInlineMarkdown(
        trimmed.startsWith('> ') ? trimmed.slice(2) : trimmed
      );
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      pdf.setTextColor(45, 40, 34);
      const indent = isBullet ? 4 : 0;
      const wrapped = pdf.splitTextToSize(cleanText, maxWidth - indent);
      ensureSpace(wrapped.length * 4.6 + 1.5);
      pdf.text(wrapped, marginX + indent, y);
      y += wrapped.length * 4.6 + 1;
    }
  });

  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(123, 114, 102);
    pdf.text(
      `WebRajya Restaurant POS  •  Page ${p} of ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  const finalName = outputName || `${getBaseFilename(docs[0]?.filename || 'Document')}.pdf`;
  pdf.save(finalName);
}
