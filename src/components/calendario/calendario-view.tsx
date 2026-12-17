"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Download, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/components/auth-provider";
import { useCrm } from "@/components/crm-provider";
import * as repo from "@/lib/crm/repositorio";
import { celdasDelMes, claveFecha, descargarTexto, generarIcs, type ItemCalendario } from "@/lib/crm/calendario";
import { TIPOS_EVENTO, type Evento, type TipoEvento } from "@/lib/crm/tipos";
import { cn } from "@/lib/utils";

const DIAS_SEMANA = ["L", "M", "X", "J", "V", "S", "D"];
const avisarFallo = () => toast.error("No se pudo guardar. Revisa la conexión e inténtalo de nuevo.");
const primeraMayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);
const seleccionClase =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function CalendarioView() {
  const { datos, miRol, espacioId } = useCrm();
  const { usuario } = useAuth();
  const emailUsuario = usuario?.email ?? "";
  const esAdmin = miRol === "dueno";

  const [referencia] = useState(() => new Date());
  const [anio, setAnio] = useState(() => referencia.getFullYear());
  const [mes, setMes] = useState(() => referencia.getMonth());
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [seleccionado, setSeleccionado] = useState<string | null>(null);
  const hoyClave = claveFecha(referencia.getFullYear(), referencia.getMonth(), referencia.getDate());

  useEffect(() => (espacioId ? repo.suscribirEventos(espacioId, setEventos) : undefined), [espacioId]);

  const celdas = useMemo(() => celdasDelMes(anio, mes), [anio, mes]);

  // Eventos manuales y fechas de inicio y fin de los proyectos, agrupados por día.
  const { porDia, todos } = useMemo(() => {
    const items: ItemCalendario[] = [
      ...eventos.map<ItemCalendario>((e) => {
        const contacto = [e.contactoNombre, e.contactoTelefono, e.contactoEmail].filter(Boolean).join(" · ");
        const proyecto = e.proyectoNombre ? `Proyecto: ${e.proyectoNombre}` : undefined;
        return {
          id: e.id,
          titulo: e.titulo,
          fecha: e.fecha,
          hora: e.hora,
          tipo: TIPOS_EVENTO[e.tipo],
          origen: "evento",
          descripcion: [contacto, proyecto, e.notas].filter(Boolean).join("\n") || undefined,
          creadoPor: e.creadoPor,
        };
      }),
      ...datos.proyectos.flatMap<ItemCalendario>((p) => [
        ...(p.fechaInicio
          ? [{ id: `${p.id}-inicio`, titulo: `Inicio: ${p.nombre}`, fecha: p.fechaInicio, tipo: "Proyecto", origen: "proyecto" as const }]
          : []),
        ...(p.fechaFin
          ? [{ id: `${p.id}-fin`, titulo: `Fin: ${p.nombre}`, fecha: p.fechaFin, tipo: "Proyecto", origen: "proyecto" as const }]
          : []),
      ]),
    ];
    const mapa = new Map<string, ItemCalendario[]>();
    for (const it of items) {
      const lista = mapa.get(it.fecha) ?? [];
      lista.push(it);
      mapa.set(it.fecha, lista);
    }
    for (const lista of mapa.values()) {
      lista.sort((a, b) => (a.hora ?? "99:99").localeCompare(b.hora ?? "99:99"));
    }
    return { porDia: mapa, todos: items };
  }, [eventos, datos.proyectos]);

  function moverMes(delta: number) {
    const d = new Date(anio, mes + delta, 1);
    setAnio(d.getFullYear());
    setMes(d.getMonth());
  }

  function exportar() {
    const nombre = `calendario-ivormontoyaia-${hoyClave}.ics`;
    descargarTexto(nombre, generarIcs(todos));
    toast.success("Calendario exportado");
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Calendario</h1>
          <p className="text-sm text-muted-foreground">Reuniones, entregas y fechas de proyectos del espacio.</p>
        </div>
        <Button variant="outline" size="sm" onClick={exportar}>
          <Download className="size-4" /> Exportar .ics
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        <div className="min-w-0 space-y-6">
          <div className="flex items-center justify-between gap-2">
            <Button variant="outline" size="icon" onClick={() => moverMes(-1)} aria-label="Mes anterior">
              <ChevronLeft className="size-4" />
            </Button>
            <h2 className="text-lg font-semibold">
              {primeraMayuscula(new Date(anio, mes, 1).toLocaleDateString("es-ES", { month: "long", year: "numeric" }))}
            </h2>
            <Button variant="outline" size="icon" onClick={() => moverMes(1)} aria-label="Mes siguiente">
              <ChevronRight className="size-4" />
            </Button>
          </div>

          <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border bg-border text-sm">
            {DIAS_SEMANA.map((d) => (
              <div key={d} className="bg-muted/50 px-2 py-1 text-center text-xs font-medium text-muted-foreground">
                {d}
              </div>
            ))}
            {celdas.map((c) => {
              const items = porDia.get(c.fecha) ?? [];
              const esHoy = c.fecha === hoyClave;
              return (
                <button
                  key={c.fecha}
                  type="button"
                  onClick={() => setSeleccionado(c.fecha)}
                  className={cn(
                    "flex min-h-20 min-w-0 flex-col gap-1 bg-background p-1.5 text-left transition-colors hover:bg-accent",
                    !c.delMes && "text-muted-foreground/50",
                    seleccionado === c.fecha && "ring-2 ring-inset ring-foreground/40",
                  )}
                >
                  <span className={cn("self-start rounded-full px-1.5 text-xs", esHoy && "bg-primary text-primary-foreground")}>
                    {Number(c.fecha.slice(8))}
                  </span>
                  {items.slice(0, 2).map((it) => (
                    <span key={it.id} className="truncate rounded bg-muted px-1 text-[11px]">
                      {it.hora ? `${it.hora} ` : ""}
                      {it.titulo}
                    </span>
                  ))}
                  {items.length > 2 && <span className="text-[11px] text-muted-foreground">+{items.length - 2} más</span>}
                </button>
              );
            })}
          </div>
        </div>

        <aside className="min-w-0 lg:sticky lg:top-4">
          {seleccionado ? (
            <DiaDetalle
              key={seleccionado}
              fecha={seleccionado}
              items={porDia.get(seleccionado) ?? []}
              emailUsuario={emailUsuario}
              esAdmin={esAdmin}
              onCerrar={() => setSeleccionado(null)}
            />
          ) : (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Selecciona un día del calendario para ver o añadir eventos.
              </CardContent>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}

function DiaDetalle({
  fecha,
  items,
  emailUsuario,
  esAdmin,
  onCerrar,
}: {
  fecha: string;
  items: ItemCalendario[];
  emailUsuario: string;
  esAdmin: boolean;
  onCerrar: () => void;
}) {
  const { datos, espacioId, puedeEscribir } = useCrm();
  const [fechaEvento, setFechaEvento] = useState(fecha);
  const [titulo, setTitulo] = useState("");
  const [hora, setHora] = useState("");
  const [tipo, setTipo] = useState<TipoEvento>("reunion");
  const [clienteId, setClienteId] = useState("");
  const [proyectoTexto, setProyectoTexto] = useState("");
  const [contactoNombre, setContactoNombre] = useState("");
  const [contactoTelefono, setContactoTelefono] = useState("");
  const [contactoEmail, setContactoEmail] = useState("");
  const [notas, setNotas] = useState("");

  const [anio, mes0, dia] = fecha.split("-").map(Number);
  const titulFecha = primeraMayuscula(
    new Date(anio, mes0 - 1, dia).toLocaleDateString("es-ES", {
      weekday: "long",
      day: "numeric",
      month: "long",
    }),
  );

  async function anadir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const limpio = titulo.trim();
    if (!limpio || !fechaEvento) return;

    // Si el texto coincide con un proyecto existente, se vincula; si no, se guarda como nombre libre.
    const texto = proyectoTexto.trim();
    const proyectoExistente = texto
      ? datos.proyectos.find((p) => p.nombre.toLowerCase() === texto.toLowerCase())
      : undefined;

    if (!espacioId) return;
    try {
      await repo.crearEvento(
        espacioId,
        {
          titulo: limpio,
          fecha: fechaEvento,
          tipo,
          hora: hora || undefined,
          clienteId: clienteId || undefined,
          proyectoId: proyectoExistente?.id,
          proyectoNombre: proyectoExistente ? undefined : texto || undefined,
          contactoNombre: contactoNombre.trim() || undefined,
          contactoTelefono: contactoTelefono.trim() || undefined,
          contactoEmail: contactoEmail.trim() || undefined,
          notas: notas.trim() || undefined,
        },
        emailUsuario,
      );
      setTitulo("");
      setHora("");
      setProyectoTexto("");
      setContactoNombre("");
      setContactoTelefono("");
      setContactoEmail("");
      setNotas("");
      toast.success("Evento añadido");
    } catch {
      avisarFallo();
    }
  }

  async function quitar(id: string) {
    if (!espacioId || !window.confirm("¿Eliminar este evento?")) return;
    try {
      await repo.eliminarEvento(espacioId, id);
    } catch {
      avisarFallo();
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
        <CardTitle className="text-base">{titulFecha}</CardTitle>
        <Button variant="ghost" size="sm" onClick={onCerrar}>
          Cerrar
        </Button>
      </CardHeader>
      <CardContent className="space-y-6">
        {puedeEscribir && <form onSubmit={anadir} className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-medium">
            <Plus className="size-4" /> Nuevo evento
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="evento-fecha">Fecha</Label>
              <Input id="evento-fecha" type="date" value={fechaEvento} onChange={(e) => setFechaEvento(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="evento-hora">Hora (opcional)</Label>
              <Input id="evento-hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="evento-titulo">Título</Label>
            <Input id="evento-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} required maxLength={120} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="evento-tipo">Tipo</Label>
              <select id="evento-tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoEvento)} className={seleccionClase}>
                {(Object.keys(TIPOS_EVENTO) as TipoEvento[]).map((t) => (
                  <option key={t} value={t}>
                    {TIPOS_EVENTO[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="evento-proyecto">Proyecto (opcional)</Label>
              <Input
                id="evento-proyecto"
                list="evento-proyectos-lista"
                placeholder="Elige o escribe"
                value={proyectoTexto}
                onChange={(e) => setProyectoTexto(e.target.value)}
                maxLength={120}
              />
              <datalist id="evento-proyectos-lista">
                {datos.proyectos.map((p) => (
                  <option key={p.id} value={p.nombre} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="evento-cliente">Cliente (opcional)</Label>
            <select id="evento-cliente" value={clienteId} onChange={(e) => setClienteId(e.target.value)} className={seleccionClase}>
              <option value="">Sin cliente</option>
              {datos.clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="evento-contacto-nombre">Nombre (opcional)</Label>
              <Input id="evento-contacto-nombre" value={contactoNombre} onChange={(e) => setContactoNombre(e.target.value)} maxLength={120} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="evento-contacto-telefono">Teléfono (opcional)</Label>
              <Input id="evento-contacto-telefono" type="tel" value={contactoTelefono} onChange={(e) => setContactoTelefono(e.target.value)} maxLength={40} />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="evento-contacto-email">Email (opcional)</Label>
            <Input id="evento-contacto-email" type="email" value={contactoEmail} onChange={(e) => setContactoEmail(e.target.value)} maxLength={254} />
          </div>

          <div className="space-y-1">
            <Label htmlFor="evento-notas">Notas (opcional)</Label>
            <Textarea id="evento-notas" value={notas} onChange={(e) => setNotas(e.target.value)} rows={2} maxLength={2000} />
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="sm">
              Añadir evento
            </Button>
          </div>
        </form>}

        <div className="space-y-2 border-t pt-4">
          <h3 className="text-sm font-medium">Programado este día</h3>
          {items.length === 0 && <p className="text-sm text-muted-foreground">No hay nada programado este día.</p>}
          <ul className="space-y-2">
            {items.map((it) => {
              const puedeBorrar = it.origen === "evento" && (it.creadoPor === emailUsuario || esAdmin);
              return (
                <li key={it.id} className="flex items-start justify-between gap-3 rounded-md border px-3 py-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {it.hora && <span className="text-sm font-medium">{it.hora}</span>}
                      <span className="truncate text-sm">{it.titulo}</span>
                      <Badge variant={it.origen === "proyecto" ? "outline" : "secondary"}>{it.tipo}</Badge>
                    </div>
                    {it.descripcion && <p className="whitespace-pre-line text-xs text-muted-foreground">{it.descripcion}</p>}
                    {it.creadoPor && <p className="text-xs text-muted-foreground">{it.creadoPor}</p>}
                  </div>
                  {puedeBorrar && puedeEscribir && (
                    <Button variant="ghost" size="icon" className="size-8 shrink-0" onClick={() => void quitar(it.id)} aria-label="Eliminar evento">
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
