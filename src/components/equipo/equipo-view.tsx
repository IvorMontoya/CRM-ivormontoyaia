"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Trash2, UserPlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/components/auth-provider";
import { useCrm } from "@/components/crm-provider";
import type { RolMiembro } from "@/lib/crm/tipos";

const ETIQUETAS_ROL: Record<RolMiembro, string> = { dueno: "Dueño", miembro: "Miembro" };

export function EquipoView() {
  const { datos, invitaciones, acciones, miRol } = useCrm();
  const { usuario } = useAuth();
  const emailUsuario = usuario?.email?.toLowerCase() ?? "";

  const [email, setEmail] = useState("");
  const [enviando, setEnviando] = useState(false);

  if (miRol !== "dueno") {
    return <p className="text-sm text-muted-foreground">Solo el dueño del espacio puede gestionar el equipo.</p>;
  }

  async function invitar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const destino = email.trim().toLowerCase();
    if (!destino.includes("@")) {
      toast.error("Escribe un email válido");
      return;
    }
    setEnviando(true);
    try {
      await acciones.invitar(destino);
      toast.success(`Invitación enviada a ${destino}`);
      setEmail("");
    } catch {
      toast.error("No se pudo invitar. Revisa tu conexión y que seas dueño del espacio.");
    } finally {
      setEnviando(false);
    }
  }

  async function quitar(miembro: string) {
    if (!window.confirm(`¿Quitar el acceso a ${miembro}?`)) return;
    try {
      await acciones.quitarMiembro(miembro);
      toast.success("Acceso retirado");
    } catch {
      toast.error("No se pudo quitar. Revisa tu conexión.");
    }
  }

  async function cancelar(invitado: string) {
    try {
      await acciones.cancelarInvitacion(invitado);
      toast.success("Invitación cancelada");
    } catch {
      toast.error("No se pudo cancelar. Revisa tu conexión.");
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Equipo</h1>
        <p className="text-sm text-muted-foreground">Quién trabaja en este espacio.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Miembros ({datos.miembros.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {datos.miembros.map((m) => (
            <div key={m.email} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm">
                  {m.nombre ? <span className="font-medium">{m.nombre}</span> : null}
                  {m.nombre ? <span className="text-muted-foreground"> · {m.email}</span> : m.email}
                </span>
                <Badge variant={m.rol === "dueno" ? "default" : "secondary"}>{ETIQUETAS_ROL[m.rol]}</Badge>
                {m.email === emailUsuario && <span className="text-xs text-muted-foreground">(tú)</span>}
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 shrink-0"
                disabled={m.email === emailUsuario}
                onClick={() => void quitar(m.email)}
                aria-label={`Quitar acceso a ${m.email}`}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      {invitaciones.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Invitaciones pendientes ({invitaciones.length})</CardTitle>
            <CardDescription>Se activan cuando la persona entra con su cuenta y acepta la invitación.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {invitaciones.map((i) => (
              <div key={i.id} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                <span className="truncate text-sm">{i.email}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0"
                  onClick={() => void cancelar(i.email)}
                  aria-label={`Cancelar invitación a ${i.email}`}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Invitar miembro</CardTitle>
          <CardDescription>
            La persona entra con su email y verifica su correo. Después ve la invitación y la acepta. Los dueños solo
            los asigna la plataforma.
          </CardDescription>
        </CardHeader>
        <form onSubmit={invitar}>
          <CardContent className="space-y-2">
            <Label htmlFor="equipo-email">Email</Label>
            <Input id="equipo-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </CardContent>
          <div className="flex justify-end px-6 pb-6">
            <Button type="submit" disabled={enviando}>
              <UserPlus className="size-4" /> {enviando ? "Invitando..." : "Invitar"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
