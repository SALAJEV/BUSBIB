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
