import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { requireModuloAccess } from "@/lib/auth";

export const dynamic = "force-dynamic";

/* Oculta de raíz la pantalla vieja de subir Excel (#upload-screen) y el botón
   lateral de recargar archivo (.sb-reload): el tablero ahora vive 100 %
   conectado a la base de WorkCenter. */
const ESTILO_EBENEZER = `
<style>
  html, body { margin: 0 !important; background: #F5F7FB !important; }
  body { font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  #upload-screen, .sb-reload { display: none !important; }
  #loading { display: flex; }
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
        "font:600 11.5px/1.4 ui-sans-serif,system-ui,sans-serif;padding:6px 12px;" +
        "border-radius:999px;box-shadow:0 2px 8px rgba(14,36,94,.10)";
      document.body.appendChild(d);
    }
    d.textContent = texto;
    d.style.color = color; d.style.background = fondo;
    d.style.border = "1px solid " + borde;
  }

  function mostrarMensajeSinDatos(msg) {
    var l = document.getElementById("loading");
    if (l) {
      l.style.display = "flex";
      l.innerHTML = '<div style="background:#fff;padding:32px 36px;border-radius:18px;border:1px solid #DCE8FA;max-width:440px;text-align:center;box-shadow:0 8px 30px rgba(14,36,94,.08)">' +
        '<h3 style="font-size:17px;font-weight:800;color:#0E245E;margin-bottom:8px">Tablero conectado a WorkCenter</h3>' +
        '<p style="font-size:13px;color:#64748B;line-height:1.5;margin-bottom:18px">' + msg + '</p>' +
        '<a href="/workcenter/talento-humano" target="_top" style="display:inline-block;background:#1D58D8;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px;font-size:13px;font-weight:700">Ir a la base en WorkCenter</a>' +
      '</div>';
    }
  }

  function pintar(buffer) {
    var wb = XLSX.read(new Uint8Array(buffer), { type: "array", cellDates: true });
    globalWB = wb;
    selectedMonths = new Set();
    buildMonthFilter(wb);
    renderDashboard(parseWorkbook(wb, selectedMonths));
    var l = document.getElementById("loading");
    if (l) l.style.display = "none";
    var up = document.getElementById("upload-screen");
    if (up) up.style.display = "none";
    var db = document.getElementById("dashboard");
    if (db) db.style.display = "block";
    var td = document.getElementById("topdate");
    if (td) {
      td.textContent = new Date().toLocaleDateString("es-CO", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      });
    }
    aviso("En vivo · Base WorkCenter", "#166534", "#F0FDF4", "#BBF7D0");
  }

  function cargarDeTrabajo() {
    var l = document.getElementById("loading");
    if (l) {
      l.style.display = "flex";
      var p = l.querySelector("p");
      if (p) p.textContent = "Cargando indicadores en vivo desde WorkCenter…";
    }
    fetch("/api/talento-humano/archivo", { credentials: "same-origin", cache: "no-store" })
      .then(function (r) {
        if (r.status === 404) return null;
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.arrayBuffer();
      })
      .then(function (buf) {
        if (!buf) {
          mostrarMensajeSinDatos("Todavía no hay colaboradores registrados en la mesa de trabajo de Talento Humano.");
          return;
        }
        pintar(buf);
      })
      .catch(function (e) {
        console.error("[Talento Humano]", e);
        mostrarMensajeSinDatos("No se pudieron cargar los datos en este momento (" + (e && e.message ? e.message : "error") + ").");
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", cargarDeTrabajo);
  } else {
    cargarDeTrabajo();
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
       </div>`,
      { status: 500, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }

  // Proteger lecturas de hojas opcionales cuando están vacías
  html = html
    .replace("const puntajeGlobal = parseFloat(raw[0][1])||0;", "const puntajeGlobal = parseFloat(raw[0]?.[1])||0;")
    .replace("const ejecucionGlobal = parseFloat(raw[0][4])||0;", "const ejecucionGlobal = parseFloat(raw[0]?.[4])||0;")
    .replace("const headers = raw[1];", "const headers = raw[1] || [];");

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
