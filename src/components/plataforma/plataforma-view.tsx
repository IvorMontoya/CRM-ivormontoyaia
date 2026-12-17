"use client";

import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import * as repo from "@/lib/crm/repositorio";
import type { EstadoPago, Espacio } from "@/lib/crm/tipos";

const ESTADOS: EstadoPago[] = ["activo", "pendiente", "impagado", "suspendido"];

const ETIQUETAS_ESTADO: Record<EstadoPago, string> = {
  activo: "Activo",
  pendiente: "Pendiente",
  impagado: "Impagado",
  suspendido: "Suspendido",
};

const formatearFecha = (iso: string) => {
  const fecha = new Date(iso);
  return Number.isNaN(fecha.getTime()) ? "—" : fecha.toLocaleDateString("es-ES");
};

/** Panel de la plataforma: da de alta espacios y controla su estado de pago. No ve sus datos. */
export function PlataformaView({ email }: { email: string }) {
  const [espacios, setEspacios] = useState<Espacio[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  const [responsable, setResponsable] = useState("");
  const [creando, setCreando] = useState(false);

  useEffect(
    () =>
      repo.suscribirEspacios(setEspacios, (fallo) => {
        console.error(fallo);
        setError("No se pueden leer los espacios. Revisa la conexión.");
      }),
    [],
  );

  async function crear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const correo = responsable.trim().toLowerCase();
    if (!nombre.trim() || !correo.includes("@")) {
      toast.error("Escribe el nombre del espacio y un email válido");
      return;
    }
    setCreando(true);
    try {
      await repo.crearEspacio(nombre.trim(), correo, email);
      toast.success(`Espacio creado. Invitación enviada a ${correo}`);
      setNombre("");
      setResponsable("");
    } catch {
      toast.error("No se pudo crear el espacio. Revisa la conexión.");
    } finally {
      setCreando(false);
    }
  }

  async function cambiarEstado(espacio: Espacio, estado: EstadoPago) {
    if (estado === espacio.estadoPago) return;
    try {
      await repo.cambiarEstadoPago(espacio.id, estado);
      toast.success(`${espacio.nombre}: ${ETIQUETAS_ESTADO[estado].toLowerCase()}`);
    } catch {
      toast.error("No se pudo cambiar el estado. Revisa la conexión.");
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Plataforma</h1>
        <p className="text-sm text-muted-foreground">
          Espacios de trabajo ({espacios?.length ?? 0}). Aquí solo se ven los datos de alta y el estado de pago.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Espacios</CardTitle>
          <CardDescription>
            Para dar de baja un espacio: primero suspéndelo, después exporta sus datos y bórralos según el procedimiento
            de la documentación (sección 9.7).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {error && <p className="text-sm text-destructive">{error}</p>}
          {espacios === null && !error && <p className="text-sm text-muted-foreground">Cargando...</p>}
          {espacios?.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay espacios.</p>}
          {espacios?.map((espacio) => (
            <div key={espacio.id} className="flex flex-col gap-3 rounded-md border px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <p className="truncate text-sm font-medium">{espacio.nombre}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {espacio.responsableEmail} · alta {formatearFecha(espacio.creadoEn)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge variant={espacio.estadoPago === "activo" ? "default" : "secondary"}>
                  {ETIQUETAS_ESTADO[espacio.estadoPago]}
                </Badge>
                <select
                  aria-label={`Estado de pago de ${espacio.nombre}`}
                  value={espacio.estadoPago}
                  onChange={(e) => void cambiarEstado(espacio, e.target.value as EstadoPago)}
                  className="h-9 rounded-md border border-input bg-transparent px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {ESTADOS.map((estado) => (
                    <option key={estado} value={estado}>
                      {ETIQUETAS_ESTADO[estado]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dar de alta un espacio</CardTitle>
          <CardDescription>
            Se crea el espacio y su responsable recibe una invitación como dueño. Entra con su email y verifica el correo.
          </CardDescription>
        </CardHeader>
        <form onSubmit={crear}>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="espacio-nombre">Nombre del espacio</Label>
              <Input id="espacio-nombre" required maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="espacio-responsable">Email del responsable</Label>
              <Input
                id="espacio-responsable"
                type="email"
                required
                value={responsable}
                onChange={(e) => setResponsable(e.target.value)}
              />
            </div>
          </CardContent>
          <div className="flex justify-end px-6 pb-6">
            <Button type="submit" disabled={creando}>
              {creando ? "Creando..." : "Crear espacio"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
