"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { PlataformaView } from "@/components/plataforma/plataforma-view";
import { VerificarEmail } from "@/components/verificar-email";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import * as repo from "@/lib/crm/repositorio";

export default function PaginaPlataforma() {
  const router = useRouter();
  const { usuario, cargando } = useAuth();
  const email = usuario?.email?.toLowerCase() ?? null;
  const verificado = usuario?.emailVerified ?? false;
  // null: aún se comprueba. Sirve para no mostrar datos a quien no es de la plataforma.
  const [esDePlataforma, setEsDePlataforma] = useState<boolean | null>(null);

  useEffect(() => {
    if (!cargando && !usuario) router.replace("/login");
  }, [cargando, usuario, router]);

  useEffect(() => {
    if (!email || !verificado) return;
    let cancelado = false;
    repo.esPlataforma(email).then(
      (ok) => {
        if (!cancelado) setEsDePlataforma(ok);
      },
      () => {
        if (!cancelado) setEsDePlataforma(false);
      },
    );
    return () => {
      cancelado = true;
    };
  }, [email, verificado]);

  if (cargando || !usuario) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!verificado) return <VerificarEmail />;

  if (esDePlataforma === null) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!esDePlataforma || !email) {
    return (
      <div className="p-6">
        <Card className="mx-auto max-w-lg">
          <CardHeader>
            <CardTitle>Esta página es solo para la plataforma</CardTitle>
            <CardDescription>Si necesitas acceso, pide a la plataforma que te invite a tu espacio.</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/panel/" className="text-sm underline">
              Ir a mi espacio
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <Link href="/panel/" className="text-sm underline underline-offset-4">
        ← Volver a mi espacio
      </Link>
      <PlataformaView email={email} />
    </div>
  );
}
