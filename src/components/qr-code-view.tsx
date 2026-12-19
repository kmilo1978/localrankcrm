"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Printer } from "lucide-react";

type Props = {
  value: string;
  label?: string;
  fgColor?: string;
  bgColor?: string;
  logoUrl?: string;
  size?: number;
  showActions?: boolean;
};

export function QrCodeView({
  value,
  label = "codigo-qr",
  fgColor = "#00288e",
  bgColor = "#ffffff",
  logoUrl,
  size = 180,
  showActions = false,
}: Props) {
  const [svgMarkup, setSvgMarkup] = useState<string>("");
  const [pngUrl, setPngUrl] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    if (!value) {
      setSvgMarkup("");
      setPngUrl("");
      return;
    }

    const level = logoUrl ? "H" : "M";

    QRCode.toString(value, {
      type: "svg",
      width: size,
      margin: 2,
      color: { dark: fgColor, light: bgColor },
      errorCorrectionLevel: level,
    })
      .then((svg) => {
        if (!cancelled) setSvgMarkup(svg);
      })
      .catch(() => {
        if (!cancelled) setSvgMarkup("");
      });

    if (showActions) {
      const exportSize = 1024;
      QRCode.toDataURL(value, {
        width: exportSize,
        margin: 2,
        color: { dark: fgColor, light: bgColor },
        errorCorrectionLevel: level,
      })
        .then(async (baseUrl) => {
          if (cancelled) return;
          if (!logoUrl) {
            setPngUrl(baseUrl);
            return;
          }
          // Composite logo cleanly in the center of the exported PNG
          try {
            const canvas = document.createElement("canvas");
            canvas.width = exportSize;
            canvas.height = exportSize;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              setPngUrl(baseUrl);
              return;
            }
            const loadImg = (src: string) =>
              new Promise<HTMLImageElement>((resolve, reject) => {
                const img = new Image();
                img.crossOrigin = "anonymous";
                img.onload = () => resolve(img);
                img.onerror = reject;
                img.src = src;
              });
            const [qrImg, logoImg] = await Promise.all([loadImg(baseUrl), loadImg(logoUrl)]);
            ctx.drawImage(qrImg, 0, 0, exportSize, exportSize);

            const boxSize = Math.round(exportSize * 0.22);
            const pad = Math.round(boxSize * 0.14);
            const x = Math.round((exportSize - boxSize) / 2);
            const y = Math.round((exportSize - boxSize) / 2);

            ctx.fillStyle = bgColor;
            ctx.beginPath();
            ctx.roundRect(x - pad, y - pad, boxSize + pad * 2, boxSize + pad * 2, 24);
            ctx.fill();

            ctx.drawImage(logoImg, x, y, boxSize, boxSize);
            if (!cancelled) setPngUrl(canvas.toDataURL("image/png"));
          } catch {
            if (!cancelled) setPngUrl(baseUrl);
          }
        })
        .catch(() => {
          if (!cancelled) setPngUrl("");
        });
    }

    return () => {
      cancelled = true;
    };
  }, [value, fgColor, bgColor, logoUrl, size, showActions]);

  function safeFilename(ext: string) {
    const clean =
      label
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "codigo-qr";
    return `${clean}.${ext}`;
  }

  function downloadSvg() {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = safeFilename("svg");
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadPng() {
    if (!pngUrl) return;
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = safeFilename("png");
    a.click();
  }

  function printPdf() {
    if (!svgMarkup) return;
    const logoHtml = logoUrl
      ? `<img src="${logoUrl}" alt="Logo" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:56px;height:56px;object-fit:contain;background:${bgColor};padding:5px;border-radius:10px;" />`
      : "";
    const win = window.open("", "_blank", "width=600,height=700");
    if (!win) return;
    win.document.write(`<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>${label}</title>
<style>
  body { font-family: system-ui, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 90vh; margin: 0; padding: 24px; color: #111827; text-align: center; }
  .box { border: 2px solid #e5e7eb; border-radius: 16px; padding: 32px; max-width: 380px; }
  h1 { font-size: 20px; margin: 0 0 16px; }
  .qr { position: relative; width: 260px; height: 260px; margin: 0 auto; }
  .qr svg { width: 260px; height: 260px; display: block; }
  p { font-size: 12px; color: #4b5563; margin: 16px 0 0; word-break: break-all; }
</style>
</head>
<body>
  <div class="box">
    <h1>${label}</h1>
    <div class="qr">${svgMarkup}${logoHtml}</div>
    <p>Escanea con la cámara de tu celular</p>
    <p>${value}</p>
  </div>
  <script>window.onload = () => setTimeout(() => window.print(), 300);</script>
</body>
</html>`);
    win.document.close();
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className="relative overflow-hidden rounded-lg border p-2 shadow-sm"
        style={{ width: size + 16, height: size + 16, backgroundColor: bgColor }}
      >
        {svgMarkup ? (
          <>
            <div
              className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />
            {logoUrl && (
              <img
                src={logoUrl}
                alt="Logo en QR"
                className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md object-contain p-1 shadow-sm"
                style={{
                  width: Math.round(size * 0.24),
                  height: Math.round(size * 0.24),
                  backgroundColor: bgColor,
                }}
              />
            )}
          </>
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
            Generando QR...
          </div>
        )}
      </div>
      {showActions && (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={downloadPng}
            disabled={!pngUrl}
            className="inline-flex items-center gap-1 rounded-md border bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> PNG
          </button>
          <button
            type="button"
            onClick={downloadSvg}
            disabled={!svgMarkup}
            className="inline-flex items-center gap-1 rounded-md border bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> SVG
          </button>
          <button
            type="button"
            onClick={printPdf}
            disabled={!svgMarkup}
            className="inline-flex items-center gap-1 rounded-md border bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" /> PDF
          </button>
        </div>
      )}
    </div>
  );
}
