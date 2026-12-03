import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { requireModuloAccess } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ESTILO_EBENEZER = `
<style>
  html, body { margin: 0 !important; background: #F5F7FB !important; }
  body { font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
</style>`;

const AUTOCARGA = `
<script>
(function () {
  var AVISO_ID = "th-aviso-origen";

  function aviso(texto, color, fondo, borde) {
    var d = document.getElementById(AVISO_ID);
    if (!d) {
      d = document.createElement("div");
      d.id = AVISO_ID;
      d.style.cssText = "position:fixed;right:14px;bottom:14px;z-index:9999;" +
        "font:500 12px/1.4 ui-sans-serif,system-ui,sans-serif;padding:8px 12px;" +
        "border-radius:999px;box-shadow:0 2px 8px rgba(14,36,94,.12)";
      document.body.appendChild(d);
    }
    d.textContent = texto;
    d.style.color = color; d.style.background = fondo;
    d.style.border = "1px solid " + borde;
  }

  function pintar(buffer, origen) {
    var wb = XLSX.read(new Uint8Array(buffer), { type: "array", cellDates: true });
    globalWB = wb;
    selectedMonths = new Set();
    buildMonthFilter(wb);
    renderDashboard(parseWorkbook(wb, selectedMonths));
    document.getElementById("loading").style.display = "none";
    document.getElementById("upload-screen").style.display = "none";
    document.getElementById("dashboard").style.display = "block";
    document.getElementById("topdate").textContent =
      new Date().toLocaleDateString("es-CO", { day: "2-digit", month: "long", year: "numeric" });
    if (origen === "trabajo") {
      aviso("Conectado en vivo · WorkCenter", "#166534", "#F0FDF4", "#BBF7D0");
    } else {
      aviso("VISTA PREVIA · no modifica WorkCenter", "#92400E", "#FFFBEB", "#FDE68A");
    }
  }

  function cargarDeTrabajo() {
    var l = document.getElementById("loading");
    if (l) l.style.display = "flex";
    fetch("/api/talento-humano/archivo", { credentials: "same-origin", cache: "no-store" })
      .then(function (r) {
        if (r.status === 404) return null;
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.arrayBuffer();
      })
      .then(function (buf) {
        if (l) l.style.display = "none";
        if (!buf) {
          aviso("Aún no hay datos en Talento Humano", "#92400E", "#FFFBEB", "#FDE68A");
          return;
        }
        pintar(buf, "trabajo");
      })
      .catch(function (e) {
        if (l) l.style.display = "none";
        aviso("No se pudo conectar con la base de Talento Humano", "#991B1B", "#FEF2F2", "#FECACA");
        console.error("[Talento Humano]", e);
      });
  }

  function engancharVistaPrevia() {
    if (typeof processFile !== "function") return;
    var original = processFile;
    window.processFile = processFile = function () {
      if (!selectedFile) return;
      var fr = new FileReader();
      fr.onload = function (e) {
        try { pintar(e.target.result, "previa"); }
        catch (err) { original(); }
      };
      fr.readAsArrayBuffer(selectedFile);
    };
  }

  function arrancar() { engancharVistaPrevia(); cargarDeTrabajo(); }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", arrancar);
  } else {
    arrancar();
  }
})();
</script>`;

export async function GET() {
  await requireModuloAccess("talento_humano");

  const archivo = path.join(process.cwd(), "public", "talento-humano", "index.html");

  let html: string;
  try {
    html = fs.readFileSync(archivo, "utf-8");
  } catch {
    return new NextResponse(
      `<!doctype html><meta charset="utf-8">
       <div style="font-family:system-ui;padding:40px;color:#0E245E">
         <h2>No se encontró el tablero de Talento Humano</h2>
         <p>Falta el archivo <code>public/talento-humano/index.html</code>.</p>
       </div>`,
      { status: 500, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }

  if (html.includes("</head>")) {
    html = html.replace("</head>", `${ESTILO_EBENEZER}\n</head>`);
  } else {
    html = ESTILO_EBENEZER + html;
  }

  if (html.includes("</body>")) {
    html = html.replace("</body>", `${AUTOCARGA}\n</body>`);
  } else {
    html = html + AUTOCARGA;
  }

  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
