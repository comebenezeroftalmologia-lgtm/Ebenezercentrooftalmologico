/* ---------------------------------------------------------------------
   MOTOR EXCEL (.XLSX / .CSV / PEGADO) Y METADATOS DE TALENTO HUMANO

   - Cero dependencias externas: lee .xlsx (ZIP + DeflateRaw) y construye
     libros .xlsx reales de 10 hojas compatibles con Microsoft Excel y con
     el tablero de Analytics (/talento-humano).
   - Soporta también pegar bloques completos desde Excel/CSV.
   - Regla inquebrantable: CERO datos inventados. Lo que viene vacío en la
     fuente real se guarda null/vacío tal cual.
   --------------------------------------------------------------------- */

import { MESES_NOMBRES } from "@/lib/talentoHumanoTablas";

export type ModoCursoEspecial = "NO_APLICA" | "NO_VENCE";

export type CursoMeta = {
  bls?: ModoCursoEspecial;
  violencia?: ModoCursoEspecial;
  poliza?: ModoCursoEspecial;
};

export type EmpleadoMeta = {
  notaPlan?: string;
};

export type ClimaRanking = {
  numero: number;
  subarea: string;
  categoria: string;
  nota: number;
};

export type ClimaPeriodo = {
  id: string;
  etiqueta: string;
  resultado: number;
  participacion: string;
  areas: string[];
  categorias: { nombre: string; notas: number[] }[];
  mejores: ClimaRanking[];
  peores: ClimaRanking[];
};

export type DesempenoData = {
  puntajeGlobal: number;
  /** Guardado en escala 0..1 (ej. 0.95 = 95%) igual que la hoja de Excel. */
  ejecucionGlobal: number;
  areas: { area: string; nota: number }[];
  niveles: { nivel: string; cantidad: number }[];
};

export type ExtraTH = {
  updatedAt?: string;
  updatedBy?: string | null;
  cursosMeta: Record<string, CursoMeta>;
  empleadosMeta: Record<string, EmpleadoMeta>;
  climaPeriodos: ClimaPeriodo[];
  desempeno: DesempenoData | null;
};

export type DatosTHImportados = {
  areas: string[];
  empleados: (Record<string, unknown> & { area_nombre?: string })[];
  empleadosMeta: Record<string, EmpleadoMeta>;
  retiros: Record<string, unknown>[];
  ausentismos: Record<string, unknown>[];
  incapacidades: Record<string, unknown>[];
  accidentes: Record<string, unknown>[];
  cursos: Record<string, unknown>[];
  cursosMeta: Record<string, CursoMeta>;
  capacitaciones: Record<string, unknown>[];
  climaPeriodos: ClimaPeriodo[];
  desempeno: DesempenoData | null;
};

export function extraVacioTH(): ExtraTH {
  return {
    cursosMeta: {},
    empleadosMeta: {},
    climaPeriodos: [],
    desempeno: null,
  };
}

export function soloDigitosTH(raw: unknown): string {
  return String(raw ?? "").replace(/\D/g, "");
}

function normTxt(raw: unknown): string {
  return String(raw ?? "")
    .replace(/\u00A0/g, " ")
    .replace(/\r\n/g, "\n")
    .trim();
}

function normClave(raw: unknown): string {
  return normTxt(raw)
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function limpiarFechaTH(raw: unknown): string | null {
  const s = normTxt(raw);
  if (!s) return null;
  const up = normClave(s);
  if (
    up === "NA" ||
    up === "N/A" ||
    up === "NO REGISTRA" ||
    up === "NO APLICA" ||
    up === "NO SE VENCE" ||
    up === "NO VENCE" ||
    /^X+$/i.test(up) ||
    up === "-"
  ) {
    return null;
  }

  // Serial Excel (desde 1930 -> ~10959 hasta 2100 -> ~73415)
  if (/^\d{4,5}(?:\.\d+)?$/.test(s)) {
    const serial = Number(s);
    if (Number.isFinite(serial) && serial >= 10000 && serial <= 80000) {
      const utcDays = Math.floor(serial - 25569);
      const d = new Date(utcDays * 86400 * 1000);
      if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    }
  }

  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    if (y >= 1925 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
    return null;
  }

  const dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(s);
  if (dmy) {
    const rawY = Number(dmy[3]);
    const y = dmy[3].length === 2 ? (rawY <= 35 ? 2000 + rawY : 1900 + rawY) : rawY;
    const p1 = Number(dmy[1]);
    const p2 = Number(dmy[2]);
    if (p1 === 0 || p2 === 0) return null; // ej. "0/03/2020" es fecha inválida en el Excel
    const dia = p1 > 12 ? p1 : p2 > 12 ? p2 : p1;
    const mes = p1 > 12 ? p2 : p2 > 12 ? p1 : p2;
    if (y >= 1925 && y <= 2100 && mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31) {
      return `${y}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
    }
  }

  return null;
}

/** Limpia montos colombianos reales: "$ 237.250", "1,300,000", "120.006.", "1089372.48". */
export function limpiarDineroTH(raw: unknown): { valor: number | null; textoExtra: string | null } {
  const s = normTxt(raw);
  if (!s) return { valor: null, textoExtra: null };
  const up = normClave(s);
  if (up === "NA" || up === "N/A" || up === "NO REGISTRA" || up === "-") {
    return { valor: null, textoExtra: null };
  }

  // Si contiene letras (ej. "Sanitas Premium", "Colsanitas") y ningún dígito, es nombre de plan
  if (/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(s) && !/\d/.test(s)) {
    return { valor: null, textoExtra: s };
  }

  let limpio = s.replace(/[$€£\s\u00A0]/g, "").replace(/[.,]+$/, "");
  if (!limpio) return { valor: null, textoExtra: null };

  // Formato con puntos de miles: 3.248.344 o 237.250 o 41.000
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(limpio)) {
    const n = Number(limpio.replace(/\./g, "").replace(",", "."));
    return { valor: Number.isFinite(n) ? Math.round(n) : null, textoExtra: null };
  }
  // Formato con comas de miles: 1,300,000 o 1,300,000.50
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(limpio)) {
    const n = Number(limpio.replace(/,/g, ""));
    return { valor: Number.isFinite(n) ? Math.round(n) : null, textoExtra: null };
  }
  // Decimal directo (ej. 1089372.48 o 291817.5)
  const nDir = Number(limpio.replace(",", "."));
  if (Number.isFinite(nDir)) {
    return { valor: Math.round(nDir), textoExtra: null };
  }

  const soloNum = limpio.replace(/[^0-9-]/g, "");
  if (soloNum) {
    const n = Number(soloNum);
    if (Number.isFinite(n)) return { valor: Math.round(n), textoExtra: null };
  }
  return { valor: null, textoExtra: s };
}

export function limpiarSiNoTH(raw: unknown): boolean | null {
  const s = normClave(raw);
  if (!s) return null;
  if (s === "SI" || s === "TRUE" || s === "1" || s === "ACTIVO") return true;
  if (s === "NO" || s === "FALSE" || s === "0" || s === "INACTIVO") return false;
  return null;
}

export function mesNombreANumero(raw: unknown): number | null {
  const s = normClave(raw);
  if (!s) return null;
  const n = Number(s);
  if (Number.isFinite(n) && n >= 1 && n <= 12) return Math.round(n);
  const idx = MESES_NOMBRES.findIndex(
    (m) => normClave(m) === s || s.startsWith(normClave(m).slice(0, 3)),
  );
  return idx >= 0 ? idx + 1 : null;
}

export function mesNumeroANombre(mes: unknown): string {
  const n = Number(mes);
  if (Number.isFinite(n) && n >= 1 && n <= 12) return MESES_NOMBRES[n - 1];
  return String(mes ?? "");
}

/** Recalcula Top 10 mejores y peores evaluados desde la matriz de Clima. */
export function calcularRankingsClima(p: {
  areas: string[];
  categorias: { nombre: string; notas: number[] }[];
}): { mejores: ClimaRanking[]; peores: ClimaRanking[] } {
  const pares: { subarea: string; categoria: string; nota: number }[] = [];
  for (const cat of p.categorias) {
    if (!cat.nombre.trim()) continue;
    p.areas.forEach((area, i) => {
      const v = Number(cat.notas[i]);
      if (area.trim() && Number.isFinite(v) && v > 0) {
        pares.push({
          subarea: area.trim(),
          categoria: cat.nombre.trim(),
          nota: Number(v.toFixed(2)),
        });
      }
    });
  }
  const mejores = [...pares]
    .sort((a, b) => b.nota - a.nota)
    .slice(0, 10)
    .map((x, idx) => ({ numero: idx + 1, ...x }));
  const peores = [...pares]
    .sort((a, b) => a.nota - b.nota)
    .slice(0, 10)
    .map((x, idx) => ({ numero: idx + 1, ...x }));
  return { mejores, peores };
}

/* =====================================================================
   1. LECTOR NATIVO DE .XLSX (ZIP + DeflateRaw, sin paquetes externos)
   ===================================================================== */

const decodeXml = (s: string): string =>
  s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

function colLetraAIndice(colLetters: string): number {
  let idx = 0;
  for (let i = 0; i < colLetters.length; i++) {
    idx = idx * 26 + (colLetters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

async function descomprimirDeflateRaw(compBytes: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(compBytes.byteLength);
  copy.set(compBytes);
  void writer.write(copy);
  void writer.close();

  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const ch of chunks) {
    out.set(ch, offset);
    offset += ch.byteLength;
  }
  return out;
}

async function extraerZipXlsx(buffer: ArrayBuffer): Promise<Record<string, string>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  let eocd = -1;
  const minPos = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("El archivo no es un libro Excel (.xlsx) válido.");

  const totalEntries = view.getUint16(eocd + 10, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder("utf-8");
  const archivos: Record<string, string> = {};

  let ptr = cdOffset;
  for (let e = 0; e < totalEntries; e++) {
    if (ptr + 46 > bytes.length || view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);
    const name = dec.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    if (!name.endsWith(".xml") && !name.endsWith(".rels")) continue;
    if (localHeaderOffset + 30 > bytes.length) continue;

    const lNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const compSlice = bytes.subarray(dataStart, dataStart + compSize);

    let rawBytes: Uint8Array;
    if (method === 0) rawBytes = compSlice;
    else if (method === 8) rawBytes = await descomprimirDeflateRaw(compSlice);
    else continue;

    archivos[name] = dec.decode(rawBytes);
  }
  return archivos;
}

function detectarEstilosFechaXlsx(stylesXml: string): Set<number> {
  const estilosFecha = new Set<number>();
  if (!stylesXml) return estilosFecha;

  const customDateFmts = new Set<number>();
  const numFmtRe = /<numFmt\b([^>]*)\/?>/g;
  let m: RegExpExecArray | null;
  while ((m = numFmtRe.exec(stylesXml)) !== null) {
    const idM = /\bnumFmtId="(\d+)"/.exec(m[1]);
    const codeM = /\bformatCode="([^"]*)"/.exec(m[1]);
    if (idM && codeM) {
      const code = codeM[1].replace(/\[[^\]]*\]/g, "").toLowerCase();
      if (/[dmy]/.test(code) && !/[#0]/.test(code.replace(/[dmy/\-.,:\s]/g, ""))) {
        customDateFmts.add(Number(idM[1]));
      }
    }
  }

  const cellXfsMatch = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(stylesXml);
  if (!cellXfsMatch) return estilosFecha;
  const xfRe = /<xf\b([^>]*)(?:\/>|>[\s\S]*?<\/xf>)/g;
  let idx = 0;
  while ((m = xfRe.exec(cellXfsMatch[1])) !== null) {
    const idM = /\bnumFmtId="(\d+)"/.exec(m[1]);
    if (idM) {
      const fmtId = Number(idM[1]);
      const esBuiltinFecha = (fmtId >= 14 && fmtId <= 22) || (fmtId >= 45 && fmtId <= 47);
      if (esBuiltinFecha || customDateFmts.has(fmtId)) estilosFecha.add(idx);
    }
    idx++;
  }
  return estilosFecha;
}

export async function leerLibroXlsxBuffer(buffer: ArrayBuffer): Promise<Record<string, string[][]>> {
  const entradas = await extraerZipXlsx(buffer);
  const sharedStrings: string[] = [];
  const ssXml = entradas["xl/sharedStrings.xml"] || "";
  if (ssXml) {
    const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
    let m: RegExpExecArray | null;
    while ((m = siRe.exec(ssXml)) !== null) {
      const tRe = /<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g;
      let tm: RegExpExecArray | null;
      let val = "";
      while ((tm = tRe.exec(m[1])) !== null) val += decodeXml(tm[1]);
      sharedStrings.push(val);
    }
  }

  const estilosFecha = detectarEstilosFechaXlsx(entradas["xl/styles.xml"] || "");

  const relsMap: Record<string, string> = {};
  const relsXml = entradas["xl/_rels/workbook.xml.rels"] || "";
  if (relsXml) {
    const relRe = /<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"[^>]*\/?>/g;
    let m: RegExpExecArray | null;
    while ((m = relRe.exec(relsXml)) !== null) {
      let target = m[2].replace(/^\/+/, "");
      if (!target.startsWith("xl/")) target = "xl/" + target.replace(/^\.\//, "");
      relsMap[m[1]] = target;
    }
  }
  // También capturar Relationship cuando Target viene antes que Id
  if (relsXml) {
    const tagRe = /<Relationship\b([^>]*)\/?>/g;
    let m: RegExpExecArray | null;
    while ((m = tagRe.exec(relsXml)) !== null) {
      const idM = /\bId="([^"]+)"/.exec(m[1]);
      const tM = /\bTarget="([^"]+)"/.exec(m[1]);
      if (idM && tM) {
        let target = tM[1].replace(/^\/+/, "");
        if (!target.startsWith("xl/")) target = "xl/" + target.replace(/^\.\//, "");
        relsMap[idM[1]] = target;
      }
    }
  }

  const wbXml = entradas["xl/workbook.xml"] || "";
  const listaHojas: { nombre: string; ruta: string }[] = [];
  const shTagRe = /<sheet\b([^>]*)\/?>/g;
  let sm: RegExpExecArray | null;
  let idxFallback = 1;
  while ((sm = shTagRe.exec(wbXml)) !== null) {
    const nM = /\bname="([^"]+)"/.exec(sm[1]);
    const rM = /\br:id="([^"]+)"/.exec(sm[1]);
    const nombre = nM ? decodeXml(nM[1]) : `Hoja ${idxFallback}`;
    const ruta = (rM && relsMap[rM[1]]) || `xl/worksheets/sheet${idxFallback}.xml`;
    listaHojas.push({ nombre, ruta });
    idxFallback++;
  }

  const resultado: Record<string, string[][]> = {};
  for (const h of listaHojas) {
    const xml = entradas[h.ruta];
    if (!xml) continue;
    const filas: string[][] = [];
    const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
    let rm: RegExpExecArray | null;
    while ((rm = rowRe.exec(xml)) !== null) {
      const rowArr: string[] = [];
      const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
      let cm: RegExpExecArray | null;
      let colCursor = 0;
      while ((cm = cellRe.exec(rm[1])) !== null) {
        const attrs = cm[1];
        const inner = cm[2] || "";
        const refM = /\br="([A-Z]+)\d+"/.exec(attrs);
        const colIdx = refM ? colLetraAIndice(refM[1]) : colCursor;
        colCursor = colIdx + 1;

        const tipoM = /\bt="([^"]+)"/.exec(attrs);
        const sM = /\bs="(\d+)"/.exec(attrs);
        const tipo = tipoM ? tipoM[1] : "";
        const styleIdx = sM ? Number(sM[1]) : -1;

        let valor = "";
        if (tipo === "inlineStr") {
          const tRe = /<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g;
          let tm: RegExpExecArray | null;
          while ((tm = tRe.exec(inner)) !== null) valor += decodeXml(tm[1]);
        } else {
          const vM = /<v>([\s\S]*?)<\/v>/.exec(inner);
          const rawV = vM ? decodeXml(vM[1]).trim() : "";
          if (tipo === "s") {
            const sIdx = Number(rawV);
            valor = Number.isFinite(sIdx) && sharedStrings[sIdx] !== undefined ? sharedStrings[sIdx] : rawV;
          } else if (tipo === "b") {
            valor = rawV === "1" ? "Sí" : "No";
          } else if (!tipo && styleIdx >= 0 && estilosFecha.has(styleIdx) && /^\d{4,5}(?:\.\d+)?$/.test(rawV)) {
            valor = limpiarFechaTH(rawV) ?? rawV;
          } else {
            valor = rawV;
          }
        }
        while (rowArr.length <= colIdx) rowArr.push("");
        rowArr[colIdx] = valor;
      }
      filas.push(rowArr);
    }
    resultado[h.nombre] = filas;
  }
  return resultado;
}

/* =====================================================================
   2. PARSER DE CSV / TEXTO PEGADO MULTI-HOJA (RFC-4180 con saltos internos)
   ===================================================================== */

export function tokenizarCsvMultilinea(texto: string, sep?: string): string[][] {
  const limpio = texto.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  // Detectar separador en la primera línea fuera de comillas
  let delimitador = sep || ",";
  if (!sep) {
    const primera = limpio.split("\n")[0] || "";
    const tabs = (primera.match(/\t/g) || []).length;
    const semis = (primera.match(/;/g) || []).length;
    const commas = (primera.match(/,/g) || []).length;
    if (tabs > commas && tabs >= semis) delimitador = "\t";
    else if (semis > commas) delimitador = ";";
  }

  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = "";
  let enComillas = false;

  for (let i = 0; i < limpio.length; i++) {
    const ch = limpio[i];
    if (enComillas) {
      if (ch === '"') {
        if (limpio[i + 1] === '"') {
          celda += '"';
          i++;
        } else {
          enComillas = false;
        }
      } else {
        celda += ch;
      }
    } else {
      if (ch === '"' && celda.trim() === "") {
        enComillas = true;
        celda = "";
      } else if (ch === delimitador) {
        fila.push(celda);
        celda = "";
      } else if (ch === "\n") {
        fila.push(celda);
        filas.push(fila);
        fila = [];
        celda = "";
      } else {
        celda += ch;
      }
    }
  }
  if (celda.length > 0 || fila.length > 0) {
    fila.push(celda);
    filas.push(fila);
  }
  return filas;
}

function detectarInicioSeccionPegada(
  filas: string[][],
  i: number,
): string | null {
  const r = filas[i] || [];
  const joined = r.map(normClave).join(" | ");
  const c0 = normClave(r[0]);

  if (joined.includes("PROCESOS") && joined.includes("CARGO") && joined.includes("NOMBRE COMPLETO")) {
    return "PERSONAL";
  }
  if (joined.includes("FECHA DE RETIRO") && joined.includes("MOTIVO DE RETIRO")) {
    return "RETIROS";
  }
  if (c0 === "BASE DE DATOS DE INCAPACIDADES") {
    const nextJoined = (filas[i + 1] || []).map(normClave).join(" | ");
    if (nextJoined.includes("RADICADO") || nextJoined.includes("FONDO DE SALUD")) {
      return "SEGUIMIENTO INCAPACIDADES";
    }
    return "AUSENTISMO";
  }
  if (joined.includes("NUMERO DE DOCUMENTO") && joined.includes("FECHA INICIO") && joined.includes("MOTIVO") && !joined.includes("RADICADO")) {
    return "AUSENTISMO";
  }
  if (joined.includes("FONDO DE SALUD") && joined.includes("RADICADO") && joined.includes("ESTADO")) {
    return "SEGUIMIENTO INCAPACIDADES";
  }
  if (c0.startsWith("RESULTADO GENERAL")) {
    return "CLIMA";
  }
  if (joined.includes("HUBO ACCIDENTE") || (joined.includes("ANO") && joined.includes("ACCIDENTES") && joined.includes("DIAS DE INCAPACIDAD"))) {
    return "ACCIDENTES";
  }
  if (c0.startsWith("PUNTAJE OBTENIDO")) {
    return "EVALUACION DE DESEMPEÑO";
  }
  if (
    joined.includes("CURSO DE BLS") ||
    (joined.includes("VIOLENCIA SEXUAL") && (joined.includes("POLIZA") || joined.includes("CEDULA")))
  ) {
    return "CURSOS Y POLIZA";
  }
  if (joined.includes("NOMBRE DE LA CAPACITACION") || (joined.includes("FACILITADOR") && joined.includes("MES PROGRAMADO"))) {
    return "CAPACITACIONES";
  }
  if (
    r.filter((x) => normTxt(x) !== "").length <= 4 &&
    c0 === "NOMBRE COMPLETO" &&
    normClave(r[1]).includes("FECHA NACIMIENTO") &&
    normClave(r[2]) === "MES"
  ) {
    return "CUMPLEAÑOS";
  }
  return null;
}

export function parsearTextoBaseTH(texto: string): Record<string, string[][]> {
  const filas = tokenizarCsvMultilinea(texto);
  const hojas: Record<string, string[][]> = {};
  let actual: string | null = null;

  for (let i = 0; i < filas.length; i++) {
    const nueva = detectarInicioSeccionPegada(filas, i);
    if (nueva) {
      // Si ya veníamos en AUSENTISMO/INCAPACIDADES con título en fila anterior, no duplicar
      if (
        (nueva === "AUSENTISMO" || nueva === "SEGUIMIENTO INCAPACIDADES") &&
        actual === nueva &&
        hojas[nueva]?.length === 1
      ) {
        hojas[nueva].push(filas[i]);
        continue;
      }
      actual = nueva;
      if (!hojas[actual]) hojas[actual] = [];
      hojas[actual].push(filas[i]);
    } else if (actual) {
      hojas[actual].push(filas[i]);
    }
  }

  // Si pegaron una sola tabla sin coincidir arriba, intentar clasificar por primera fila
  if (Object.keys(hojas).length === 0 && filas.length > 0) {
    hojas["HOJA_1"] = filas;
  }
  return hojas;
}

/* =====================================================================
   3. EXTRACTOR ESTRUCTURADO DE LAS HOJAS DE TALENTO HUMANO
   ===================================================================== */

function colIdxPorPatron(headers: string[], patrones: RegExp[]): number {
  const normH = headers.map(normClave);
  for (const pat of patrones) {
    const idx = normH.findIndex((h) => pat.test(h));
    if (idx >= 0) return idx;
  }
  return -1;
}

function buscarHoja(
  hojas: Record<string, string[][]>,
  predicadoNombre: (n: string) => boolean,
  predicadoContenido?: (filas: string[][]) => boolean,
): string[][] | null {
  for (const [nombre, filas] of Object.entries(hojas)) {
    if (predicadoNombre(normClave(nombre))) return filas;
  }
  if (predicadoContenido) {
    for (const filas of Object.values(hojas)) {
      if (predicadoContenido(filas)) return filas;
    }
  }
  return null;
}

export function extraerDatosTHDeHojas(hojas: Record<string, string[][]>): DatosTHImportados {
  const out: DatosTHImportados = {
    areas: [],
    empleados: [],
    empleadosMeta: {},
    retiros: [],
    ausentismos: [],
    incapacidades: [],
    accidentes: [],
    cursos: [],
    cursosMeta: {},
    capacitaciones: [],
    climaPeriodos: [],
    desempeno: null,
  };

  const areasSet = new Set<string>();
  const docPorNombreNorm = new Map<string, string>();

  // 1) PERSONAL
  const hPersonal = buscarHoja(
    hojas,
    (n) => n === "PERSONAL" || n.includes("EMPLEAD"),
    (f) => f.slice(0, 3).some((r) => r.map(normClave).join("|").includes("AUXILIO DE VIVIENDA")),
  );
  if (hPersonal && hPersonal.length > 1) {
    const hdrIdx = hPersonal.findIndex((r) => {
      const j = r.map(normClave).join("|");
      return j.includes("NOMBRE COMPLETO") && (j.includes("DOCUMENTO") || j.includes("CARGO"));
    });
    if (hdrIdx >= 0) {
      const H = hPersonal[hdrIdx];
      const iProc = colIdxPorPatron(H, [/^PROCESOS?$/, /AREA/]);
      const iCargo = colIdxPorPatron(H, [/^CARGO$/]);
      const iSede = colIdxPorPatron(H, [/^SEDE$/]);
      const iNom = colIdxPorPatron(H, [/NOMBRE COMPLETO/, /^NOMBRE$/]);
      const iDoc = colIdxPorPatron(H, [/NUM.*DOCUMENTO/, /^DOCUMENTO$/, /^CEDULA$/]);
      const iNac = colIdxPorPatron(H, [/FECHA.*NACIMIENTO/, /NACIMIENTO/]);
      const iSexo = colIdxPorPatron(H, [/^SEXO$/, /GENERO/]);
      const iCiv = colIdxPorPatron(H, [/ESTADO CIVIL/]);
      const iHij = colIdxPorPatron(H, [/^HIJOS$/]);
      const iNHij = colIdxPorPatron(H, [/N.*HIJOS/, /CUANTOS HIJOS/]);
      const iDir = colIdxPorPatron(H, [/DIRECCION/]);
      const iTel = colIdxPorPatron(H, [/^TELEFONO$/]);
      const iEst = colIdxPorPatron(H, [/GRADO DE ESTUDIO/, /ESTUDIO/]);
      const iProf = colIdxPorPatron(H, [/PROFESION/]);
      const iMail = colIdxPorPatron(H, [/EMAIL/, /CORREO/]);
      const iCont = colIdxPorPatron(H, [/TIPO DE CONTRATO/, /^CONTRATO$/]);
      const iIng = colIdxPorPatron(H, [/FECHA DE INGRESO/, /INGRESO/]);
      const iSal = colIdxPorPatron(H, [/^SALARIO$/]);
      const iAux = colIdxPorPatron(H, [/AUXILIO DE VIVIENDA/, /AUXILIO/]);
      const iBanco = colIdxPorPatron(H, [/BANCO/]);
      const iPen = colIdxPorPatron(H, [/FONDO.*PENSION/, /PENSION/]);
      const iCes = colIdxPorPatron(H, [/CESANTIA/]);
      const iEps = colIdxPorPatron(H, [/^EPS$/]);
      const iTrans = colIdxPorPatron(H, [/MEDIO DE TRANSPORTE/, /TRANSPORTE/]);
      const iTiem = colIdxPorPatron(H, [/TIEMPO EN LLEGAR/, /TIEMPO/]);
      const iPlan = colIdxPorPatron(H, [/PLAN COMPL/]);
      const iValPlan = colIdxPorPatron(H, [/VALOR DEL PLAN/]);
      const iNomEm = colIdxPorPatron(H, [/NOMBRE CONTACTO DE EMERGENCIA/]);
      const iTelEm = colIdxPorPatron(H, [/^CONTACTO DE EMERGENCIA$/, /TELEFONO.*EMERGENCIA/]);
      const iParEm = colIdxPorPatron(H, [/PARENTESCO/]);

      let ultimoProceso = "";
      const vistosDoc = new Set<string>();

      for (let rIdx = hdrIdx + 1; rIdx < hPersonal.length; rIdx++) {
        const r = hPersonal[rIdx];
        const procRaw = iProc >= 0 ? normTxt(r[iProc]).replace(/^["']+|["']+$/g, "").replace(/\s+/g, " ").trim() : "";
        if (procRaw) ultimoProceso = procRaw;
        const nombre = iNom >= 0 ? normTxt(r[iNom]).replace(/\s+/g, " ") : "";
        const doc = iDoc >= 0 ? soloDigitosTH(r[iDoc]) : "";
        if (!nombre || !doc) continue;
        if (vistosDoc.has(doc)) continue;
        vistosDoc.add(doc);

        if (ultimoProceso) areasSet.add(ultimoProceso);
        docPorNombreNorm.set(normClave(nombre), doc);

        const sal = iSal >= 0 ? limpiarDineroTH(r[iSal]).valor : null;
        const aux = iAux >= 0 ? limpiarDineroTH(r[iAux]).valor : null;
        const planParsed = iValPlan >= 0 ? limpiarDineroTH(r[iValPlan]) : { valor: null, textoExtra: null };
        if (planParsed.textoExtra) {
          out.empleadosMeta[doc] = { notaPlan: planParsed.textoExtra };
        }

        const nHijosRaw = iNHij >= 0 ? normTxt(r[iNHij]) : "";
        const numHijos = nHijosRaw !== "" && Number.isFinite(Number(nHijosRaw)) ? Math.round(Number(nHijosRaw)) : null;

        out.empleados.push({
          area_nombre: ultimoProceso || undefined,
          cargo: iCargo >= 0 ? normTxt(r[iCargo]) || null : null,
          sede: iSede >= 0 ? normTxt(r[iSede]) || null : null,
          nombre_completo: nombre,
          num_documento: doc,
          fecha_nacimiento: iNac >= 0 ? limpiarFechaTH(r[iNac]) : null,
          sexo: iSexo >= 0 ? normTxt(r[iSexo]).toUpperCase() || null : null,
          estado_civil: iCiv >= 0 ? normTxt(r[iCiv]) || null : null,
          tiene_hijos: iHij >= 0 ? limpiarSiNoTH(r[iHij]) : null,
          num_hijos: numHijos,
          direccion: iDir >= 0 ? normTxt(r[iDir]) || null : null,
          telefono: iTel >= 0 ? normTxt(r[iTel]) || null : null,
          grado_estudio: iEst >= 0 ? normTxt(r[iEst]) || null : null,
          profesion: iProf >= 0 ? normTxt(r[iProf]) || null : null,
          email: iMail >= 0 ? normTxt(r[iMail]) || null : null,
          tipo_contrato: iCont >= 0 ? normTxt(r[iCont]) || null : null,
          fecha_ingreso: iIng >= 0 ? limpiarFechaTH(r[iIng]) : null,
          salario: sal,
          auxilio_vivienda: aux,
          banco_cuenta: iBanco >= 0 ? normTxt(r[iBanco]) || null : null,
          fondo_pension: iPen >= 0 ? normTxt(r[iPen]) || null : null,
          fondo_cesantias: iCes >= 0 ? normTxt(r[iCes]) || null : null,
          eps: iEps >= 0 ? normTxt(r[iEps]) || null : null,
          medio_transporte: iTrans >= 0 ? normTxt(r[iTrans]) || null : null,
          tiempo_llegada: iTiem >= 0 ? normTxt(r[iTiem]) || null : null,
          plan_complementario: iPlan >= 0 ? limpiarSiNoTH(r[iPlan]) : null,
          valor_plan: planParsed.valor,
          contacto_emergencia: iNomEm >= 0 ? normTxt(r[iNomEm]) || null : null,
          telefono_emergencia: iTelEm >= 0 ? normTxt(r[iTelEm]) || null : null,
          parentesco_emergencia: iParEm >= 0 ? normTxt(r[iParEm]) || null : null,
          activo: true,
        });
      }
    }
  }
  out.areas = Array.from(areasSet);

  // 2) RETIROS
  const hRetiros = buscarHoja(
    hojas,
    (n) => n.includes("RETIRO"),
    (f) => f.slice(0, 3).some((r) => r.map(normClave).join("|").includes("MOTIVO DE RETIRO")),
  );
  if (hRetiros && hRetiros.length > 1) {
    const hdrIdx = hRetiros.findIndex((r) => r.map(normClave).join("|").includes("FECHA DE RETIRO"));
    if (hdrIdx >= 0) {
      const H = hRetiros[hdrIdx];
      const iDoc = colIdxPorPatron(H, [/CEDULA/, /DOCUMENTO/]);
      const iNom = colIdxPorPatron(H, [/NOMBRE/]);
      const iCargo = colIdxPorPatron(H, [/CARGO/]);
      const iFecha = colIdxPorPatron(H, [/FECHA DE RETIRO/, /FECHA/]);
      const iMot = colIdxPorPatron(H, [/MOTIVO/]);
      for (let i = hdrIdx + 1; i < hRetiros.length; i++) {
        const r = hRetiros[i];
        const doc = iDoc >= 0 ? soloDigitosTH(r[iDoc]) : "";
        const nom = iNom >= 0 ? normTxt(r[iNom]).replace(/\s+/g, " ") : "";
        const fecha = iFecha >= 0 ? limpiarFechaTH(r[iFecha]) : null;
        if (!doc || !nom || !fecha) continue;
        out.retiros.push({
          num_documento: doc,
          nombre_completo: nom,
          cargo: iCargo >= 0 ? normTxt(r[iCargo]) || null : null,
          fecha_retiro: fecha,
          motivo: iMot >= 0 ? normTxt(r[iMot]) || null : null,
        });
      }
    }
  }

  // 3) AUSENTISMO
  const hAus = buscarHoja(
    hojas,
    (n) => n.includes("AUSENT"),
    (f) =>
      f.slice(0, 4).some((r) => {
        const j = r.map(normClave).join("|");
        return j.includes("NUMERO DE DOCUMENTO") && j.includes("MOTIVO") && !j.includes("RADICADO");
      }),
  );
  if (hAus && hAus.length > 1) {
    const hdrIdx = hAus.findIndex((r) => {
      const j = r.map(normClave).join("|");
      return j.includes("NOMBRE") && j.includes("MOTIVO");
    });
    if (hdrIdx >= 0) {
      const H = hAus[hdrIdx];
      const iArea = colIdxPorPatron(H, [/AREA/]);
      const iNom = colIdxPorPatron(H, [/NOMBRE/]);
      const iDoc = colIdxPorPatron(H, [/DOCUMENTO/, /CEDULA/, /^CC$/]);
      const iIni = colIdxPorPatron(H, [/FECHA INICIO/, /INICIO/]);
      const iFin = colIdxPorPatron(H, [/FECHA FIN/, /^FIN$/]);
      const iDias = colIdxPorPatron(H, [/DIAS/]);
      const iMot = colIdxPorPatron(H, [/MOTIVO/]);
      const iEps = colIdxPorPatron(H, [/EPS/]);
      for (let i = hdrIdx + 1; i < hAus.length; i++) {
        const r = hAus[i];
        const nom = iNom >= 0 ? normTxt(r[iNom]).replace(/\s+/g, " ") : "";
        const doc = iDoc >= 0 ? soloDigitosTH(r[iDoc]) : "";
        const ini = iIni >= 0 ? limpiarFechaTH(r[iIni]) : null;
        if (!nom || !doc || !ini) continue;
        const diasNum = iDias >= 0 ? Number(normTxt(r[iDias])) : NaN;
        out.ausentismos.push({
          area: iArea >= 0 ? normTxt(r[iArea]) || null : null,
          nombre_completo: nom,
          num_documento: doc,
          fecha_inicio: ini,
          fecha_fin: iFin >= 0 ? limpiarFechaTH(r[iFin]) : null,
          numero_dias: Number.isFinite(diasNum) ? Math.round(diasNum) : null,
          motivo: iMot >= 0 ? normTxt(r[iMot]) || null : null,
          eps: iEps >= 0 ? normTxt(r[iEps]) || null : null,
        });
      }
    }
  }

  // 4) SEGUIMIENTO INCAPACIDADES (Recobro)
  const hInc = buscarHoja(
    hojas,
    (n) => n.includes("SEGUIMIENTO") || n.includes("INCAPACIDAD") || n.includes("RECOBRO"),
    (f) => f.slice(0, 4).some((r) => r.map(normClave).join("|").includes("RADICADO")),
  );
  if (hInc && hInc.length > 1) {
    const hdrIdx = hInc.findIndex((r) => {
      const j = r.map(normClave).join("|");
      return j.includes("NOMBRE") && (j.includes("RADICADO") || j.includes("FONDO DE SALUD"));
    });
    if (hdrIdx >= 0) {
      const H = hInc[hdrIdx];
      const iNom = colIdxPorPatron(H, [/^NOMBRE/]);
      const iDoc = colIdxPorPatron(H, [/^CC$/, /DOCUMENTO/, /CEDULA/]);
      const iFondo = colIdxPorPatron(H, [/FONDO DE SALUD/, /EPS/]);
      const iTipo = colIdxPorPatron(H, [/TIPO DE INCAPACIDAD/, /^TIPO$/]);
      const iDias = colIdxPorPatron(H, [/DIAS/]);
      const iIni = colIdxPorPatron(H, [/FECHA DE INICIO/, /INICIO/]);
      const iFin = colIdxPorPatron(H, [/FECHA FIN/]);
      const iRad = colIdxPorPatron(H, [/RADICADO/]);
      const iVal = colIdxPorPatron(H, [/^VALOR/]);
      const iEst = colIdxPorPatron(H, [/^ESTADO$/]);
      const iPago = colIdxPorPatron(H, [/FECHA DE PAGO/, /PAGO/]);
      const iCom = colIdxPorPatron(H, [/COMENTARIO/, /OBSERVACION/]);

      for (let i = hdrIdx + 1; i < hInc.length; i++) {
        const r = hInc[i];
        const nom = iNom >= 0 ? normTxt(r[iNom]).replace(/\s+/g, " ") : "";
        const doc = iDoc >= 0 ? soloDigitosTH(r[iDoc]) : "";
        if (!nom || !doc) continue;
        const diasNum = iDias >= 0 ? Number(normTxt(r[iDias])) : NaN;
        let est = iEst >= 0 ? normTxt(r[iEst]).toUpperCase() : "";
        if (est.startsWith("RADICAD")) est = "RADICADA";
        else if (est.startsWith("PAGAD")) est = "PAGADO";

        out.incapacidades.push({
          nombre_completo: nom,
          num_documento: doc,
          fondo_salud: iFondo >= 0 ? normTxt(r[iFondo]) || null : null,
          tipo_incapacidad: iTipo >= 0 ? normTxt(r[iTipo]) || null : null,
          numero_dias: Number.isFinite(diasNum) ? Math.round(diasNum) : null,
          fecha_inicio: iIni >= 0 ? limpiarFechaTH(r[iIni]) : null,
          fecha_fin: iFin >= 0 ? limpiarFechaTH(r[iFin]) : null,
          radicado: iRad >= 0 ? normTxt(r[iRad]).replace(/\.+$/, "") || null : null,
          valor: iVal >= 0 ? limpiarDineroTH(r[iVal]).valor : null,
          estado: est || null,
          fecha_pago: iPago >= 0 ? limpiarFechaTH(r[iPago]) : null,
          comentario: iCom >= 0 ? normTxt(r[iCom]) || null : null,
        });
      }
    }
  }

  // 5) ACCIDENTES
  const hAcc = buscarHoja(
    hojas,
    (n) => n.includes("ACCIDENT"),
    (f) => f.slice(0, 3).some((r) => r.map(normClave).join("|").includes("HUBO ACCIDENTE")),
  );
  if (hAcc && hAcc.length > 1) {
    const hdrIdx = hAcc.findIndex((r) => r.map(normClave).join("|").includes("MES"));
    if (hdrIdx >= 0) {
      const H = hAcc[hdrIdx];
      const iAnio = colIdxPorPatron(H, [/ANO/]);
      const iMes = colIdxPorPatron(H, [/^MES$/]);
      const iHubo = colIdxPorPatron(H, [/HUBO ACCIDENTE/]);
      const iNum = colIdxPorPatron(H, [/ACCIDENTES/]);
      const iTipo = colIdxPorPatron(H, [/TIPO/]);
      const iArea = colIdxPorPatron(H, [/AREA/]);
      const iDias = colIdxPorPatron(H, [/DIAS/]);
      const iObs = colIdxPorPatron(H, [/OBSERVACION/]);

      for (let i = hdrIdx + 1; i < hAcc.length; i++) {
        const r = hAcc[i];
        const anio = iAnio >= 0 ? Number(normTxt(r[iAnio])) : NaN;
        const mes = iMes >= 0 ? mesNombreANumero(r[iMes]) : null;
        if (!Number.isFinite(anio) || !mes) continue;
        const nAccRaw = iNum >= 0 ? normTxt(r[iNum]) : "";
        const dIncRaw = iDias >= 0 ? normTxt(r[iDias]) : "";
        out.accidentes.push({
          anio: Math.round(anio),
          mes,
          hubo_accidente: (iHubo >= 0 ? limpiarSiNoTH(r[iHubo]) : null) ?? false,
          num_accidentes: nAccRaw !== "" && Number.isFinite(Number(nAccRaw)) ? Math.round(Number(nAccRaw)) : 0,
          tipo_accidente: iTipo >= 0 ? normTxt(r[iTipo]) || null : null,
          area: iArea >= 0 ? normTxt(r[iArea]) || null : null,
          dias_incapacidad: dIncRaw !== "" && Number.isFinite(Number(dIncRaw)) ? Math.round(Number(dIncRaw)) : 0,
          observaciones: iObs >= 0 ? normTxt(r[iObs]) || null : null,
        });
      }
    }
  }

  // 6) CURSOS Y POLIZA
  const hCur = buscarHoja(
    hojas,
    (n) => n.includes("CURSO") || n.includes("POLIZA"),
    (f) => f.slice(0, 3).some((r) => r.map(normClave).join("|").includes("CURSO DE BLS")),
  );
  if (hCur && hCur.length > 1) {
    const hdrIdx = hCur.findIndex((r) => r.map(normClave).join("|").includes("BLS"));
    if (hdrIdx >= 0) {
      const H = hCur[hdrIdx];
      const iCargo = colIdxPorPatron(H, [/CARGO/]);
      const iNom = colIdxPorPatron(H, [/NOMBRE/]);
      const iDoc = colIdxPorPatron(H, [/CEDULA/, /DOCUMENTO/]);
      const iBls = colIdxPorPatron(H, [/BLS/]);
      const iVio = colIdxPorPatron(H, [/VIOLENCIA/]);
      const iPol = colIdxPorPatron(H, [/POLIZA/]);
      let ultimoContrato = "";
      const vistosCursoDoc = new Set<string>();

      const leerCeldaCurso = (raw: unknown): { fecha: string | null; modo?: ModoCursoEspecial } => {
        const s = normClave(raw);
        if (!s) return { fecha: null };
        if (/^X+$/.test(s) || s === "NO APLICA" || s === "NA" || s === "N/A") {
          return { fecha: null, modo: "NO_APLICA" };
        }
        if (s.includes("NO SE VENCE") || s.includes("NO VENCE") || s === "PERMANENTE") {
          return { fecha: null, modo: "NO_VENCE" };
        }
        return { fecha: limpiarFechaTH(raw) };
      };

      for (let i = hdrIdx + 1; i < hCur.length; i++) {
        const r = hCur[i];
        const col0 = normTxt(r[0]);
        if (col0 && (iCargo > 0 || normClave(H[0]) === "")) ultimoContrato = col0;
        const nom = iNom >= 0 ? normTxt(r[iNom]).replace(/\s+/g, " ") : "";
        let doc = iDoc >= 0 ? soloDigitosTH(r[iDoc]) : "";
        if (!doc && nom) doc = docPorNombreNorm.get(normClave(nom)) || "";
        if (!nom || !doc || vistosCursoDoc.has(doc)) continue;
        vistosCursoDoc.add(doc);

        const bls = iBls >= 0 ? leerCeldaCurso(r[iBls]) : { fecha: null };
        const vio = iVio >= 0 ? leerCeldaCurso(r[iVio]) : { fecha: null };
        const pol = iPol >= 0 ? leerCeldaCurso(r[iPol]) : { fecha: null };

        if (bls.modo || vio.modo || pol.modo) {
          out.cursosMeta[doc] = {
            ...(bls.modo ? { bls: bls.modo } : {}),
            ...(vio.modo ? { violencia: vio.modo } : {}),
            ...(pol.modo ? { poliza: pol.modo } : {}),
          };
        }

        out.cursos.push({
          tipo_contrato: ultimoContrato || null,
          cargo: iCargo >= 0 ? normTxt(r[iCargo]) || null : null,
          nombre_completo: nom,
          num_documento: doc,
          vence_bls: bls.fecha,
          vence_violencia: vio.fecha,
          vence_poliza: pol.fecha,
        });
      }
    }
  }

  // 7) CAPACITACIONES
  const hCap = buscarHoja(
    hojas,
    (n) => n.includes("CAPACITAC"),
    (f) => f.slice(0, 3).some((r) => r.map(normClave).join("|").includes("FACILITADOR")),
  );
  if (hCap && hCap.length > 1) {
    const hdrIdx = hCap.findIndex((r) => r.map(normClave).join("|").includes("FACILITADOR"));
    if (hdrIdx >= 0) {
      const H = hCap[hdrIdx];
      const iNom = colIdxPorPatron(H, [/NOMBRE/]);
      const iPub = colIdxPorPatron(H, [/PUBLICO/]);
      const iResp = colIdxPorPatron(H, [/RESPONSABLE/]);
      const iFac = colIdxPorPatron(H, [/FACILITADOR/]);
      const iMes = colIdxPorPatron(H, [/MES PROGRAMADO/, /^MES$/]);
      const iProg = colIdxPorPatron(H, [/FECHA PROGRAMADA/]);
      const iEjec = colIdxPorPatron(H, [/FECHA EJECUTADA/]);
      const iEst = colIdxPorPatron(H, [/ESTADO/]);
      const iReal = colIdxPorPatron(H, [/REALIZO/]);
      const iAsis = colIdxPorPatron(H, [/ASISTENTES/]);

      for (let i = hdrIdx + 1; i < hCap.length; i++) {
        const r = hCap[i];
        const nombre = iNom >= 0 ? normTxt(r[iNom]) : "";
        if (!nombre) continue;
        const asisRaw = iAsis >= 0 ? normTxt(r[iAsis]) : "";
        out.capacitaciones.push({
          nombre,
          publico_objetivo: iPub >= 0 ? normTxt(r[iPub]) || null : null,
          responsable: iResp >= 0 ? normTxt(r[iResp]) || null : null,
          facilitador: iFac >= 0 ? normTxt(r[iFac]) || null : null,
          mes_programado: iMes >= 0 ? normTxt(r[iMes]) || null : null,
          fecha_programada: iProg >= 0 ? limpiarFechaTH(r[iProg]) : null,
          fecha_ejecutada: iEjec >= 0 ? limpiarFechaTH(r[iEjec]) : null,
          estado: iEst >= 0 ? normTxt(r[iEst]) || null : null,
          se_realizo: iReal >= 0 ? limpiarSiNoTH(r[iReal]) : null,
          numero_asistentes:
            asisRaw !== "" && Number.isFinite(Number(asisRaw)) ? Math.round(Number(asisRaw)) : null,
        });
      }
    }
  }

  // 8) CLIMA ORGANIZACIONAL
  const hClima = buscarHoja(
    hojas,
    (n) => n.includes("CLIMA"),
    (f) => f.some((r) => normClave(r[0]).startsWith("RESULTADO GENERAL")),
  );
  if (hClima && hClima.length > 0) {
    const starts: number[] = [];
    hClima.forEach((r, idx) => {
      if (normClave(r[0]).startsWith("RESULTADO GENERAL")) starts.push(idx);
    });
    starts.forEach((sIdx, bi) => {
      const eIdx = starts[bi + 1] !== undefined ? starts[bi + 1] : hClima.length;
      const block = hClima.slice(sIdx, eIdx);
      const resultado = parseFloat(String(block[0]?.[1] ?? "0").replace(",", ".")) || 0;
      const partRaw = normTxt(block[0]?.[4] ?? "");
      let participacion = partRaw;
      if (partRaw && !partRaw.includes("%") && Number.isFinite(Number(partRaw))) {
        const pn = Number(partRaw);
        participacion = `${(pn <= 1 ? pn * 100 : pn).toFixed(pn === 1 ? 0 : 2)}%`;
      }

      let etiqueta = `Periodo ${bi + 1}`;
      for (const r of block) {
        if (/periodo|encuesta/i.test(normTxt(r[0]))) {
          etiqueta = normTxt(r[0]);
          break;
        }
      }

      const catRowIdx = block.findIndex((r) => normClave(r[0]) === "CATEGORIAS");
      const areas: string[] = [];
      const categorias: { nombre: string; notas: number[] }[] = [];
      let mejores: ClimaRanking[] = [];
      let peores: ClimaRanking[] = [];

      if (catRowIdx >= 0) {
        const headRow = block[catRowIdx];
        const excl = [
          "nota",
          "categoria",
          "puntaje",
          "resultado",
          "total",
          "promedio",
          "numero",
          "sub",
          "mejor",
          "peor",
          "calificacion",
          "rango",
        ];
        const colsAreas: number[] = [];
        headRow.forEach((h, ci) => {
          if (ci === 0) return;
          const s = normTxt(h);
          if (!s) return;
          const sl = normClave(s).toLowerCase();
          if (excl.some((w) => sl === w || sl.includes("mejor") || sl.includes("numero") || sl.includes("sub"))) {
            return;
          }
          areas.push(s);
          colsAreas.push(ci);
        });

        for (let i = catRowIdx + 1; i < block.length; i++) {
          const row = block[i];
          const catNom = normTxt(row[0]);
          if (!catNom) continue;
          const notas = colsAreas.map((ci) => parseFloat(String(row[ci] ?? "0").replace(",", ".")) || 0);
          if (notas.some((v) => v > 0)) {
            categorias.push({ nombre: catNom, notas });
          }
        }

        const calc = calcularRankingsClima({ areas, categorias });
        mejores = calc.mejores;
        peores = calc.peores;
      }

      out.climaPeriodos.push({
        id: `clima-${bi + 1}-${Date.now()}`,
        etiqueta,
        resultado,
        participacion,
        areas,
        categorias,
        mejores,
        peores,
      });
    });
  }

  // 9) EVALUACION DE DESEMPEÑO
  const hDesp = buscarHoja(
    hojas,
    (n) => n.includes("DESEM"),
    (f) => f.slice(0, 3).some((r) => normClave(r[0]).startsWith("PUNTAJE OBTENIDO")),
  );
  if (hDesp && hDesp.length > 0) {
    const puntajeGlobal = parseFloat(String(hDesp[0]?.[1] ?? "0").replace(",", ".")) || 0;
    let ejecRaw = parseFloat(String(hDesp[0]?.[4] ?? "0").replace("%", "").replace(",", ".")) || 0;
    if (ejecRaw > 1) ejecRaw = Number((ejecRaw / 100).toFixed(4));

    const areaHdrIdx = hDesp.findIndex((r) => r.some((c) => normClave(c) === "AREA"));
    const areas: { area: string; nota: number }[] = [];
    if (areaHdrIdx >= 0) {
      for (let i = areaHdrIdx + 1; i < hDesp.length; i++) {
        const nomA = normTxt(hDesp[i][0]);
        if (!nomA) continue;
        areas.push({
          area: nomA,
          nota: parseFloat(String(hDesp[i][1] ?? "0").replace(",", ".")) || 0,
        });
      }
    }

    const nivHdrIdx = hDesp.findIndex((r) => r.some((c) => normClave(c).includes("NIVEL DE DESEMPENO")));
    const niveles: { nivel: string; cantidad: number }[] = [];
    if (nivHdrIdx >= 0) {
      const colNiv = hDesp[nivHdrIdx].findIndex((c) => normClave(c).includes("NIVEL"));
      const colCant = colNiv >= 0 ? colNiv + 1 : 4;
      for (let i = nivHdrIdx + 1; i < hDesp.length; i++) {
        const niv = normTxt(hDesp[i][colNiv]);
        if (!niv) continue;
        niveles.push({
          nivel: niv,
          cantidad: parseInt(normTxt(hDesp[i][colCant]), 10) || 0,
        });
      }
    }

    out.desempeno = {
      puntajeGlobal,
      ejecucionGlobal: ejecRaw,
      areas,
      niveles,
    };
  }

  return out;
}

/* =====================================================================
   4. CONSTRUCTOR NATIVO DE LIBRO .XLSX MULTI-HOJA (ZIP STORE + CRC32)
   ===================================================================== */

export type CeldaXlsx = string | number | boolean | null | undefined | { fechaIso: string };

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function escapeXml(s: string): string {
  return s
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function indiceAColLetra(idx0: number): string {
  let n = idx0 + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function fechaIsoASerialExcel(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  // +0.5 (mediodía) evita desfases de día por zona horaria UTC-5 en lectores JS
  return Math.round(utc / 86400000) + 25569 + 0.5;
}

function construirSheetXml(filas: CeldaXlsx[][]): string {
  const partes: string[] = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>',
  ];

  for (let rIdx = 0; rIdx < filas.length; rIdx++) {
    const fila = filas[rIdx];
    const rowNum = rIdx + 1;
    const celdasXml: string[] = [];
    for (let cIdx = 0; cIdx < fila.length; cIdx++) {
      const val = fila[cIdx];
      if (val === null || val === undefined || val === "") continue;
      const ref = `${indiceAColLetra(cIdx)}${rowNum}`;
      if (typeof val === "object" && "fechaIso" in val) {
        const serial = fechaIsoASerialExcel(val.fechaIso);
        if (serial !== null) {
          celdasXml.push(`<c r="${ref}" s="1"><v>${serial}</v></c>`);
        } else if (val.fechaIso) {
          celdasXml.push(`<c r="${ref}" t="inlineStr"><is><t>${escapeXml(val.fechaIso)}</t></is></c>`);
        }
      } else if (typeof val === "number" && Number.isFinite(val)) {
        celdasXml.push(`<c r="${ref}"><v>${val}</v></c>`);
      } else if (typeof val === "boolean") {
        celdasXml.push(`<c r="${ref}" t="inlineStr"><is><t>${val ? "Sí" : "No"}</t></is></c>`);
      } else {
        const str = String(val);
        const preserve = /^\s|\s$|\n/.test(str) ? ' xml:space="preserve"' : "";
        celdasXml.push(`<c r="${ref}" t="inlineStr"><is><t${preserve}>${escapeXml(str)}</t></is></c>`);
      }
    }
    partes.push(`<row r="${rowNum}">${celdasXml.join("")}</row>`);
  }

  partes.push("</sheetData></worksheet>");
  return partes.join("");
}

function empaquetarZipStore(entradas: { ruta: string; contenido: string }[]): Uint8Array {
  const enc = new TextEncoder();
  const items = entradas.map((e) => {
    const nameBytes = enc.encode(e.ruta);
    const dataBytes = enc.encode(e.contenido);
    return { nameBytes, dataBytes, crc: crc32(dataBytes), offset: 0 };
  });

  let localSize = 0;
  let cdSize = 0;
  for (const it of items) {
    it.offset = localSize;
    localSize += 30 + it.nameBytes.length + it.dataBytes.length;
    cdSize += 46 + it.nameBytes.length;
  }

  const total = localSize + cdSize + 22;
  const buf = new ArrayBuffer(total);
  const view = new DataView(buf);
  const out = new Uint8Array(buf);

  let pos = 0;
  for (const it of items) {
    view.setUint32(pos, 0x04034b50, true);
    view.setUint16(pos + 4, 20, true);
    view.setUint16(pos + 6, 0x0800, true); // UTF-8 filename flag
    view.setUint16(pos + 8, 0, true); // STORE
    view.setUint16(pos + 10, 0, true);
    view.setUint16(pos + 12, 0x21, true);
    view.setUint32(pos + 14, it.crc, true);
    view.setUint32(pos + 18, it.dataBytes.length, true);
    view.setUint32(pos + 22, it.dataBytes.length, true);
    view.setUint16(pos + 26, it.nameBytes.length, true);
    view.setUint16(pos + 28, 0, true);
    out.set(it.nameBytes, pos + 30);
    out.set(it.dataBytes, pos + 30 + it.nameBytes.length);
    pos += 30 + it.nameBytes.length + it.dataBytes.length;
  }

  const cdOffset = pos;
  for (const it of items) {
    view.setUint32(pos, 0x02014b50, true);
    view.setUint16(pos + 4, 20, true);
    view.setUint16(pos + 6, 20, true);
    view.setUint16(pos + 8, 0x0800, true);
    view.setUint16(pos + 10, 0, true);
    view.setUint16(pos + 12, 0, true);
    view.setUint16(pos + 14, 0x21, true);
    view.setUint32(pos + 16, it.crc, true);
    view.setUint32(pos + 20, it.dataBytes.length, true);
    view.setUint32(pos + 24, it.dataBytes.length, true);
    view.setUint16(pos + 28, it.nameBytes.length, true);
    view.setUint16(pos + 30, 0, true);
    view.setUint16(pos + 32, 0, true);
    view.setUint16(pos + 34, 0, true);
    view.setUint16(pos + 36, 0, true);
    view.setUint32(pos + 38, 0, true);
    view.setUint32(pos + 42, it.offset, true);
    out.set(it.nameBytes, pos + 46);
    pos += 46 + it.nameBytes.length;
  }

  view.setUint32(pos, 0x06054b50, true);
  view.setUint16(pos + 4, 0, true);
  view.setUint16(pos + 6, 0, true);
  view.setUint16(pos + 8, items.length, true);
  view.setUint16(pos + 10, items.length, true);
  view.setUint32(pos + 12, cdSize, true);
  view.setUint32(pos + 16, cdOffset, true);
  view.setUint16(pos + 20, 0, true);

  return out;
}

export function construirLibroXlsxGenerico(
  hojas: { nombre: string; filas: CeldaXlsx[][] }[],
): Uint8Array {
  const entradas: { ruta: string; contenido: string }[] = [];

  const overrides = hojas
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("");

  entradas.push({
    ruta: "[Content_Types].xml",
    contenido:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      overrides +
      "</Types>",
  });

  entradas.push({
    ruta: "_rels/.rels",
    contenido:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      "</Relationships>",
  });

  entradas.push({
    ruta: "xl/styles.xml",
    contenido:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      "</cellXfs>" +
      "</styleSheet>",
  });

  const sheetsTags = hojas
    .map(
      (h, i) =>
        `<sheet name="${escapeXml(h.nombre.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
    )
    .join("");

  entradas.push({
    ruta: "xl/workbook.xml",
    contenido:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      `<sheets>${sheetsTags}</sheets></workbook>`,
  });

  const wbRels = hojas
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join("");

  entradas.push({
    ruta: "xl/_rels/workbook.xml.rels",
    contenido:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      wbRels +
      `<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      "</Relationships>",
  });

  hojas.forEach((h, i) => {
    entradas.push({
      ruta: `xl/worksheets/sheet${i + 1}.xml`,
      contenido: construirSheetXml(h.filas),
    });
  });

  return empaquetarZipStore(entradas);
}

const celdaFecha = (v: unknown): CeldaXlsx => {
  if (!v) return "";
  const s = String(v).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? { fechaIso: s } : s;
};

/** Construye el libro Excel completo de 10 hojas desde las tablas en vivo de WorkCenter. */
export function construirLibroXlsxTH(params: {
  areas: { id: number; nombre: string }[];
  empleados: Record<string, unknown>[];
  retiros: Record<string, unknown>[];
  ausentismos: Record<string, unknown>[];
  incapacidades: Record<string, unknown>[];
  accidentes: Record<string, unknown>[];
  cursos: Record<string, unknown>[];
  capacitaciones: Record<string, unknown>[];
  extra: ExtraTH;
}): Uint8Array {
  const areaMap = new Map<number, string>();
  params.areas.forEach((a) => areaMap.set(Number(a.id), a.nombre));

  // Solo activos van a PERSONAL y CUMPLEAÑOS (igual que el Excel original)
  const activos = params.empleados.filter((e) => e.activo !== false);

  // 1) PERSONAL (32 columnas exactas del Excel)
  const filasPersonal: CeldaXlsx[][] = [
    [
      "N°",
      "PROCESOS",
      "CARGO",
      "Sede",
      "NOMBRE COMPLETO",
      "NUM DOCUMENTO",
      "FECHA NACIMIENTO",
      "SEXO",
      "ESTADO CIVIL",
      "HIJOS",
      "N° HIJOS",
      "DIRECCIÓN",
      "TELÉFONO",
      "GRADO DE ESTUDIO",
      "PROFESION",
      "EMAIL",
      "TIPO DE CONTRATO",
      "FECHA DE INGRESO",
      "SALARIO ",
      "AUXILIO DE VIVIENDA",
      "TOTAL SALARIO",
      "BANCO DE LA CUENTA",
      "FONDO PENSIÓN",
      "FONDO DE CESANTIAS",
      "EPS",
      "MEDIO DE TRANSPORTE",
      "TIEMPO EN LLEGAR AL TRABAJO ",
      "PLAN COMPLENTARIO EN SALUD",
      "VALOR DEL PLAN ",
      "NOMBRE CONTACTO DE EMERGENCIA",
      "CONTACTO DE EMERGENCIA",
      "PARENTESCO",
    ],
  ];

  activos.forEach((e, idx) => {
    const doc = soloDigitosTH(e.num_documento);
    const metaEmp = params.extra.empleadosMeta[doc];
    const sal = e.salario != null && e.salario !== "" ? Number(e.salario) : null;
    const aux = e.auxilio_vivienda != null && e.auxilio_vivienda !== "" ? Number(e.auxilio_vivienda) : null;
    const total = (sal ?? 0) + (aux ?? 0);
    const areaNom = e.area_id != null ? areaMap.get(Number(e.area_id)) ?? "" : "";
    const valPlan: CeldaXlsx =
      e.valor_plan != null && e.valor_plan !== ""
        ? Number(e.valor_plan)
        : metaEmp?.notaPlan || "";

    filasPersonal.push([
      idx + 1,
      areaNom,
      String(e.cargo ?? ""),
      String(e.sede ?? ""),
      String(e.nombre_completo ?? ""),
      String(e.num_documento ?? ""),
      celdaFecha(e.fecha_nacimiento),
      String(e.sexo ?? ""),
      String(e.estado_civil ?? ""),
      e.tiene_hijos === true ? "Si" : e.tiene_hijos === false ? "No" : "",
      e.num_hijos != null ? Number(e.num_hijos) : "",
      String(e.direccion ?? ""),
      String(e.telefono ?? ""),
      String(e.grado_estudio ?? ""),
      String(e.profesion ?? ""),
      String(e.email ?? ""),
      String(e.tipo_contrato ?? ""),
      celdaFecha(e.fecha_ingreso),
      sal ?? "",
      aux ?? 0,
      sal !== null || aux !== null ? total : "",
      String(e.banco_cuenta ?? ""),
      String(e.fondo_pension ?? ""),
      String(e.fondo_cesantias ?? ""),
      String(e.eps ?? ""),
      String(e.medio_transporte ?? ""),
      String(e.tiempo_llegada ?? ""),
      e.plan_complementario === true ? "Si" : e.plan_complementario === false ? "No" : "",
      valPlan,
      String(e.contacto_emergencia ?? ""),
      String(e.telefono_emergencia ?? ""),
      String(e.parentesco_emergencia ?? ""),
    ]);
  });

  // 2) RETIROS
  const filasRetiros: CeldaXlsx[][] = [
    ["CEDULA", "NOMBRE COMPLETO", "CARGO", "FECHA DE RETIRO", "MOTIVO DE RETIRO"],
    ...params.retiros.map((r) => [
      String(r.num_documento ?? ""),
      String(r.nombre_completo ?? ""),
      String(r.cargo ?? ""),
      celdaFecha(r.fecha_retiro),
      String(r.motivo ?? ""),
    ]),
  ];

  // 3) AUSENTISMO (Fila 1 título, Fila 2 encabezados reales)
  const filasAus: CeldaXlsx[][] = [
    ["BASE DE DATOS DE INCAPACIDADES", "", "", "", "", "", "", "", ""],
    ["Nº", "AREA", "NOMBRE COMPLETO", "NUMERO DE DOCUMENTO", "FECHA INICIO", "FECHA FIN", "NUMERO DE DÍAS", "MOTIVO", "EPS"],
    ...params.ausentismos.map((a, idx) => [
      idx + 1,
      String(a.area ?? ""),
      String(a.nombre_completo ?? ""),
      String(a.num_documento ?? ""),
      celdaFecha(a.fecha_inicio),
      celdaFecha(a.fecha_fin),
      a.numero_dias != null ? Number(a.numero_dias) : "",
      String(a.motivo ?? ""),
      String(a.eps ?? ""),
    ]),
  ];

  // 4) SEGUIMIENTO INCAPACIDADES (Fila 1 título, Fila 2 encabezados)
  const filasInc: CeldaXlsx[][] = [
    ["BASE DE DATOS DE INCAPACIDADES", "", "", "", "", "", "", "", "", "", "", ""],
    [
      "NOMBRE",
      "CC",
      "FONDO DE SALUD",
      "TIPO DE INCAPACIDAD",
      "NUMERO DE DIAS",
      "FECHA DE INICIO",
      "FECHA FIN.",
      "RADICADO",
      "VALOR",
      "ESTADO",
      "Fecha de pago",
      "COMENTARIO",
    ],
    ...params.incapacidades.map((inc) => [
      String(inc.nombre_completo ?? ""),
      String(inc.num_documento ?? ""),
      String(inc.fondo_salud ?? ""),
      String(inc.tipo_incapacidad ?? ""),
      inc.numero_dias != null ? Number(inc.numero_dias) : "",
      celdaFecha(inc.fecha_inicio),
      celdaFecha(inc.fecha_fin),
      String(inc.radicado ?? ""),
      inc.valor != null ? Number(inc.valor) : "",
      String(inc.estado ?? ""),
      celdaFecha(inc.fecha_pago),
      String(inc.comentario ?? ""),
    ]),
  ];

  // 5) CLIMA
  const filasClima: CeldaXlsx[][] = [];
  for (const p of params.extra.climaPeriodos) {
    const ranks =
      p.mejores?.length || p.peores?.length ? { mejores: p.mejores, peores: p.peores } : calcularRankingsClima(p);
    filasClima.push(["RESULTADO GENERAL", p.resultado, "", "PARTICIPACIÓN", p.participacion]);
    filasClima.push([]);
    const sepCol = p.areas.length + 1;
    const titleRow: CeldaXlsx[] = new Array(sepCol + 10).fill("");
    titleRow[0] = p.etiqueta;
    titleRow[sepCol + 1] = "Mejores evaluados";
    titleRow[sepCol + 6] = "Peores evaluados";
    filasClima.push(titleRow);

    const hdrRow: CeldaXlsx[] = ["CATEGORIAS", ...p.areas, "", "Número", "Sub-área", "Categoría", "Nota", "", "Número", "Sub-área", "Categoría", "Nota"];
    filasClima.push(hdrRow);

    const maxRows = Math.max(p.categorias.length, ranks.mejores.length, ranks.peores.length);
    for (let i = 0; i < maxRows; i++) {
      const cat = p.categorias[i];
      const mej = ranks.mejores[i];
      const peo = ranks.peores[i];
      const filaC: CeldaXlsx[] = [
        cat ? cat.nombre : "",
        ...p.areas.map((_, ai) => (cat && cat.notas[ai] !== undefined ? cat.notas[ai] : "")),
        "",
        mej ? mej.numero : "",
        mej ? mej.subarea : "",
        mej ? mej.categoria : "",
        mej ? mej.nota : "",
        "",
        peo ? peo.numero : "",
        peo ? peo.subarea : "",
        peo ? peo.categoria : "",
        peo ? peo.nota : "",
      ];
      filasClima.push(filaC);
    }
  }

  // 6) ACCIDENTES (orden cronológico para la gráfica mensual)
  const accOrdenados = [...params.accidentes].sort((a, b) =>
    Number(a.anio) !== Number(b.anio) ? Number(a.anio) - Number(b.anio) : Number(a.mes) - Number(b.mes),
  );
  const filasAcc: CeldaXlsx[][] = [
    ["AÑO", "MES", "¿HUBO ACCIDENTE?", "Nº ACCIDENTES", "TIPO DE ACCIDENTE", "ÁREA", "DÍAS DE INCAPACIDAD", "OBSERVACIONES"],
    ...accOrdenados.map((a) => [
      Number(a.anio) || "",
      mesNumeroANombre(a.mes),
      a.hubo_accidente ? "Sí" : "No",
      Number(a.num_accidentes) || 0,
      String(a.tipo_accidente ?? ""),
      String(a.area ?? ""),
      Number(a.dias_incapacidad) || 0,
      String(a.observaciones ?? ""),
    ]),
  ];

  // 7) EVALUACION DE DESEMPEÑO
  const filasDesp: CeldaXlsx[][] = [];
  if (params.extra.desempeno) {
    const d = params.extra.desempeno;
    filasDesp.push(["PUNTAJE OBTENIDO", d.puntajeGlobal, "", "EJECUCIÓN", d.ejecucionGlobal]);
    filasDesp.push([]);
    filasDesp.push(["Notas por nivel organizacional", "", "", "Resultados de la Evaluación de Desempeño del Personal", ""]);
    filasDesp.push(["Area", "Nota", "", "Nivel de desempeño", "Cantidad de colaboradores"]);
    const maxD = Math.max(d.areas.length, d.niveles.length);
    for (let i = 0; i < maxD; i++) {
      filasDesp.push([
        d.areas[i]?.area ?? "",
        d.areas[i]?.nota ?? "",
        "",
        d.niveles[i]?.nivel ?? "",
        d.niveles[i]?.cantidad ?? "",
      ]);
    }
  }

  // 8) CURSOS Y POLIZA
  const filasCursos: CeldaXlsx[][] = [
    ["TIPO CONTRATO", "CARGO", "NOMBRE COMPLETO", "CEDULA", "CURSO DE BLS", "CURSO DE VIOLENCIA SEXUAL", "POLIZA"],
    ...params.cursos.map((c) => {
      const doc = soloDigitosTH(c.num_documento);
      const m = params.extra.cursosMeta[doc];
      const fmtCurso = (fecha: unknown, modo?: ModoCursoEspecial): CeldaXlsx => {
        if (modo === "NO_APLICA") return "No aplica";
        if (modo === "NO_VENCE") return "No se vence";
        return celdaFecha(fecha);
      };
      return [
        String(c.tipo_contrato ?? ""),
        String(c.cargo ?? ""),
        String(c.nombre_completo ?? ""),
        String(c.num_documento ?? ""),
        fmtCurso(c.vence_bls, m?.bls),
        fmtCurso(c.vence_violencia, m?.violencia),
        fmtCurso(c.vence_poliza, m?.poliza),
      ];
    }),
  ];

  // 9) CAPACITACIONES
  const filasCap: CeldaXlsx[][] = [
    [
      "ID",
      "Nombre de la capacitación",
      "Publico objeto",
      "Responsable",
      "Facilitador",
      "Mes programado",
      "Fecha programada",
      "Fecha ejecutada",
      "Estado",
      "¿Se realizó?",
      "Número de asistentes",
    ],
    ...params.capacitaciones.map((c, idx) => [
      idx + 1,
      String(c.nombre ?? ""),
      String(c.publico_objetivo ?? ""),
      String(c.responsable ?? ""),
      String(c.facilitador ?? ""),
      String(c.mes_programado ?? ""),
      celdaFecha(c.fecha_programada),
      celdaFecha(c.fecha_ejecutada),
      String(c.estado ?? ""),
      c.se_realizo === true ? "Sí" : c.se_realizo === false ? "No" : "",
      c.numero_asistentes != null ? Number(c.numero_asistentes) : "",
    ]),
  ];

  // 10) CUMPLEAÑOS (calculada automáticamente desde Personal activo)
  const filasCumple: CeldaXlsx[][] = [
    ["NOMBRE COMPLETO", "FECHA NACIMIENTO", "MES"],
    ...activos
      .filter((e) => Boolean(e.fecha_nacimiento))
      .map((e) => {
        const iso = String(e.fecha_nacimiento).slice(0, 10);
        const mesIdx = Number(iso.split("-")[1]) - 1;
        const mesTxt = MESES_NOMBRES[mesIdx]?.toLowerCase() ?? "";
        return [String(e.nombre_completo ?? ""), celdaFecha(iso), mesTxt];
      }),
  ];

  const hojasFinales: { nombre: string; filas: CeldaXlsx[][] }[] = [
    { nombre: "PERSONAL", filas: filasPersonal },
    { nombre: "RETIROS", filas: filasRetiros },
    { nombre: "AUSENTISMO", filas: filasAus },
    { nombre: "SEGUIMIENTO INCAPACIDADES", filas: filasInc },
  ];
  if (filasClima.length > 0) {
    hojasFinales.push({ nombre: "CLIMA", filas: filasClima });
  }
  hojasFinales.push({ nombre: "ACCIDENTES", filas: filasAcc });
  if (filasDesp.length > 0) {
    hojasFinales.push({ nombre: "EVALUACION DE DESEMPEÑO", filas: filasDesp });
  }
  hojasFinales.push(
    { nombre: "CURSOS Y POLIZA", filas: filasCursos },
    { nombre: "CAPACITACIONES", filas: filasCap },
    { nombre: "CUMPLEAÑOS", filas: filasCumple },
  );

  return construirLibroXlsxGenerico(hojasFinales);
}
