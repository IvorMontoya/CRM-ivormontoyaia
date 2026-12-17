"use client";

import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ExternalLink, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/components/auth-provider";
import { useCrm } from "@/components/crm-provider";
import * as repo from "@/lib/crm/repositorio";
import type { Cliente, Enlace, Entregable, Ficha as TipoFicha, Nota, Proyecto, TipoNota } from "@/lib/crm/tipos";

const avisarFallo = () => toast.error("No se pudo guardar. Revisa la conexión e inténtalo de nuevo.");
const fechaHora = (iso: string) => new Date(iso).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" });
const URL_VALIDA = /^https?:\/\/\S+$/;

const seleccionClase =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Ficha de entrega: todo lo necesario para entregar o responder a un cliente, en un solo sitio. */
export function FichaCliente({ cliente, proyectos }: { cliente: Cliente; proyectos: Proyecto[] }) {
  const { miRol, espacioId } = useCrm();
  const { usuario } = useAuth();
  const emailUsuario = usuario?.email ?? "";
  const [ficha, setFicha] = useState<TipoFicha>({ enlaces: [], entregables: [], notas: [] });

  useEffect(() => (espacioId ? repo.suscribirFicha(espacioId, cliente.id, setFicha) : undefined), [espacioId, cliente.id]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Ficha de entrega</CardTitle>
        <CardDescription>Lo necesario para entregar o responder a este cliente. Las contraseñas no van aquí.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-8">
        <ResumenCliente clienteId={cliente.id} resumenInicial={cliente.resumen ?? ""} />
        <EnlacesCliente clienteId={cliente.id} enlaces={ficha.enlaces} />
        <EntregablesCliente clienteId={cliente.id} entregables={ficha.entregables} proyectos={proyectos} />
        <NotasCliente
          clienteId={cliente.id}
          notas={ficha.notas}
          proyectos={proyectos}
          emailUsuario={emailUsuario}
          esAdmin={miRol === "dueno"}
        />
      </CardContent>
    </Card>
  );
}

function ResumenCliente({ clienteId, resumenInicial }: { clienteId: string; resumenInicial: string }) {
  const { espacioId, puedeEscribir } = useCrm();
  const [resumen, setResumen] = useState(resumenInicial);
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    setGuardando(true);
    try {
      if (espacioId) await repo.actualizarResumen(espacioId, clienteId, resumen);
      toast.success("Resumen guardado");
    } catch {
      avisarFallo();
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">Resumen</h3>
      <Textarea
        value={resumen}
        readOnly={!puedeEscribir}
        onChange={(e) => setResumen(e.target.value)}
        rows={4}
        maxLength={3000}
        placeholder="Qué hace tu equipo para este cliente, acuerdos generales, contexto..."
      />
      {puedeEscribir && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => void guardar()} disabled={guardando}>
            Guardar resumen
          </Button>
        </div>
      )}
    </section>
  );
}

function EnlacesCliente({ clienteId, enlaces }: { clienteId: string; enlaces: Enlace[] }) {
  const { espacioId, puedeEscribir } = useCrm();
  const [nombre, setNombre] = useState("");
  const [url, setUrl] = useState("");

  async function anadir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const destino = url.trim();
    if (!URL_VALIDA.test(destino)) {
      toast.error("La dirección debe empezar por https:// o http://");
      return;
    }
    try {
      if (espacioId) await repo.crearEnlace(espacioId, clienteId, nombre.trim() || destino, destino);
      setNombre("");
      setUrl("");
    } catch {
      avisarFallo();
    }
  }

  async function quitar(id: string) {
    try {
      if (espacioId) await repo.eliminarEnlace(espacioId, clienteId, id);
    } catch {
      avisarFallo();
    }
  }

  return (
    <section className="space-y-3">
      <h3 className="text-sm font-medium">Enlaces y accesos</h3>
      {enlaces.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay enlaces.</p>}
      <ul className="space-y-2">
        {enlaces.map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
            <a
              href={e.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-w-0 items-center gap-2 text-sm underline-offset-4 hover:underline"
            >
              <span className="truncate font-medium">{e.nombre}</span>
              <ExternalLink className="size-3.5 shrink-0" />
            </a>
            {puedeEscribir && (
              <Button variant="ghost" size="icon" className="size-8 shrink-0" onClick={() => void quitar(e.id)} aria-label={`Eliminar ${e.nombre}`}>
                <Trash2 className="size-4" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {puedeEscribir && <form onSubmit={anadir} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
        <Input placeholder="Nombre (ej. Panel de hosting)" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} />
        <Input placeholder="https://..." value={url} onChange={(e) => setUrl(e.target.value)} required maxLength={500} />
        <Button type="submit" size="sm">
          Añadir enlace
        </Button>
      </form>}
    </section>
  );
}

function EntregablesCliente({
  clienteId,
  entregables,
  proyectos,
}: {
  clienteId: string;
  entregables: Entregable[];
  proyectos: Proyecto[];
}) {
  const { espacioId, puedeEscribir } = useCrm();
  const [texto, setTexto] = useState("");
  const [proyectoId, setProyectoId] = useState("");
  const hechos = entregables.filter((e) => e.hecho).length;

  async function anadir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const limpio = texto.trim();
    if (!limpio) return;
    try {
      if (espacioId) await repo.crearEntregable(espacioId, clienteId, limpio, proyectoId || undefined);
      setTexto("");
    } catch {
      avisarFallo();
    }
  }

  async function cambiar(id: string, hecho: boolean) {
    try {
      if (espacioId) await repo.cambiarEntregable(espacioId, clienteId, id, hecho);
    } catch {
      avisarFallo();
    }
  }

  async function quitar(id: string) {
    try {
      if (espacioId) await repo.eliminarEntregable(espacioId, clienteId, id);
    } catch {
      avisarFallo();
    }
  }

  return (
    <section className="space-y-3">
      <h3 className="text-sm font-medium">
        Entregables ({hechos}/{entregables.length})
      </h3>
      {entregables.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay entregables.</p>}
      <ul className="space-y-2">
        {entregables.map((e) => {
          const proyecto = proyectos.find((p) => p.id === e.proyectoId);
          return (
            <li key={e.id} className="flex items-center gap-3 rounded-md border px-3 py-2">
              <label className="flex min-w-0 flex-1 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={e.hecho}
                  disabled={!puedeEscribir}
                  onChange={(ev) => void cambiar(e.id, ev.target.checked)}
                  className="size-4 shrink-0"
                />
                <span className={e.hecho ? "truncate text-muted-foreground line-through" : "truncate"}>{e.texto}</span>
                {proyecto && <Badge variant="outline" className="shrink-0">{proyecto.nombre}</Badge>}
              </label>
              {puedeEscribir && (
                <Button variant="ghost" size="icon" className="size-8 shrink-0" onClick={() => void quitar(e.id)} aria-label="Eliminar entregable">
                  <Trash2 className="size-4" />
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {puedeEscribir && <form onSubmit={anadir} className="grid gap-2 sm:grid-cols-[2fr_1fr_auto]">
        <Input placeholder="Qué hay que entregar" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={200} />
        <select aria-label="Proyecto del entregable" value={proyectoId} onChange={(e) => setProyectoId(e.target.value)} className={seleccionClase}>
          <option value="">Sin proyecto</option>
          {proyectos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </select>
        <Button type="submit" size="sm">
          Añadir entregable
        </Button>
      </form>}
    </section>
  );
}

function NotasCliente({
  clienteId,
  notas,
  proyectos,
  emailUsuario,
  esAdmin,
}: {
  clienteId: string;
  notas: Nota[];
  proyectos: Proyecto[];
  emailUsuario: string;
  esAdmin: boolean;
}) {
  const { espacioId, puedeEscribir } = useCrm();
  const [tipo, setTipo] = useState<TipoNota>("nota");
  const [texto, setTexto] = useState("");
  const [proyectoId, setProyectoId] = useState("");
  const pendientes = notas.filter((n) => n.tipo === "solicitud" && !n.hecha).length;

  async function anadir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const limpio = texto.trim();
    if (!limpio) return;
    try {
      if (espacioId) await repo.crearNota(espacioId, clienteId, { tipo, texto: limpio, proyectoId: proyectoId || undefined }, emailUsuario);
      setTexto("");
    } catch {
      avisarFallo();
    }
  }

  async function cambiarHecha(id: string, hecha: boolean) {
    try {
      if (espacioId) await repo.cambiarNotaHecha(espacioId, clienteId, id, hecha);
    } catch {
      avisarFallo();
    }
  }

  async function quitar(id: string) {
    if (!window.confirm("¿Eliminar esta nota?")) return;
    try {
      if (espacioId) await repo.eliminarNota(espacioId, clienteId, id);
    } catch {
      avisarFallo();
    }
  }

  return (
    <section className="space-y-3">
      <h3 className="text-sm font-medium">
        Notas y solicitudes {pendientes > 0 && <span className="text-muted-foreground">({pendientes} pendientes)</span>}
      </h3>
      {notas.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay notas.</p>}
      <ul className="space-y-3">
        {notas.map((n) => {
          const proyecto = proyectos.find((p) => p.id === n.proyectoId);
          const puedeBorrar = n.autor === emailUsuario || esAdmin;
          return (
            <li key={n.id} className="rounded-lg border bg-muted/40 p-3">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant={n.tipo === "solicitud" ? "default" : "secondary"}>
                  {n.tipo === "solicitud" ? "Solicitud" : "Nota"}
                </Badge>
                {proyecto && <Badge variant="outline">{proyecto.nombre}</Badge>}
                <span className="truncate">
                  {n.autor} · {fechaHora(n.creadoEn)}
                </span>
                {puedeBorrar && puedeEscribir && (
                  <Button variant="ghost" size="icon" className="ml-auto size-7" onClick={() => void quitar(n.id)} aria-label="Eliminar nota">
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
              </div>
              <p className={n.tipo === "solicitud" && n.hecha ? "whitespace-pre-wrap text-sm text-muted-foreground line-through" : "whitespace-pre-wrap text-sm"}>
                {n.texto}
              </p>
              {n.tipo === "solicitud" && (
                <label className="mt-2 flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={!!n.hecha}
                    disabled={!puedeEscribir}
                    onChange={(ev) => void cambiarHecha(n.id, ev.target.checked)}
                    className="size-4"
                  />
                  Hecha
                </label>
              )}
            </li>
          );
        })}
      </ul>
      {puedeEscribir && <form onSubmit={anadir} className="space-y-2">
        <Textarea
          placeholder="Escribe una nota o una solicitud del cliente..."
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={3}
          maxLength={5000}
        />
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <select aria-label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoNota)} className={seleccionClase}>
            <option value="nota">Nota</option>
            <option value="solicitud">Solicitud del cliente</option>
          </select>
          <select aria-label="Proyecto de la nota" value={proyectoId} onChange={(e) => setProyectoId(e.target.value)} className={seleccionClase}>
            <option value="">Sin proyecto</option>
            {proyectos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
          <Button type="submit" size="sm">
            Añadir
          </Button>
        </div>
      </form>}
    </section>
  );
}
