// Funciones puras del calendario: cuadrícula del mes, fechas y exportación a .ics.

export interface CeldaMes {
  /** Fecha en formato YYYY-MM-DD. */
  fecha: string;
  delMes: boolean;
}

/** Elemento que se muestra en el calendario: un evento manual o una fecha de proyecto. */
export interface ItemCalendario {
  id: string;
  titulo: string;
  fecha: string;
  hora?: string;
  tipo: string;
  origen: "evento" | "proyecto";
  descripcion?: string;
  creadoPor?: string;
}

const dosDigitos = (n: number) => String(n).padStart(2, "0");

/** Formato YYYY-MM-DD a partir de año, mes (0-11) y día. Usa la fecha local, sin desplazamientos de zona horaria. */
export function claveFecha(anio: number, mes0: number, dia: number): string {
  return `${anio}-${dosDigitos(mes0 + 1)}-${dosDigitos(dia)}`;
}

/** 42 celdas (6 semanas) que empiezan en lunes y cubren el mes. */
export function celdasDelMes(anio: number, mes0: number): CeldaMes[] {
  const primerDia = new Date(anio, mes0, 1);
  const desplazamiento = (primerDia.getDay() + 6) % 7; // lunes = 0
  const inicio = new Date(anio, mes0, 1 - desplazamiento);
  const celdas: CeldaMes[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i);
    celdas.push({ fecha: claveFecha(d.getFullYear(), d.getMonth(), d.getDate()), delMes: d.getMonth() === mes0 });
  }
  return celdas;
}

const soloDigitos = (fecha: string) => fecha.replace(/-/g, "");

function diaSiguiente(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const d = new Date(anio, mes - 1, dia + 1);
  return claveFecha(d.getFullYear(), d.getMonth(), d.getDate());
}

function horaMasUna(fecha: string, hora: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const [h, m] = hora.split(":").map(Number);
  const d = new Date(anio, mes - 1, dia, h + 1, m);
  return `${d.getFullYear()}${dosDigitos(d.getMonth() + 1)}${dosDigitos(d.getDate())}T${dosDigitos(d.getHours())}${dosDigitos(d.getMinutes())}00`;
}

/** Escapa el texto según RFC 5545 (comas, punto y coma, barras y saltos de línea). */
const escapar = (texto: string) =>
  texto.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Divide las líneas de más de 75 caracteres, como exige el formato. */
function plegar(linea: string): string {
  if (linea.length <= 75) return linea;
  const partes: string[] = [linea.slice(0, 75)];
  for (let i = 75; i < linea.length; i += 74) partes.push(` ${linea.slice(i, i + 74)}`);
  return partes.join("\r\n");
}

/** Genera un calendario .ics. Los eventos sin hora son de día completo; los que tienen hora duran una hora. */
export function generarIcs(items: ItemCalendario[], ahoraIso: string = new Date().toISOString()): string {
  const sello = ahoraIso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lineas: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CRM-ivormontoyaia//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  for (const it of items) {
    lineas.push("BEGIN:VEVENT", `UID:${it.id}@crm-ivormontoyaia`, `DTSTAMP:${sello}`);
    if (it.hora) {
      lineas.push(
        `DTSTART:${soloDigitos(it.fecha)}T${it.hora.replace(":", "")}00`,
        `DTEND:${horaMasUna(it.fecha, it.hora)}`,
      );
    } else {
      lineas.push(`DTSTART;VALUE=DATE:${soloDigitos(it.fecha)}`, `DTEND;VALUE=DATE:${soloDigitos(diaSiguiente(it.fecha))}`);
    }
    lineas.push(`SUMMARY:${escapar(it.titulo)}`);
    if (it.descripcion) lineas.push(`DESCRIPTION:${escapar(it.descripcion)}`);
    lineas.push("END:VEVENT");
  }

  lineas.push("END:VCALENDAR");
  return lineas.map(plegar).join("\r\n");
}

/** Descarga un texto como archivo en el navegador. */
export function descargarTexto(nombre: string, contenido: string, tipo = "text/calendar;charset=utf-8"): void {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}
