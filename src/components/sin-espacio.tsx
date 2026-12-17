"use client";

import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCrm } from "@/components/crm-provider";

/** Se muestra cuando la persona aún no tiene espacio: le ofrece aceptar las invitaciones que tenga. */
export function SinEspacio() {
  const { invitacionesRecibidas, acciones } = useCrm();

  async function aceptar(invitacionId: string) {
    const invitacion = invitacionesRecibidas.find((i) => i.id === invitacionId);
    if (!invitacion) return;
    try {
      await acciones.aceptarInvitacion(invitacion);
      toast.success("Invitación aceptada");
    } catch {
      toast.error("No se pudo aceptar. Revisa tu conexión e inténtalo de nuevo.");
    }
  }

  if (invitacionesRecibidas.length === 0) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle>Tu cuenta aún no tiene espacio de trabajo</CardTitle>
          <CardDescription>
            Pide a la plataforma que te invite con tu email. Después vuelve a entrar para ver la invitación.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/login" className="text-sm underline">
            Volver al inicio de sesión
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader>
        <CardTitle>Tienes una invitación pendiente</CardTitle>
        <CardDescription>Acepta la invitación para entrar en el espacio de trabajo.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {invitacionesRecibidas.map((i) => (
          <div key={i.id} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
            <span className="text-sm text-muted-foreground">Invitado por {i.creadoPor}</span>
            <Button size="sm" onClick={() => void aceptar(i.id)}>
              Aceptar
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
