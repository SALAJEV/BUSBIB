/* BUSBIB PDF – kleine eigen PDF-maker (geen externe bibliotheek nodig).
   Maakt voertuigfiches en lijsten (per eigenaar of model) in de BUSBIB-huisstijl. */
(function () {
  "use strict";
  const WIDTHS = {"regular":[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,750,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,0,737,552,400,549,333,333,333,576,537,333,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,549,611,556,556,556,556,500,556,500],"bold":[278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,750,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,0,737,552,400,549,333,333,333,576,556,333,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,549,611,611,611,611,611,556,611,556]};
  const LOGO_JPEG = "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";
  const A4 = { w: 595.28, h: 841.89 };
  const C = {
    brand: [61, 90, 128], brandDark: [44, 69, 102], brandLine: [96, 124, 166], brandSoft: [237, 242, 248],
    ink: [17, 24, 39], muted: [86, 97, 115], line: [226, 231, 238], zebra: [247, 249, 252], white: [255, 255, 255],
    headSub: [214, 225, 240], amber: [180, 83, 9]
  };
  const CP1252_EXTRA = { "€": 128, "‚": 130, "ƒ": 131, "„": 132, "…": 133, "†": 134, "‡": 135, "ˆ": 136, "‰": 137, "Š": 138, "‹": 139, "Œ": 140, "Ž": 142, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "˜": 152, "™": 153, "š": 154, "›": 155, "œ": 156, "ž": 158, "Ÿ": 159 };

  function toCodes(text) {
    const out = [];
    for (const ch of String(text ?? "")) {
      const code = ch.codePointAt(0);
      if (code >= 32 && code <= 126) out.push(code);
      else if (code >= 160 && code <= 255) out.push(code);
      else if (CP1252_EXTRA[ch]) out.push(CP1252_EXTRA[ch]);
      else if (ch === "\n" || ch === "\t") out.push(32);
      else {
        const plain = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
        const c2 = plain.codePointAt(0);
        out.push(c2 >= 32 && c2 <= 126 ? c2 : 63);
      }
    }
    return out;
  }
  function widthOf(text, size, bold) {
    const table = bold ? WIDTHS.bold : WIDTHS.regular;
    return toCodes(text).reduce((sum, code) => sum + (table[code - 32] || 556), 0) * size / 1000;
  }
  function pdfString(text) {
    return "(" + toCodes(text).map((code) => {
      if (code === 40 || code === 41 || code === 92) return "\\" + String.fromCharCode(code);
      if (code > 126) return "\\" + code.toString(8).padStart(3, "0");
      return String.fromCharCode(code);
    }).join("") + ")";
  }
  const rgb = (c, op) => `${(c[0] / 255).toFixed(3)} ${(c[1] / 255).toFixed(3)} ${(c[2] / 255).toFixed(3)} ${op}`;
  const n = (v) => (Math.round(v * 100) / 100).toString();

  function fitText(text, maxWidth, size, bold) {
    let value = String(text ?? "");
    if (widthOf(value, size, bold) <= maxWidth) return value;
    while (value.length > 1 && widthOf(value + "…", size, bold) > maxWidth) value = value.slice(0, -1);
    return value.trimEnd() + "…";
  }
  function wrapText(text, maxWidth, size, bold) {
    const words = String(text ?? "").split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (widthOf(next, size, bold) <= maxWidth) { line = next; continue; }
      if (line) lines.push(line);
      line = widthOf(word, size, bold) > maxWidth ? fitText(word, maxWidth, size, bold) : word;
    }
    if (line) lines.push(line);
    return lines.length ? lines : [""];
  }

  function jpegInfo(bytes) {
    let i = 2;
    while (i < bytes.length) {
      if (bytes[i] !== 0xFF) { i += 1; continue; }
      const marker = bytes[i + 1];
      const length = (bytes[i + 2] << 8) + bytes[i + 3];
      if (marker >= 0xC0 && marker <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(marker)) {
        return { height: (bytes[i + 5] << 8) + bytes[i + 6], width: (bytes[i + 7] << 8) + bytes[i + 8], components: bytes[i + 9] };
      }
      i += 2 + length;
    }
    return null;
  }
  const b64ToBytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

  class Doc {
    constructor() { this.pages = []; this.images = []; this.page = null; }
    addPage() { this.page = { ops: [] }; this.pages.push(this.page); return this.page; }
    op(s) { this.page.ops.push(s); }
    y(top) { return A4.h - top; }
    rect(x, top, w, h, { fill = null, stroke = null, radius = 0, lineWidth = 1 } = {}) {
      const path = radius ? this.roundPath(x, top, w, h, radius) : `${n(x)} ${n(this.y(top + h))} ${n(w)} ${n(h)} re`;
      let s = "";
      if (fill) s += rgb(fill, "rg") + " ";
      if (stroke) s += rgb(stroke, "RG") + ` ${n(lineWidth)} w `;
      this.op(`${s}${path} ${fill && stroke ? "B" : fill ? "f" : "S"}`);
    }
    roundPath(x, top, w, h, r) {
      const k = 0.5523 * r; const x2 = x + w; const yb = this.y(top + h); const yt = this.y(top);
      return `${n(x + r)} ${n(yt)} m ${n(x2 - r)} ${n(yt)} l ${n(x2 - r + k)} ${n(yt)} ${n(x2)} ${n(yt - r + k)} ${n(x2)} ${n(yt - r)} c ` +
        `${n(x2)} ${n(yb + r)} l ${n(x2)} ${n(yb + r - k)} ${n(x2 - r + k)} ${n(yb)} ${n(x2 - r)} ${n(yb)} c ` +
        `${n(x + r)} ${n(yb)} l ${n(x + r - k)} ${n(yb)} ${n(x)} ${n(yb + r - k)} ${n(x)} ${n(yb + r)} c ` +
        `${n(x)} ${n(yt - r)} l ${n(x)} ${n(yt - r + k)} ${n(x + r - k)} ${n(yt)} ${n(x + r)} ${n(yt)} c h`;
    }
    line(x1, t1, x2, t2, color = C.line, width = 0.8) {
      this.op(`${rgb(color, "RG")} ${n(width)} w ${n(x1)} ${n(this.y(t1))} m ${n(x2)} ${n(this.y(t2))} l S`);
    }
    circle(cx, ctop, r, { fill = null, stroke = null, lineWidth = 1 } = {}) {
      const k = 0.5523 * r; const cy = this.y(ctop);
      const path = `${n(cx + r)} ${n(cy)} m ${n(cx + r)} ${n(cy + k)} ${n(cx + k)} ${n(cy + r)} ${n(cx)} ${n(cy + r)} c ${n(cx - k)} ${n(cy + r)} ${n(cx - r)} ${n(cy + k)} ${n(cx - r)} ${n(cy)} c ${n(cx - r)} ${n(cy - k)} ${n(cx - k)} ${n(cy - r)} ${n(cx)} ${n(cy - r)} c ${n(cx + k)} ${n(cy - r)} ${n(cx + r)} ${n(cy - k)} ${n(cx + r)} ${n(cy)} c h`;
      let s = "";
      if (fill) s += rgb(fill, "rg") + " ";
      if (stroke) s += rgb(stroke, "RG") + ` ${n(lineWidth)} w `;
      this.op(`${s}${path} ${fill && stroke ? "B" : fill ? "f" : "S"}`);
    }
    text(x, top, text, { size = 10, bold = false, color = C.ink, align = "left", maxWidth = 0 } = {}) {
      let value = maxWidth ? fitText(text, maxWidth, size, bold) : String(text ?? "");
      let tx = x;
      if (align !== "left") {
        const width = widthOf(value, size, bold);
        tx = align === "right" ? x - width : x - width / 2;
      }
      this.op(`BT /${bold ? "F2" : "F1"} ${n(size)} Tf ${rgb(color, "rg")} ${n(tx)} ${n(this.y(top + size * 0.8))} Td ${pdfString(value)} Tj ET`);
    }
    addImage(bytes) {
      const info = jpegInfo(bytes);
      if (!info) return null;
      const image = { bytes, ...info, name: `Im${this.images.length + 1}` };
      this.images.push(image);
      return image;
    }
    image(image, x, top, w, h, { radius = 0 } = {}) {
      const clip = radius ? `${this.roundPath(x, top, w, h, radius)} W n ` : "";
      this.op(`q ${clip}${n(w)} 0 0 ${n(h)} ${n(x)} ${n(this.y(top + h))} cm /${image.name} Do Q`);
    }
    output() {
      const enc = new TextEncoder();
      const chunks = []; const offsets = []; let length = 0;
      const push = (part) => { const bytes = typeof part === "string" ? enc.encode(part) : part; chunks.push(bytes); length += bytes.length; };
      const objects = [];
      const add = (body) => { objects.push(body); return objects.length; };
      const catalog = add(null); const pagesId = add(null);
      const f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
      const f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
      const imageIds = this.images.map((img) => add({ img }));
      const xobjects = this.images.map((img, i) => `/${img.name} ${imageIds[i]} 0 R`).join(" ");
      const pageIds = [];
      for (const page of this.pages) {
        const content = page.ops.join("\n");
        const contentId = add(`<< /Length ${enc.encode(content).length} >>\nstream\n${content}\nendstream`);
        pageIds.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> /XObject << ${xobjects} >> >> /Contents ${contentId} 0 R >>`));
      }
      objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
      objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
      push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
      objects.forEach((body, index) => {
        offsets.push(length);
        push(`${index + 1} 0 obj\n`);
        if (body && body.img) {
          const img = body.img;
          push(`<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /${img.components === 1 ? "DeviceGray" : img.components === 4 ? "DeviceCMYK" : "DeviceRGB"} /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>\nstream\n`);
          push(img.bytes);
          push("\nendstream");
        } else {
          push(body);
        }
        push("\nendobj\n");
      });
      const xref = length;
      push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
      push(`trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info << /Producer (BUSBIB) /Creator (busbib.be) >> >>\nstartxref\n${xref}\n%%EOF`);
      const out = new Uint8Array(length); let pos = 0;
      for (const c of chunks) { out.set(c, pos); pos += c.length; }
      return new Blob([out], { type: "application/pdf" });
    }
  }

  // ---------- huisstijl-onderdelen ----------
  const M = 40; // marge
  function header(doc, logo, { kicker, title, subtitle, meta }) {
    const H = 132;
    doc.rect(0, 0, A4.w, H, { fill: C.brand });
    doc.rect(0, H - 6, A4.w, 6, { fill: C.brandDark });
    // lijnennet met haltes (zoals op de site)
    doc.op(`${rgb(C.brandLine, "RG")} 1.6 w ${n(300)} ${n(doc.y(104))} m ${n(400)} ${n(doc.y(104))} l ${n(440)} ${n(doc.y(70))} l ${n(A4.w)} ${n(doc.y(70))} l S`);
    doc.op(`${rgb(C.brandLine, "RG")} 1.6 w ${n(470)} ${n(doc.y(0))} m ${n(470)} ${n(doc.y(28))} l ${n(500)} ${n(doc.y(46))} l ${n(A4.w)} ${n(doc.y(46))} l S`);
    [[400, 104], [520, 70], [560, 46]].forEach(([x, t]) => doc.circle(x, t, 3.6, { fill: C.brand, stroke: C.headSub, lineWidth: 1.4 }));
    if (logo) doc.image(logo, M, 30, 62, 62, { radius: 14 });
    const tx = M + (logo ? 80 : 0);
    doc.text(tx, 32, kicker, { size: 8.5, bold: true, color: C.headSub });
    doc.text(tx, 46, title, { size: 24, bold: true, color: C.white, maxWidth: A4.w - tx - M });
    if (subtitle) doc.text(tx, 78, subtitle, { size: 11, color: C.headSub, maxWidth: A4.w - tx - M });
    if (meta) doc.text(A4.w - M, 32, meta, { size: 8.5, color: C.headSub, align: "right" });
    return H;
  }
  function compactHeader(doc, title, meta) {
    doc.rect(0, 0, A4.w, 44, { fill: C.brand });
    doc.text(M, 16, "BUSBIB", { size: 9, bold: true, color: C.headSub });
    doc.text(M + 52, 15, title, { size: 11, bold: true, color: C.white, maxWidth: A4.w - 2 * M - 160 });
    if (meta) doc.text(A4.w - M, 16, meta, { size: 8.5, color: C.headSub, align: "right" });
    return 44;
  }
  function footer(doc, left, pageNo, pageCount, labels) {
    const top = A4.h - 34;
    doc.line(M, top, A4.w - M, top, C.line, 0.8);
    doc.text(M, top + 9, left, { size: 8, color: C.muted, maxWidth: 330 });
    doc.text(A4.w - M, top + 9, `© Busspotter 95 · ${labels.page} ${pageNo}/${pageCount}`, { size: 8, color: C.muted, align: "right" });
  }
  function today(locale) {
    try { return new Intl.DateTimeFormat(locale || "nl-BE", { day: "numeric", month: "long", year: "numeric" }).format(new Date()); } catch (_) { return new Date().toLocaleDateString(); }
  }

  // ---------- voertuigfiche ----------
  function vehiclePdf({ title, subtitle, kicker, rows, photo, url, labels, locale }) {
    const doc = new Doc();
    const logo = doc.addImage(b64ToBytes(LOGO_JPEG));
    doc.addPage();
    let top = header(doc, logo, { kicker, title, subtitle, meta: `${labels.exported} ${today(locale)}` }) + 24;
    const photoImg = photo ? doc.addImage(photo) : null;
    if (photoImg) {
      const maxW = A4.w - 2 * M; const maxH = 250;
      const scale = Math.min(maxW / photoImg.width, maxH / photoImg.height);
      const w = photoImg.width * scale; const h = photoImg.height * scale;
      doc.image(photoImg, M + (maxW - w) / 2, top, w, h, { radius: 12 });
      top += h + 22;
    }
    doc.text(M, top, labels.details, { size: 12, bold: true });
    top += 22;
    const labelW = 150; const valueX = M + labelW; const valueW = A4.w - M - valueX;
    rows.forEach(([label, value], index) => {
      const lines = wrapText(value, valueW, 10.5, true);
      const h = Math.max(24, 10 + lines.length * 14);
      if (top + h > A4.h - 60) { doc.addPage(); top = compactHeader(doc, title, "") + 24; }
      if (index % 2 === 0) doc.rect(M, top, A4.w - 2 * M, h, { fill: C.zebra });
      doc.text(M + 10, top + 7, label, { size: 9, color: C.muted, maxWidth: labelW - 16 });
      lines.forEach((line, li) => doc.text(valueX, top + 6 + li * 14, line, { size: 10.5, bold: true }));
      top += h;
    });
    finishFooters(doc, url, labels);
    return doc.output();
  }

  function finishFooters(doc, left, labels) {
    // voetteksten met het juiste totaal aantal pagina's
    doc.pages.forEach((page, index) => {
      page.ops = page.ops.filter((op) => !op.includes("__FOOTER__"));
      const keep = doc.page; doc.page = page;
      footer(doc, left, index + 1, doc.pages.length, labels);
      doc.page = keep;
    });
  }

  // ---------- lijst (eigenaar of model) ----------
  function listPdf({ title, subtitle, kicker, columns, rows, url, labels, locale }) {
    const doc = new Doc();
    const logo = doc.addImage(b64ToBytes(LOGO_JPEG));
    const tableW = A4.w - 2 * M;
    const totalWeight = columns.reduce((s, c) => s + (c.weight || 1), 0);
    const widths = columns.map((c) => tableW * (c.weight || 1) / totalWeight);
    const rowH = 21; const headH = 22;
    let top = 0;
    const tableHead = () => {
      doc.rect(M, top, tableW, headH, { fill: C.brandSoft, radius: 6 });
      let x = M;
      columns.forEach((c, i) => { doc.text(x + 8, top + 7, c.label.toUpperCase(), { size: 7.5, bold: true, color: C.brand, maxWidth: widths[i] - 12 }); x += widths[i]; });
      top += headH + 2;
    };
    doc.addPage();
    top = header(doc, logo, { kicker, title, subtitle, meta: `${labels.exported} ${today(locale)}` }) + 22;
    tableHead();
    rows.forEach((row, index) => {
      if (top + rowH > A4.h - 50) {
        doc.addPage();
        top = compactHeader(doc, title, subtitle) + 18;
        tableHead();
      }
      if (index % 2 === 1) doc.rect(M, top, tableW, rowH, { fill: C.zebra });
      let x = M;
      const muted = row.muted;
      row.cells.forEach((cell, i) => {
        const first = i === 0;
        doc.text(x + 8, top + 6, cell, { size: first ? 10 : 9.5, bold: first, color: muted ? C.muted : C.ink, maxWidth: widths[i] - 12 });
        x += widths[i];
      });
      doc.line(M, top + rowH, M + tableW, top + rowH, C.line, 0.5);
      top += rowH;
    });
    finishFooters(doc, url, labels);
    return doc.output();
  }

  function download(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = fileName; a.rel = "noopener";
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  window.BusbibPdf = { vehiclePdf, listPdf, download, widthOf };
})();
