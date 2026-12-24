// Skylog V2.0 — Reportes: generadores de PDF, uno por formato. Todos se
// generan 100% client-side al momento de descargar (mismo criterio que
// v1: nunca se persiste el archivo) y usan `pdfCommon.js` para el
// encabezado/logo/nota de trazabilidad compartidos. Solo cubre datos
// 100% reales de V2 (flights/aircraft/batteries/mantenimiento/
// tripulación/capacitación/proveedores) — nada de SPI/GAP/manuales/VOR-MOR
// todavía, porque esas piezas no existen en V2 (documentado en la
// bitácora, no fabricado aquí).
import autoTable from 'jspdf-autotable';
import { HEAD_STYLES, resolveLogo, fetchBitaflyLogo, addLogo, drawReportHeader, drawFooterNote, slugify, dominantLogoColor, formPalette } from './pdfCommon';

const TABLE_STYLES = { fontSize: 7, cellPadding: 1.3, lineColor: [220, 220, 220], lineWidth: 0.1 };

// Cuadrícula vacía para diligenciar a mano cuando el formato se descarga en blanco: filas con borde y altura cómoda.
const BLANK_GRID_ROWS = 14;
const blankGrid = (cols) => Array.from({ length: BLANK_GRID_ROWS }, () => Array(cols).fill(''));
const GRID_ROW_STYLES = { minCellHeight: 8, fillColor: [255, 255, 255], lineColor: [150, 165, 180], lineWidth: 0.2 };

// Encabezado y primera línea de los formatos de tabla (Capacitación, Tiempos de Servicio, Programación, ETA, Tripulación,
// Indicadores): el mismo encabezado de ancho completo de los formatos por casillas (logo y NIT | título | código, versión y
// fecha), con el subtítulo en una franja debajo. Así todos los formatos tienen la misma presentación.
async function baseDoc({ orgName, logoUrl, title, subtitle, format, org }) {
  const { jsPDF } = await import('jspdf');
  const logo = (await resolveLogo(logoUrl)) || (await fetchBitaflyLogo());
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const palette = formPalette(await dominantLogoColor(logo));
  const kit = createFormKit(doc, { logo, nit: org?.nit ? `NIT: ${org.nit}` : '', title: String(title).toUpperCase(), format, palette });
  kit.header();
  if (subtitle) kit.section(subtitle);
  // Cabecera de las tablas con la misma paleta de los formatos por casillas (fondo suave, texto del color de la marca).
  Object.assign(HEAD_STYLES, { fillColor: palette.tint, textColor: palette.accent, fontStyle: 'bold', lineColor: palette.line, lineWidth: 0.2 });
  return { doc, startY: kit.y + 5 };
}

function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
function fmtDateTime(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function fmtHours(h) {
  return h == null ? '—' : Number(h).toFixed(1);
}

// ── Formato por casillas (Libro de Vuelo y Libro de UAS) ─────────────────────────────────────────────────────────
// Hoja horizontal con encabezado (logo + NIT | título | código/versión/fecha) y secciones de casillas. Lo que el
// sistema no registra queda en blanco para diligenciarlo a mano.
const FORM_L = 10;
const FORM_W = 277;
function createFormKit(doc, { logo, nit, title, format, palette, width }) {
  const W = width || FORM_W;
  const wide = W === FORM_W;
  const logoW = wide ? 100 : 62;
  const boxW = wide ? 57 : 48;
  const titleW = W - logoW - boxW;
  const { accent, ink, tint, line } = palette;
  const today = new Date().toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const kit = { y: 10, x: FORM_L, w: W }; // x/w: media hoja izquierda o derecha en formatos de dos columnas
  doc.setDrawColor(...line);
  doc.setLineWidth(0.3);
  doc.setTextColor(...ink);

  kit.header = () => {
    const y = kit.y;
    doc.rect(FORM_L, y, logoW, 24);
    doc.rect(FORM_L + logoW, y, titleW, 24);
    doc.setFillColor(...tint);
    const version = format?.version || '1.0';
    const boxes = format?.code ? [`CÓDIGO: ${format.code}`, `VERSIÓN: ${version}`, `FECHA: ${today}`] : [`VERSIÓN: ${version}`, `FECHA: ${today}`];
    const bh = 24 / boxes.length;
    boxes.forEach((_, i) => doc.rect(FORM_L + logoW + titleW, y + i * bh, boxW, bh, 'FD'));
    addLogo(doc, logo, FORM_L + 3, y + 2, logoW - 6, 17);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'bold');
    if (nit) doc.text(nit, FORM_L + logoW / 2, y + 22.5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(wide ? 14 : 11);
    doc.setFont('helvetica', 'bold');
    doc.text(title, FORM_L + logoW + titleW / 2, y + 13.5, { align: 'center', maxWidth: titleW - 4 });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    boxes.forEach((t, i) => doc.text(t, FORM_L + logoW + titleW + boxW / 2, y + i * bh + bh / 2 + 1.2, { align: 'center', maxWidth: boxW - 2 }));
    doc.setFillColor(...accent);
    doc.rect(FORM_L, y + 24, W, 1, 'F');
    kit.y += 25;
  };

  kit.section = (name) => {
    doc.setFillColor(...tint);
    doc.rect(kit.x, kit.y, kit.w, 6, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...accent);
    doc.text(name, kit.x + kit.w / 2, kit.y + 4.3, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...ink);
    kit.y += 6;
  };

  // Texto de UNA línea dentro de una celda de altura fija: si no cabe baja la letra (hasta 5,5 pt) y, si aún no cabe, corta con «…».
  const fitText = (text, maxW, size = 8) => {
    let t = String(text);
    let fs = size;
    doc.setFontSize(fs);
    while (doc.getTextWidth(t) > maxW && fs > 5.5) {
      fs -= 0.5;
      doc.setFontSize(fs);
    }
    if (doc.getTextWidth(t) > maxW) {
      while (t.length > 1 && doc.getTextWidth(`${t}…`) > maxW) t = t.slice(0, -1);
      t = `${t}…`;
    }
    return t;
  };

  // cols = [{ w, label }]; values = textos de la fila de abajo (0 se dibuja, vacío no).
  kit.row = (cols, values) => {
    const labelH = 6;
    const valueH = 6;
    let x = kit.x;
    cols.forEach((c, i) => {
      doc.setFillColor(...tint);
      doc.rect(x, kit.y, c.w, labelH, 'FD');
      doc.rect(x, kit.y + labelH, c.w, valueH);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(c.label, x + c.w / 2, kit.y + labelH / 2 + 1.1, { align: 'center', maxWidth: c.w - 2 });
      const v = values[i];
      if (v !== undefined && v !== null && v !== '') {
        doc.text(fitText(v, c.w - 2), x + c.w / 2, kit.y + labelH + valueH / 2 + 1.2, { align: 'center' });
        doc.setFontSize(8);
      }
      x += c.w;
    });
    kit.y += labelH + valueH;
  };

  kit.box = (text, h = 28) => {
    doc.rect(kit.x, kit.y, kit.w, h);
    if (text) {
      doc.setFontSize(8);
      doc.text(String(text), kit.x + 2, kit.y + 5, { maxWidth: kit.w - 4 });
    }
    kit.y += h;
  };

  // Fila de captura (solo casillas de valor) para llenar a mano.
  kit.valueRow = (widths, values, h = 8) => {
    let x = FORM_L;
    widths.forEach((w, i) => {
      doc.rect(x, kit.y, w, h);
      if (values[i] !== undefined && values[i] !== null && values[i] !== '') {
        doc.text(fitText(values[i], w - 2), x + w / 2, kit.y + h / 2 + 1.2, { align: 'center' });
        doc.setFontSize(8);
      }
      x += w;
    });
    kit.y += h;
  };

  // Tabla de criterios: cabecera tintada (rótulos) y filas con borde; la primera columna es texto a la izquierda.
  kit.tableHead = (cols) => {
    let x = FORM_L;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    cols.forEach((c) => {
      doc.setFillColor(...tint);
      doc.rect(x, kit.y, c.w, 6, 'FD');
      doc.setTextColor(...accent);
      doc.text(c.label, x + c.w / 2, kit.y + 4.2, { align: 'center', maxWidth: c.w - 2 });
      x += c.w;
    });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...ink);
    kit.y += 6;
  };
  kit.tableRow = (cols, first, h = 6) => {
    doc.setFontSize(8);
    const lines = first ? doc.splitTextToSize(String(first), cols[0].w - 4) : [];
    const rowH = Math.max(h, lines.length * 3.8 + 2.4);
    let x = FORM_L;
    cols.forEach((c) => {
      doc.rect(x, kit.y, c.w, rowH);
      x += c.w;
    });
    if (lines.length) doc.text(lines, FORM_L + 2, kit.y + 4);
    kit.y += rowH;
    return rowH;
  };

  kit.footnote = (text) => {
    doc.setFontSize(6.5);
    doc.setTextColor(110);
    doc.text(text, FORM_L, kit.y + 5);
    doc.setTextColor(...ink);
  };
  return kit;
}

const hoursLabel = (h, digits = 1) => (h != null && h !== '' ? `${Number(h).toFixed(digits)} h` : '');
const statusLabel = (st) => (st === 'disponible' || st === 'operativa' ? 'Activa' : st ? 'Inactiva' : '');

// Una hoja del Libro de Vuelo (un vuelo, o en blanco si `f` viene vacío). Compartida por el Libro de Vuelo y el formato unificado.
function drawFlightSheet(doc, { logo, nit, fmt, palette, periodLabel, extra, empty, title = 'LIBRO DE VUELO' }, f) {
  const kit = createFormKit(doc, { logo, nit, title, format: fmt, palette });
  kit.header();

  // Sin vuelos pero con una aeronave elegida: el formato sale con los datos de esa aeronave.
  const ac = f.aircraft || extra.aircraft || {};
  const acId = f.aircraft_id || extra.aircraft?.id;
  const model = ac.model || {};
  const pilot = f.pilot || {};
  const tk = f.takeoff_at ? new Date(f.takeoff_at) : null;
  const ld = f.landing_at ? new Date(f.landing_at) : null;
  const hm = (d) => (d ? d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Bogota' }) : '');
  const cycles = (extra.cycles || []).filter((c) => c.aircraft_id === acId && (!tk || new Date(c.takeoff_at) <= tk)).length;
  const events = (extra.maintenance || []).filter((e) => e.aircraft_id === acId && (!tk || new Date(e.performed_at) <= tk));
  const major = events.find((e) => e.type !== 'menor');
  const minor = events.find((e) => e.type === 'menor');
  const hourOfDay = tk ? Number(tk.toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Bogota' })) % 24 : null;
  const schedule = hourOfDay == null ? '' : hourOfDay >= 6 && hourOfDay < 18 ? 'Diurno' : 'Nocturno';
  const dur = empty ? '0 h' : hoursLabel(f.total_time, 2);

  kit.section('AERONAVE');
  kit.row([{ w: 55, label: 'Marca' }, { w: 55, label: 'Modelo' }, { w: 55, label: 'Fabricante' }, { w: 56, label: 'Número de serie' }, { w: 56, label: 'RUAS' }], [model.brand, model.model, model.brand, ac.serial_number, ac.ruas_number]);
  kit.row(
    [{ w: 55, label: 'Ciclos/Aterrizajes' }, { w: 55, label: 'Horas de inicio del UA' }, { w: 55, label: 'Estado actual de la aeronave' }, { w: 56, label: 'Tiempo total del UA' }, { w: 56, label: 'Horas TT motores' }],
    [empty && !acId ? 0 : cycles, '', statusLabel(ac.operational_status), hoursLabel(ac.total_hours) || (empty ? '0 h' : ''), empty ? '0 h' : '']
  );

  kit.section('OPERACIÓN');
  kit.row([{ w: 92, label: 'Lugar de la operación' }, { w: 92, label: 'Tipo de operación' }, { w: 93, label: 'Tipo de condición visual' }], [f.location, f.mission_type, f.visual_condition]);
  kit.row([{ w: 69, label: 'Horario' }, { w: 69, label: 'Hora de despegue / inicio op' }, { w: 69, label: 'Hora de aterrizaje / fin op' }, { w: 70, label: 'Tiempo total de la operación' }], [schedule, hm(tk), hm(ld), dur]);

  kit.section('PILOTO UAS');
  kit.row([{ w: 110, label: 'Nombre' }, { w: 60, label: 'Tipo de documento' }, { w: 60, label: 'Número de documento' }, { w: 47, label: 'CIPU' }], [pilot.full_name, pilot.document_type, pilot.document_number, pilot.license_number]);

  kit.section('MANTENIMIENTO MAYOR');
  kit.row([{ w: 69, label: 'Fecha del último mantenimiento' }, { w: 69, label: 'Nombre del proveedor de mantenimiento' }, { w: 69, label: 'Horas TT del UA' }, { w: 70, label: 'Fecha del próximo mantenimiento' }], [major ? fmtDate(major.performed_at) : '', major?.performer?.full_name, major?.performed_at_aircraft_hours != null ? `${major.performed_at_aircraft_hours} h` : '', '']);

  kit.section('MANTENIMIENTO MENOR REALIZADO');
  kit.row([{ w: 69, label: 'Fecha del último mantenimiento' }, { w: 138, label: 'Nombre Piloto UAS' }, { w: 70, label: 'CIPU' }], [minor ? fmtDate(minor.performed_at) : '', minor?.performer?.full_name, minor?.performer?.license_number]);

  kit.section('OBSERVACIONES');
  kit.box(f.notes);
  kit.footnote(`${periodLabel ? `Periodo: ${periodLabel} · ` : ''}Generado el ${new Date().toLocaleString('es-CO')} · Creado con BITAFLY`);
}

// Libro de Vuelo: un formato por vuelo (una hoja). Sin vuelos sale en blanco con los totales en 0 (con los datos de
// la aeronave si `extra.aircraft` viene).
export async function generateFlightLogPdf(flights, { orgName, logoUrl, periodLabel, format, extra = {} }) {
  const { jsPDF } = await import('jspdf');
  const logo = (await resolveLogo(logoUrl)) || (await fetchBitaflyLogo());
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nit = extra.org?.nit ? `NIT: ${extra.org.nit}` : '';
  const fmt = format || extra.format;
  const empty = !flights || !flights.length;
  const list = empty ? [{}] : flights;
  const palette = formPalette(await dominantLogoColor(logo));

  const ctx = { logo, nit, fmt, palette, periodLabel, extra, empty };
  list.slice().reverse().forEach((f, idx) => {
    if (idx > 0) doc.addPage();
    drawFlightSheet(doc, ctx, f);
  });

  doc.save(`libro-de-vuelo-${slugify(orgName)}.pdf`);
}

// Libro de la Aeronave (formato unificado): por cada aeronave, primero su hoja de resumen (Libro de UAS: datos, totales
// acumulados y mantenimiento) y después una hoja por cada vuelo del periodo (Libro de Vuelo). `units` lo arma
// /api/reportes/uas y `flightsData` (vuelos + ciclos + mantenimiento + aeronave) /api/reportes/vuelos. Sin datos sale una
// hoja de resumen y una de vuelo en blanco.
const LOGBOOK_TITLE = 'BITÁCORA DE VUELO AERONAVE';
export async function generateAircraftLogbookPdf({ units, flights, extra = {}, org }, { orgName, logoUrl, format, periodLabel }) {
  const { jsPDF } = await import('jspdf');
  const logo = (await resolveLogo(logoUrl)) || (await fetchBitaflyLogo());
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nit = (org || extra.org)?.nit ? `NIT: ${(org || extra.org).nit}` : '';
  const palette = formPalette(await dominantLogoColor(logo));
  const list = units && units.length ? units : [{ aircraft: {}, flights: {}, major: null, minor: null }];
  const flightsOf = (acId) => (flights || []).filter((f) => !acId || f.aircraft_id === acId);
  let first = true;
  const nextPage = () => { if (!first) doc.addPage(); first = false; };

  list.forEach((u) => {
    nextPage();
    drawUasSheet(doc, { logo, nit, format, palette, title: LOGBOOK_TITLE }, u);
    const acId = u.aircraft?.id;
    const own = flightsOf(acId);
    const ctx = { logo, nit, fmt: format, palette, periodLabel, title: LOGBOOK_TITLE, extra: { ...extra, aircraft: u.aircraft?.id ? u.aircraft : extra.aircraft }, empty: !own.length };
    // Sin vuelos en el periodo solo se deja el resumen de la aeronave; sin aeronaves, una hoja de vuelo en blanco.
    if (!own.length && !acId) {
      doc.addPage();
      drawFlightSheet(doc, ctx, {});
      return;
    }
    own.slice().reverse().forEach((f) => {
      doc.addPage();
      drawFlightSheet(doc, ctx, f);
    });
  });

  doc.save(`libro-de-la-aeronave-${slugify(orgName)}.pdf`);
}

// Bitácora de Vuelo del Piloto UAS (resumen): una hoja por piloto con sus horas totales, por aeronave y por línea de vista.
// `pilots` lo arma /api/reportes/bitacora-piloto. Sin pilotos sale una hoja en blanco con los totales en 0.
export async function generatePilotSummaryPdf(pilots, { orgName, logoUrl, periodLabel, format, org }) {
  const { jsPDF } = await import('jspdf');
  const logo = (await resolveLogo(logoUrl)) || (await fetchBitaflyLogo());
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nit = org?.nit ? `NIT: ${org.nit}` : '';
  const list = pilots && pilots.length ? pilots : [{ person: {}, flights: 0, hours: 0, los: {}, aircraft: [] }];
  const palette = formPalette(await dominantLogoColor(logo));
  const h2 = (h) => hoursLabel(h || 0, 2);

  list.forEach((p, idx) => {
    if (idx > 0) doc.addPage();
    const kit = createFormKit(doc, { logo, nit, title: 'BITÁCORA DE VUELO DEL PILOTO UAS', format, palette });
    kit.header();
    const person = p.person || {};
    const docType = String(person.document_type || '').toUpperCase();
    const mark = (re) => (re.test(docType) ? 'X' : '');
    const los = p.los || {};

    kit.section('INFORMACIÓN DEL PILOTO UAS');
    kit.row(
      [{ w: 100, label: 'Nombre' }, { w: 25, label: 'CC' }, { w: 25, label: 'CE' }, { w: 30, label: 'PASAPORTE' }, { w: 50, label: 'Número de documento' }, { w: 47, label: 'CIPU' }],
      [person.full_name, mark(/^(CC|CEDULA|CÉDULA)/), mark(/^(CE|EXTRANJER)/), mark(/PASAPORTE|^PA$/), person.document_number, person.license_number]
    );

    kit.section('RESUMEN DE HORAS VOLADAS');
    kit.row(
      [{ w: 69, label: 'Horas totales voladas' }, { w: 69, label: 'Vuelos realizados' }, { w: 139, label: 'Periodo' }],
      [h2(p.hours), p.flights || 0, p.person?.full_name || p.flights ? periodLabel || 'Todo el historial' : periodLabel || '']
    );

    kit.section('HORAS POR TIPO DE VISIÓN');
    kit.row(
      [{ w: 69, label: 'VLOS (línea de vista visual)' }, { w: 69, label: 'EVLOS (línea de vista extendida)' }, { w: 69, label: 'BVLOS (más allá de la línea de vista)' }, { w: 70, label: 'Sin clasificar' }],
      [h2(los.VLOS), h2(los.EVLOS), h2(los.BVLOS), h2(los.other)]
    );

    kit.section('HORAS POR AERONAVE (UAS)');
    const body = (p.aircraft || []).map((a) => [a.serial, a.ruas || '', a.model || '', a.flights, h2(a.hours)]);
    autoTable(doc, {
      startY: kit.y,
      margin: { left: FORM_L, right: 297 - FORM_L - FORM_W, top: 10, bottom: 14 },
      head: [['Número de serie', 'RUAS', 'Marca y modelo', 'Vuelos', 'Horas voladas']],
      body: body.length ? body : [['', '', '', '0', '0.00 h']],
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 1.8, lineColor: palette.line, lineWidth: 0.3, textColor: palette.ink },
      headStyles: { fillColor: palette.tint, textColor: palette.accent, fontStyle: 'bold', halign: 'center' },
      bodyStyles: { halign: 'center' },
      foot: body.length ? [['', '', 'Total', p.flights || 0, h2(p.hours)]] : undefined,
      footStyles: { fillColor: palette.tint, textColor: palette.ink, fontStyle: 'bold', halign: 'center' },
    });
    const y = (doc.lastAutoTable?.finalY || kit.y) + 6;
    doc.setFontSize(6.5);
    doc.setTextColor(110);
    doc.text(`${periodLabel ? `Periodo: ${periodLabel} · ` : ''}Generado el ${new Date().toLocaleString('es-CO')} · Creado con BITAFLY`, FORM_L, Math.min(y, 205));
    doc.setTextColor(...palette.ink);
  });

  doc.save(`bitacora-de-vuelo-piloto-${slugify(orgName)}.pdf`);
}

// Una hoja del Libro de UAS (una aeronave con sus totales acumulados). Compartida por el Libro de UAS y el formato unificado.
function drawUasSheet(doc, { logo, nit, format, palette, title = 'LIBRO DE UAS' }, u) {
  const kit = createFormKit(doc, { logo, nit, title, format, palette });
  kit.header();
  const ac = u.aircraft || {};
  const model = ac.model || {};
  const fl = u.flights || {};

  kit.section('AERONAVE');
  kit.row([{ w: 55, label: 'Marca' }, { w: 55, label: 'Modelo' }, { w: 55, label: 'Fabricante' }, { w: 56, label: 'Número de serie' }, { w: 56, label: 'RUAS' }], [model.brand, model.model, model.brand, ac.serial_number, ac.ruas_number]);
  kit.row(
    [{ w: 69, label: 'Estado actual de la aeronave' }, { w: 69, label: 'Horas de inicio del UA' }, { w: 69, label: 'Tiempo total del UA' }, { w: 70, label: 'Horas TT motores' }],
    [statusLabel(ac.operational_status), '', hoursLabel(ac.total_hours) || '0 h', '']
  );

  kit.section('TOTALES DE OPERACIÓN');
  kit.row(
    [{ w: 69, label: 'Vuelos registrados' }, { w: 69, label: 'Ciclos/Aterrizajes' }, { w: 69, label: 'Horas de vuelo registradas' }, { w: 70, label: 'Último vuelo' }],
    [fl.count || 0, fl.count || 0, hoursLabel(fl.hours, 2) || '0 h', fl.last ? fmtDate(fl.last) : '']
  );
  kit.row([{ w: 92, label: 'Primer vuelo registrado' }, { w: 92, label: 'Último piloto' }, { w: 93, label: 'Última condición visual' }], [fl.first ? fmtDate(fl.first) : '', fl.lastPilot, fl.lastCondition]);

  kit.section('MANTENIMIENTO MAYOR');
  kit.row(
    [{ w: 69, label: 'Fecha del último mantenimiento' }, { w: 69, label: 'Nombre del proveedor de mantenimiento' }, { w: 69, label: 'Horas TT del UA' }, { w: 70, label: 'Fecha del próximo mantenimiento' }],
    [u.major ? fmtDate(u.major.performed_at) : '', u.major?.performer?.full_name, u.major?.performed_at_aircraft_hours != null ? `${u.major.performed_at_aircraft_hours} h` : '', '']
  );

  kit.section('MANTENIMIENTO MENOR REALIZADO');
  kit.row([{ w: 69, label: 'Fecha del último mantenimiento' }, { w: 138, label: 'Nombre Piloto UAS' }, { w: 70, label: 'CIPU' }], [u.minor ? fmtDate(u.minor.performed_at) : '', u.minor?.performer?.full_name, u.minor?.performer?.license_number]);

  kit.section('OBSERVACIONES');
  kit.box('');
  kit.footnote(`Totales acumulados a la fecha · Generado el ${new Date().toLocaleString('es-CO')} · Creado con BITAFLY`);
}

// Libro de UAS: una hoja por aeronave con los totales acumulados (vuelos, horas, ciclos) y el estado de mantenimiento.
// `units` = [{ aircraft, flights: { count, hours, first, last }, major, minor }] — lo arma /api/reportes/uas.
export async function generateUasBookPdf(units, { orgName, logoUrl, format, org }) {
  const { jsPDF } = await import('jspdf');
  const logo = (await resolveLogo(logoUrl)) || (await fetchBitaflyLogo());
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nit = org?.nit ? `NIT: ${org.nit}` : '';
  const list = units && units.length ? units : [{ aircraft: {}, flights: {}, major: null, minor: null }];

  const palette = formPalette(await dominantLogoColor(logo));
  const ctx = { logo, nit, format, palette };
  list.forEach((u, idx) => {
    if (idx > 0) doc.addPage();
    drawUasSheet(doc, ctx, u);
  });

  doc.save(`libro-de-uas-${slugify(orgName)}.pdf`);
}

const bogotaTime = (d) => (d ? new Date(d).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota' }) : '');

// Libro de Mantenimiento: una hoja por registro de la aeronave. Evento inesperado → PARTE 1 (información de falla);
// evento de mantenimiento → PARTE 2 (solución). Lo que el sistema no registra (ATA y las horas TT de la falla) queda en blanco. Una aeronave sin
// registros en el periodo sale en una hoja en blanco con sus datos.
export async function generateMaintenanceBookPdf({ aircraft, events, unexpected, org }, { orgName, logoUrl, format }) {
  const { jsPDF } = await import('jspdf');
  const logo = (await resolveLogo(logoUrl)) || (await fetchBitaflyLogo());
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nit = org?.nit ? `NIT: ${org.nit}` : '';
  const palette = formPalette(await dominantLogoColor(logo));
  const footer = `Libro de Mantenimiento · Generado el ${new Date().toLocaleString('es-CO')} · Creado con BITAFLY`;
  const HALF = FORM_W / 2;
  const sheets = [];
  const ordered = aircraft && aircraft.length ? aircraft : [{}];
  ordered.forEach((ac) => {
    const rows = [
      ...(unexpected || []).filter((u) => u.aircraft_id === ac.id).map((u) => ({ at: new Date(u.reported_at), part: 1, u })),
      ...(events || []).filter((e) => e.aircraft_id === ac.id).map((e) => ({ at: new Date(e.performed_at), part: 2, e })),
    ].sort((p, q) => p.at - q.at);
    if (!rows.length) sheets.push({ ac });
    rows.forEach((r) => sheets.push({ ac, ...r }));
  });

  sheets.forEach((sh, idx) => {
    if (idx > 0) doc.addPage();
    const kit = createFormKit(doc, { logo, nit, title: 'LIBRO DE MANTENIMIENTO', format, palette });
    kit.header();
    const m = sh.ac.model || {};
    kit.section('AERONAVE');
    kit.row([{ w: 45, label: 'Marca' }, { w: 55, label: 'Modelo' }, { w: 60, label: 'Número de serie' }, { w: 60, label: 'RUAS' }, { w: 57, label: 'Estado del UA' }], [m.brand, m.model, sh.ac.serial_number, sh.ac.ruas_number, statusLabel(sh.ac.operational_status)]);

    const left = sh.part === 1 ? { at: sh.at, text: [sh.u.type, sh.u.description].filter(Boolean).join(': ') } : null;
    const right = sh.part === 2 ? { at: sh.at, hours: sh.e.performed_at_aircraft_hours, type: sh.e.type, text: sh.e.findings, who: [sh.e.performer?.full_name, sh.e.performer?.license_number].filter(Boolean).join(' · '), code: sh.e.sequence_number != null ? `MNT-${String(sh.e.sequence_number).padStart(4, '0')}` : '', company: sh.e.supplier?.name } : null;
    const top = kit.y;
    let bottom = top;
    [[0, 'PARTE 1: Información de falla', left, 'Fallos / observaciones'], [1, 'PARTE 2: Solución de falla', right, 'Solución']].forEach(([side, title, d, boxLabel]) => {
      kit.x = FORM_L + side * HALF;
      kit.w = HALF;
      kit.y = top;
      kit.section(title);
      kit.row(
        [{ w: 26, label: 'Fecha' }, { w: 18, label: 'Hora' }, { w: 28, label: 'Horas TT UA' }, { w: 20, label: 'ATA' }, { w: 46.5, label: 'ID Mantenimiento' }],
        d ? [fmtDate(d.at), bogotaTime(d.at), d.hours != null ? Number(d.hours).toFixed(1) : '', '', d.code || ''] : []
      );
      kit.section(boxLabel);
      kit.box(d?.text || '', 46);
      kit.row([{ w: 92, label: 'Tipo de mantenimiento' }, { w: 46.5, label: 'Empresa / Taller' }], d ? [d.type, d.company] : []);
      kit.row([{ w: HALF, label: 'Nombre del responsable y CIPU (si aplica)' }], d ? [d.who] : []);
      bottom = Math.max(bottom, kit.y);
    });
    kit.x = FORM_L;
    kit.w = FORM_W;
    kit.y = bottom;
    kit.section('OBSERVACIONES');
    const notes = [];
    if (sh.part === 2) {
      notes.push(`Vuelve a servicio: ${sh.e.return_to_service ? 'Sí' : 'No'}`);
      if (sh.e.document_url) notes.push(`Informe del proveedor: ${sh.e.document_url}`);
      if (sh.e.has_document) notes.push('Informe del proveedor adjunto en BitaFly.');
    }
    kit.box(notes.join('\n'), 20);
    kit.footnote(footer);
  });

  doc.save(`libro-de-mantenimiento-${slugify(orgName)}.pdf`);
}

// Listado de Proveedores inscritos: una hoja por proveedor con los datos registrados (nombre, NIT, dirección, correo,
// contacto, teléfono, categoría, notas). Certificaciones, personal técnico, aprobación e instalaciones el sistema no los registra:
// quedan en blanco para diligenciarlos a mano. Sin proveedores sale una hoja en blanco.
export async function generateSupplierListPdf({ suppliers, org }, { orgName, logoUrl, format }) {
  const { jsPDF } = await import('jspdf');
  const logo = (await resolveLogo(logoUrl)) || (await fetchBitaflyLogo());
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nit = org?.nit ? `NIT: ${org.nit}` : '';
  const palette = formPalette(await dominantLogoColor(logo));
  const list = suppliers && suppliers.length ? suppliers : [{}];

  list.forEach((sp, idx) => {
    if (idx > 0) doc.addPage();
    const kit = createFormKit(doc, { logo, nit, title: 'LISTADO DE PROVEEDORES', format, palette });
    kit.header();
    kit.section('PROVEEDOR');
    kit.row([{ w: 90, label: 'Nombre del proveedor' }, { w: 45, label: 'NIT' }, { w: 87, label: 'Dirección' }, { w: 55, label: 'Correo electrónico' }], [sp.name, sp.nit, sp.address, sp.email]);
    kit.row([{ w: 90, label: 'Nombre del contacto' }, { w: 87, label: 'Número de contacto' }, { w: 100, label: 'Tipo de servicio / mantenimiento' }], [sp.contact, sp.phone, sp.category]);
    kit.section('CERTIFICACIONES');
    kit.box('', 14);
    kit.row([{ w: 70, label: 'Personal técnico' }, { w: 30, label: 'Sí' }, { w: 30, label: 'No' }, { w: 147, label: 'Cantidad / observación' }], []);
    kit.row([{ w: 70, label: 'Aprobación' }, { w: 35, label: 'Aprobado' }, { w: 35, label: 'No aprobado' }, { w: 60, label: 'Fecha' }, { w: 77, label: 'Responsable' }], []);
    kit.section('DESCRIPCIÓN DE LAS INSTALACIONES');
    kit.box('', 28);
    kit.section('OBSERVACIONES');
    kit.box(sp.notes || '', 24);
    kit.footnote(`Proveedores inscritos a la fecha de descarga · Generado el ${new Date().toLocaleString('es-CO')} · Creado con BITAFLY`);
  });

  doc.save(`listado-de-proveedores-${slugify(orgName)}.pdf`);
}

// Formato de Auditoría al Proveedor: una hoja (o más) por proveedor con sus datos y el checklist de la organización
// agrupado por categoría (Documentos, Herramientas, Infraestructura, …). Las marcas de Adjunto/Aprobado/No aprobado,
// la firma y los responsables quedan en blanco para diligenciarlos a mano. Sin criterios configurados salen las tres
// secciones base con renglones vacíos.
const AUDIT_BASE_GROUPS = ['Documentos', 'Herramientas', 'Infraestructura'];
export async function generateSupplierAuditFormPdf({ suppliers, criteria, org }, { orgName, logoUrl, format }) {
  const { jsPDF } = await import('jspdf');
  const logo = (await resolveLogo(logoUrl)) || (await fetchBitaflyLogo());
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const nit = org?.nit ? `NIT: ${org.nit}` : '';
  const palette = formPalette(await dominantLogoColor(logo));
  const footer = `Formato de auditoría · Generado el ${new Date().toLocaleString('es-CO')} · Creado con BITAFLY`;
  const list = suppliers && suppliers.length ? suppliers : [{}];

  // Criterios por categoría, en el orden configurado; sin categoría al final.
  const groups = new Map();
  (criteria || []).forEach((c) => {
    const key = c.category?.trim() || 'Otros criterios';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(c.criterion);
  });
  if (groups.has('Otros criterios')) {
    const rest = groups.get('Otros criterios');
    groups.delete('Otros criterios');
    groups.set('Otros criterios', rest);
  }
  if (!groups.size) AUDIT_BASE_GROUPS.forEach((g) => groups.set(g, []));
  const layoutOf = (name) => {
    if (/herramient/i.test(name)) return { kind: 'tools', minRows: 8, cols: [{ w: 80, label: name }, { w: 20, label: 'Cantidad' }, { w: 20, label: 'Estado' }, { w: 35, label: 'Aprobado' }, { w: 35, label: 'No aprobado' }] };
    if (/document/i.test(name)) return { kind: 'docs', minRows: 3, cols: [{ w: 100, label: name }, { w: 20, label: 'Adjunto' }, { w: 35, label: 'Aprobado' }, { w: 35, label: 'No aprobado' }] };
    return { kind: 'plain', minRows: 3, cols: [{ w: 120, label: name }, { w: 35, label: 'Aprobado' }, { w: 35, label: 'No aprobado' }] };
  };

  list.forEach((sp, idx) => {
    if (idx > 0) doc.addPage();
    let kit = createFormKit(doc, { logo, nit, title: 'AUDITORÍA AL PROVEEDOR', format, palette, width: 190 });
    kit.header();
    const newPage = () => {
      kit.footnote(footer);
      doc.addPage();
      kit = createFormKit(doc, { logo, nit, title: 'AUDITORÍA AL PROVEEDOR', format, palette, width: 190 });
      kit.header();
      kit.section('ÍTEMS A EVALUAR (continuación)');
    };
    const ensure = (h, cols) => {
      if (kit.y + h <= 270) return;
      newPage();
      if (cols) kit.tableHead(cols);
    };

    kit.section('PROVEEDOR');
    kit.row([{ w: 55, label: 'Nombre del proveedor' }, { w: 30, label: 'NIT' }, { w: 55, label: 'Correo electrónico' }, { w: 50, label: 'Dirección' }], [sp.name, sp.nit, sp.email, sp.address]);
    kit.row([{ w: 60, label: 'Nombre del contacto' }, { w: 55, label: 'Número de contacto' }, { w: 75, label: 'Tipo de servicio / mantenimiento' }], [sp.contact, sp.phone, sp.category]);
    kit.section('ÍTEMS A EVALUAR');

    groups.forEach((items, name) => {
      const lay = layoutOf(name);
      ensure(6 + 6 * Math.min(3, lay.minRows), null);
      kit.tableHead(lay.cols);
      const blanks = Math.max(0, lay.minRows - items.length);
      items.forEach((text) => {
        ensure(10, lay.cols);
        kit.tableRow(lay.cols, text);
      });
      for (let i = 0; i < blanks; i += 1) {
        ensure(6, lay.cols);
        kit.tableRow(lay.cols, '');
      }
    });

    ensure(72, null);
    kit.section('OBSERVACIONES');
    kit.box('', 24);
    kit.section('RESPONSABLE DEL PROVEEDOR');
    kit.row([{ w: 80, label: 'Nombre completo' }, { w: 50, label: 'Firma' }, { w: 60, label: 'Tipo y número de identificación' }], []);
    kit.section(`RESPONSABLE DE ${(orgName || 'LA ORGANIZACIÓN').toUpperCase()}`);
    kit.row([{ w: 80, label: 'Nombre y firma' }, { w: 45, label: 'CIPU' }, { w: 30, label: 'Aprobado' }, { w: 35, label: 'No aprobado' }], []);
    kit.footnote(footer);
  });

  doc.save(`auditoria-proveedores-formato-${slugify(orgName)}.pdf`);
}

// Acuse de recibo de manuales y documentación: formato imprimible (una persona) con la lista de los manuales vigentes de
// la organización —título, categoría, versión y vigencia—, constancia de recibo y firmas. La fecha de recibo se llena solo
// si la persona ya confirmó la lectura en BitaFly; lo demás (documento de identidad, firma, observaciones) queda en blanco.
// Sin manuales (o en blanco) salen renglones vacíos para escribirlos a mano.
const ACUSE_MIN_ROWS = 12;
export async function generateManualAckPdf({ manuals, person, org }, { orgName, logoUrl, format }) {
  const { jsPDF } = await import('jspdf');
  const logo = (await resolveLogo(logoUrl)) || (await fetchBitaflyLogo());
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const nit = org?.nit ? `NIT: ${org.nit}` : '';
  const palette = formPalette(await dominantLogoColor(logo));
  const title = 'ACUSE DE RECIBO DE MANUALES Y DOCUMENTACIÓN';
  const footer = `Acuse de recibo · Generado el ${new Date().toLocaleString('es-CO')} · Creado con BITAFLY`;
  const cols = [{ w: 10, label: 'N.º' }, { w: 66, label: 'Documento / manual' }, { w: 16, label: 'Versión' }, { w: 24, label: 'Vigente desde' }, { w: 26, label: 'Fecha de recibo' }, { w: 48, label: 'Firma' }];
  const rows = manuals || [];
  const entity = (orgName || 'la organización').trim();

  let kit = createFormKit(doc, { logo, nit, title, format, palette, width: 190 });
  kit.header();
  const newPage = () => {
    kit.footnote(footer);
    doc.addPage();
    kit = createFormKit(doc, { logo, nit, title, format, palette, width: 190 });
    kit.header();
    kit.section('DOCUMENTOS RECIBIDOS (continuación)');
    kit.tableHead(cols);
  };
  const ensure = (h) => { if (kit.y + h > 268) newPage(); };

  kit.section('DATOS DE QUIEN RECIBE');
  kit.row([{ w: 80, label: 'Nombre completo' }, { w: 50, label: 'Cargo / rol' }, { w: 60, label: 'Documento de identidad' }], [person?.fullName, person?.roleLabel, '']);
  kit.section('CONSTANCIA');
  kit.box(`Declaro que he recibido de ${entity} los manuales y documentos relacionados a continuación, en la versión indicada; que los he leído y comprendido, y que me comprometo a aplicarlos en el desarrollo de mis funciones y a consultar la versión vigente cada vez que se actualicen.`, 18);
  kit.section('DOCUMENTOS RECIBIDOS');
  kit.tableHead(cols);

  const total = Math.max(ACUSE_MIN_ROWS, rows.length);
  for (let i = 0; i < total; i += 1) {
    const m = rows[i];
    const label = m ? (m.category ? `${m.title} (${m.category})` : m.title) : '';
    doc.setFontSize(8);
    const lines = label ? doc.splitTextToSize(String(label), cols[1].w - 4) : [];
    const h = Math.max(9, lines.length * 3.8 + 3);
    ensure(h);
    let x = FORM_L;
    cols.forEach((c) => { doc.rect(x, kit.y, c.w, h); x += c.w; });
    doc.setFontSize(8);
    doc.text(String(i + 1), FORM_L + cols[0].w / 2, kit.y + h / 2 + 1.2, { align: 'center' });
    if (lines.length) doc.text(lines, FORM_L + cols[0].w + 2, kit.y + 4);
    if (m?.version) doc.text(String(m.version), FORM_L + cols[0].w + cols[1].w + cols[2].w / 2, kit.y + h / 2 + 1.2, { align: 'center', maxWidth: cols[2].w - 2 });
    if (m?.effectiveDate) doc.text(fmtDate(m.effectiveDate), FORM_L + cols[0].w + cols[1].w + cols[2].w + cols[3].w / 2, kit.y + h / 2 + 1.2, { align: 'center' });
    if (m?.acknowledgedAt) doc.text(fmtDate(m.acknowledgedAt), FORM_L + cols[0].w + cols[1].w + cols[2].w + cols[3].w + cols[4].w / 2, kit.y + h / 2 + 1.2, { align: 'center' });
    kit.y += h;
  }

  ensure(64);
  kit.section('OBSERVACIONES');
  kit.box('', 20);
  kit.section('FIRMAS');
  kit.row([{ w: 95, label: 'Firma de quien recibe' }, { w: 95, label: `Entregado por (nombre, cargo y firma) — ${entity}` }], []);
  kit.box('', 14);
  kit.footnote(footer);
  doc.save(`acuse-recibo-manuales-${slugify(orgName)}${person?.fullName ? `-${slugify(person.fullName)}` : ''}.pdf`);
}

// Lista de chequeo pre-vuelo: una hoja por cada lista de la categoría «Prevuelo» que configuró la organización (sus pasos,
// tal cual), con casillas Sí / No / N/A y observaciones, datos del vuelo y firmas para diligenciar a mano. Los pasos son
// los de la organización: no se inventan; sin listas configuradas sale una hoja con renglones vacíos.
const PREFLIGHT_MIN_ROWS = 14;
export async function generatePreflightChecklistPdf({ checklists, org }, { orgName, logoUrl, format }) {
  const { jsPDF } = await import('jspdf');
  const logo = (await resolveLogo(logoUrl)) || (await fetchBitaflyLogo());
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const nit = org?.nit ? `NIT: ${org.nit}` : '';
  const palette = formPalette(await dominantLogoColor(logo));
  const title = 'LISTA DE CHEQUEO PRE-VUELO';
  const footer = `Lista de chequeo pre-vuelo · Generado el ${new Date().toLocaleString('es-CO')} · Creado con BITAFLY`;
  const cols = [{ w: 10, label: 'N.º' }, { w: 100, label: 'Ítem a verificar' }, { w: 12, label: 'Sí' }, { w: 12, label: 'No' }, { w: 12, label: 'N/A' }, { w: 44, label: 'Observaciones' }];
  const list = checklists && checklists.length ? checklists : [{ name: '', version: '', steps: [] }];

  list.forEach((cl, idx) => {
    if (idx > 0) doc.addPage();
    let kit = createFormKit(doc, { logo, nit, title, format, palette, width: 190 });
    kit.header();
    const newPage = () => {
      kit.footnote(footer);
      doc.addPage();
      kit = createFormKit(doc, { logo, nit, title, format, palette, width: 190 });
      kit.header();
      kit.section('ÍTEMS A VERIFICAR (continuación)');
      kit.tableHead(cols);
    };
    const ensure = (h) => { if (kit.y + h > 268) newPage(); };

    kit.section('DATOS DEL VUELO');
    kit.row([{ w: 40, label: 'Fecha' }, { w: 30, label: 'Hora' }, { w: 60, label: 'Piloto' }, { w: 60, label: 'Aeronave (serial / matrícula)' }], []);
    kit.row([{ w: 70, label: 'Lugar de operación' }, { w: 60, label: 'Misión / orden de vuelo' }, { w: 60, label: 'Lista aplicada' }], ['', '', cl.name ? `${cl.name}${cl.version ? ` v${cl.version}` : ''}` : '']);
    kit.section('ÍTEMS A VERIFICAR');
    kit.tableHead(cols);

    const steps = cl.steps || [];
    const total = Math.max(PREFLIGHT_MIN_ROWS, steps.length);
    for (let i = 0; i < total; i += 1) {
      const text = steps[i] || '';
      doc.setFontSize(8);
      const lines = text ? doc.splitTextToSize(String(text), cols[1].w - 4) : [];
      const h = Math.max(7, lines.length * 3.8 + 3);
      ensure(h);
      let x = FORM_L;
      cols.forEach((c) => { doc.rect(x, kit.y, c.w, h); x += c.w; });
      if (text) {
        doc.text(String(i + 1), FORM_L + cols[0].w / 2, kit.y + h / 2 + 1.2, { align: 'center' });
        doc.text(lines, FORM_L + cols[0].w + 2, kit.y + 4);
      }
      kit.y += h;
    }

    ensure(62);
    kit.section('OBSERVACIONES / NOVEDADES');
    kit.box('', 18);
    kit.section('RESULTADO');
    kit.row([{ w: 95, label: 'Apto para el vuelo' }, { w: 95, label: 'No apto — motivo' }], ['Sí [   ]          No [   ]', '']);
    kit.section('FIRMAS');
    kit.row([{ w: 95, label: 'Piloto (nombre y firma)' }, { w: 95, label: 'Revisó (nombre y firma)' }], []);
    kit.box('', 12);
    kit.footnote(footer);
  });

  doc.save(`lista-chequeo-prevuelo-${slugify(orgName)}.pdf`);
}

// Control de Baterías: una hoja por batería (serie, marca, modelo) con el estado vigente en la primera fila del registro
// de uso (ciclos y condición reales) y filas en blanco para anotar cada uso. Sin baterías sale una hoja en blanco.
export async function generateBatteryReportPdf({ batteries, org }, { orgName, logoUrl, format }) {
  const { jsPDF } = await import('jspdf');
  const logo = (await resolveLogo(logoUrl)) || (await fetchBitaflyLogo());
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nit = org?.nit ? `NIT: ${org.nit}` : '';
  const palette = formPalette(await dominantLogoColor(logo));
  const list = batteries && batteries.length ? batteries : [{}];
  const today = new Date().toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });

  list.forEach((b, idx) => {
    if (idx > 0) doc.addPage();
    const kit = createFormKit(doc, { logo, nit, title: 'CONTROL DE BATERÍAS', format, palette });
    kit.header();
    kit.row([{ w: 45, label: 'BATERÍA' }, { w: 40, label: 'MARCA' }, { w: 85, label: 'MODELO' }, { w: 107, label: 'NÚMERO DE SERIE' }], [b.serial_number ? idx + 1 : '', b.brand, b.model, b.serial_number]);
    const cols = [{ w: 45, label: 'Fecha' }, { w: 40, label: 'Ciclos' }, { w: 40, label: 'Carga' }, { w: 45, label: 'Condición' }, { w: 60, label: 'Piloto UAS' }, { w: 47, label: 'CIPU' }];
    kit.row(cols, b.serial_number ? [today, b.cycles ?? '', '', b.health_status, '', ''] : []);
    for (let i = 0; i < 6; i += 1) kit.valueRow(cols.map((c) => c.w), []);
    kit.section('OBSERVACIONES');
    kit.box(b.status ? `Estado de la batería: ${b.status}` : '', 22);
    kit.footnote(`Estado a la fecha de descarga · Generado el ${new Date().toLocaleString('es-CO')} · Creado con BITAFLY`);
  });

  doc.save(`control-de-baterias-${slugify(orgName)}.pdf`);
}

// Expediente de Tripulación: una fila por persona con sus datos, la vigencia del certificado médico y las horas de vuelo
// acumuladas (total y por línea de vista: VLOS, EVLOS y BVLOS; «Sin dato» = vuelos sin línea de vista registrada).
// Las horas salen de los vuelos registrados; no se fabrican.
export async function generateCrewReportPdf(members, { orgName, logoUrl, format, org }) {
  const { doc, startY } = await baseDoc({ orgName, logoUrl, format, org, title: 'Expediente de Tripulación', subtitle: 'Horas de vuelo acumuladas a la fecha de descarga' });
  const hrs = (v) => Number(v || 0).toFixed(1);
  const list = members || [];
  const sum = (k) => list.reduce((acc, m) => acc + Number(m.hours?.[k] || 0), 0);
  const body = list.map((m) => [
    m.full_name || '—',
    m.document_number ? `${m.document_type || ''} ${m.document_number}`.trim() : '—',
    m.email || '—',
    m.medical_cert_expiry ? fmtDate(m.medical_cert_expiry) : '—',
    String(m.hours?.flights ?? 0),
    hrs(m.hours?.hours),
    hrs(m.hours?.VLOS),
    hrs(m.hours?.EVLOS),
    hrs(m.hours?.BVLOS),
    hrs(m.hours?.other),
  ]);
  const blank = !list.length;
  if (blank) body.push(...blankGrid(10));
  if (list.length) body.push(['TOTAL TRIPULACIÓN', '', '', '', String(list.reduce((acc, m) => acc + Number(m.hours?.flights || 0), 0)), hrs(sum('hours')), hrs(sum('VLOS')), hrs(sum('EVLOS')), hrs(sum('BVLOS')), hrs(sum('other'))]);
  autoTable(doc, {
    startY,
    head: [['NOMBRE', 'DOCUMENTO', 'CORREO', 'VENCE CERT. MÉDICO', 'VUELOS', 'HORAS TOTALES', 'HORAS VLOS', 'HORAS EVLOS', 'HORAS BVLOS', 'HORAS SIN DATO']],
    body,
    styles: TABLE_STYLES,
    bodyStyles: blank ? GRID_ROW_STYLES : {},
    alternateRowStyles: blank ? GRID_ROW_STYLES : {},
    headStyles: HEAD_STYLES,
    columnStyles: { 4: { halign: 'right' }, 5: { halign: 'right', fontStyle: 'bold' }, 6: { halign: 'right' }, 7: { halign: 'right' }, 8: { halign: 'right' }, 9: { halign: 'right' } },
    didParseCell: (d) => {
      if (list.length && d.section === 'body' && d.row.index === body.length - 1) d.cell.styles.fontStyle = 'bold';
    },
    margin: { left: 10, right: 10 },
  });
  drawFooterNote(doc, 'Horas acumuladas a la fecha de descarga');
  doc.save(`tripulacion-${slugify(orgName)}.pdf`);
}

export async function generateTrainingReportPdf({ evaluations, roster }, { orgName, logoUrl, typeLabel, format, org }) {
  const { doc, startY } = await baseDoc({ orgName, logoUrl, format, org, title: 'Capacitación', subtitle: typeLabel });
  autoTable(doc, {
    startY,
    head: [['EVALUACIÓN', 'FECHA LÍMITE', 'NOTA MÍNIMA', 'INTENTOS PERMITIDOS']],
    body: (evaluations || []).length ? evaluations.map((e) => [e.title, fmtDate(e.due_date), `${e.passing_score}%`, e.max_attempts]) : blankGrid(4).slice(0, 5),
    styles: TABLE_STYLES,
    bodyStyles: (evaluations || []).length ? {} : GRID_ROW_STYLES,
    alternateRowStyles: (evaluations || []).length ? {} : GRID_ROW_STYLES,
    headStyles: HEAD_STYLES,
    margin: { left: 10, right: 10 },
  });

  let y = doc.lastAutoTable.finalY + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(26, 32, 44);
  doc.text('CUMPLIMIENTO DEL EQUIPO', 10, y);
  y += 3;
  const STATUS_LABELS = { ok: 'Aprobado', pending: 'Pendiente', overdue: 'Vencido', failed: 'Reprobado', not_configured: 'Sin evaluaciones' };
  autoTable(doc, {
    startY: y,
    head: [['PERSONA', 'ESTADO ACTUAL']],
    body: (roster || []).length ? roster.map((r) => [r.fullName, STATUS_LABELS[r.compliance?.status] || '—']) : blankGrid(2),
    styles: TABLE_STYLES,
    bodyStyles: (roster || []).length ? {} : GRID_ROW_STYLES,
    alternateRowStyles: (roster || []).length ? {} : GRID_ROW_STYLES,
    headStyles: HEAD_STYLES,
    margin: { left: 10, right: 10 },
  });

  drawFooterNote(doc, typeLabel);
  doc.save(`capacitacion-${slugify(orgName)}.pdf`);
}

// RAC 100 §100.540 — registro diario de tiempos de servicio/descanso/
// disponibilidad/entrenamiento por piloto (obligación 100.535(10)-(11)).
export async function generateDutyReportPdf(periods, { orgName, logoUrl, periodLabel, format, org }) {
  const { doc, startY } = await baseDoc({ orgName, logoUrl, format, org, title: 'Tiempos de Servicio', subtitle: periodLabel });
  const TYPE_LABELS = { servicio: 'Servicio', descanso: 'Descanso', disponibilidad: 'Disponibilidad', entrenamiento: 'Entrenamiento' };
  autoTable(doc, {
    startY,
    head: [['PERSONA', 'TIPO', 'INICIO', 'FIN', 'DURACIÓN (H)']],
    body: !(periods || []).length ? blankGrid(5) : periods.map((p) => {
      const hours = p.ended_at ? (new Date(p.ended_at) - new Date(p.started_at)) / 3_600_000 : null;
      return [p.person_name || '—', TYPE_LABELS[p.type] || p.type, fmtDateTime(p.started_at), p.ended_at ? fmtDateTime(p.ended_at) : 'En curso', fmtHours(hours)];
    }),
    styles: TABLE_STYLES,
    bodyStyles: (periods || []).length ? {} : GRID_ROW_STYLES,
    alternateRowStyles: (periods || []).length ? {} : GRID_ROW_STYLES,
    headStyles: HEAD_STYLES,
    margin: { left: 10, right: 10 },
  });
  drawFooterNote(doc, periodLabel);
  doc.save(`tiempos-de-servicio-${slugify(orgName)}.pdf`);
}

// RAC 100 Apéndice 1 §2.1 — Equipo Tecnológico Asociado, con número RETA.
export async function generateEtaReportPdf(items, { orgName, logoUrl, format, org }) {
  const { doc, startY } = await baseDoc({ orgName, logoUrl, format, org, title: 'Equipo Tecnológico Asociado (ETA)', subtitle: 'Instantánea (sin rango de fechas)' });
  autoTable(doc, {
    startY,
    head: [['MARCA', 'MODELO', 'N.º RETA', 'DESCRIPCIÓN FUNCIONAL']],
    body: (items || []).length ? items.map((i) => [i.brand || '—', i.model || '—', i.reta_number || '—', i.description || '—']) : blankGrid(4),
    styles: TABLE_STYLES,
    bodyStyles: (items || []).length ? {} : GRID_ROW_STYLES,
    alternateRowStyles: (items || []).length ? {} : GRID_ROW_STYLES,
    headStyles: HEAD_STYLES,
    margin: { left: 10, right: 10 },
  });
  drawFooterNote(doc, 'Instantánea (sin rango de fechas)');
  doc.save(`eta-${slugify(orgName)}.pdf`);
}

// SMS — Indicadores (SPI/KPI) y sus avances mensuales. Incluye todo lo cargado:
// un indicador sin datos o con ceros igual aparece (su tabla de avances queda
// vacía o con el cero tal cual, no se omite ni se fabrica nada).
const MEASUREMENT_LABELS_PDF = {
  rate_cycles: 'Tasa por mil ciclos de vuelo',
  rate_other: 'Tasa por otro denominador',
  count: 'Conteo (número)',
  percentage: 'Porcentaje (%)',
};
const DENOMINATOR_LABELS_PDF = { ciclos_vuelo: 'Ciclos de vuelo', horas_vuelo: 'Horas de vuelo', horas_hombre: 'Horas-hombre', operaciones: 'Operaciones' };
const MONTHS_PDF = ['', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
function indicatorTargetText(ind) {
  if (ind.target_type === 'fixed') {
    if (ind.target_value == null) return '—';
    return `${ind.target_direction === 'higher_better' ? '≥' : '≤'} ${ind.target_value}`;
  }
  if (ind.expected_improvement_pct != null) return `Mejora ${Math.round(ind.expected_improvement_pct * 100)}%`;
  return '—';
}

export async function generateIndicatorsReportPdf(indicators, monthly, { orgName, logoUrl, format }) {
  const { doc, startY } = await baseDoc({ orgName, logoUrl, format, title: 'Indicadores de Seguridad (SPI/KPI)', subtitle: 'Catálogo y avances mensuales' });
  const inds = indicators || [];
  const byInd = new Map();
  for (const r of monthly || []) {
    if (!byInd.has(r.indicator_id)) byInd.set(r.indicator_id, []);
    byInd.get(r.indicator_id).push(r);
  }

  autoTable(doc, {
    startY,
    head: [['TIPO', 'NOMBRE', 'CÓMO SE MIDE', 'DENOMINADOR', 'META', 'ACTIVO', 'MESES CON DATOS']],
    body: inds.map((ind) => [
      ind.is_official ? 'SPI' : 'KPI',
      ind.name,
      MEASUREMENT_LABELS_PDF[ind.measurement_type] || MEASUREMENT_LABELS_PDF.rate_cycles,
      ind.measurement_type === 'rate_other' ? DENOMINATOR_LABELS_PDF[ind.denominator_unit] || '—' : '—',
      indicatorTargetText(ind),
      ind.active ? 'Sí' : 'No',
      String((byInd.get(ind.id) || []).length),
    ]),
    styles: TABLE_STYLES,
    headStyles: HEAD_STYLES,
    margin: { left: 10, right: 10 },
  });

  let y = doc.lastAutoTable.finalY + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(26, 32, 44);
  doc.text('AVANCES MENSUALES CARGADOS', 10, y);
  y += 3;
  const avances = [];
  for (const ind of inds) {
    for (const r of byInd.get(ind.id) || []) {
      avances.push([
        ind.is_official ? 'SPI' : 'KPI',
        ind.name,
        String(r.year),
        MONTHS_PDF[r.month] || String(r.month),
        r.events ?? '—',
        r.denominator_value ?? '—',
        String(r.value ?? r.rate ?? '—'),
      ]);
    }
  }
  autoTable(doc, {
    startY: y,
    head: [['TIPO', 'INDICADOR', 'AÑO', 'MES', 'NUMERADOR / EVENTOS', 'DENOMINADOR', 'VALOR']],
    body: avances.length ? avances : [['—', 'Sin avances mensuales cargados todavía', '—', '—', '—', '—', '—']],
    styles: TABLE_STYLES,
    headStyles: HEAD_STYLES,
    margin: { left: 10, right: 10 },
  });

  drawFooterNote(doc, 'Instantánea (incluye indicadores sin datos y valores en cero)');
  doc.save(`indicadores-sms-${slugify(orgName)}.pdf`);
}
