"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { FirebaseError } from "firebase/app";
import { sendPasswordResetEmail, signInWithEmailAndPassword } from "firebase/auth";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { Logo } from "@/components/logo";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { auth, firebaseConfigurado } from "@/lib/firebase";

const MENSAJES_ERROR: Record<string, string> = {
  "auth/invalid-credential": "Email o contraseña incorrectos.",
  "auth/wrong-password": "Email o contraseña incorrectos.",
  "auth/user-not-found": "Email o contraseña incorrectos.",
  "auth/invalid-email": "El email no es válido.",
  "auth/user-disabled": "Esta cuenta está desactivada.",
  "auth/too-many-requests": "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.",
  "auth/network-request-failed": "Sin conexión. Revisa tu red e inténtalo de nuevo.",
};

function mensajeError(error: unknown): string {
  if (error instanceof FirebaseError) {
    return MENSAJES_ERROR[error.code] ?? "No se pudo iniciar sesión. Inténtalo de nuevo.";
  }
  return "No se pudo iniciar sesión. Inténtalo de nuevo.";
}

export default function LoginPage() {
  const router = useRouter();
  const { usuario, cargando } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [recuperando, setRecuperando] = useState(false);

  async function recuperarContrasena() {
    setError(null);
    if (!auth) {
      setError("Firebase no está configurado. Revisa el archivo .env.local.");
      return;
    }
    const destino = email.trim();
    if (!destino) {
      setError("Escribe tu email para enviarte el enlace de cambio de contraseña.");
      return;
    }
    setRecuperando(true);
    const aviso = "Si el email está registrado, te hemos enviado un enlace para cambiar la contraseña.";
    try {
      await sendPasswordResetEmail(auth, destino);
      toast.success(aviso);
    } catch (err) {
      // Por seguridad no revelamos si el email existe: mismo aviso en ambos casos.
      if (err instanceof FirebaseError && err.code === "auth/user-not-found") {
        toast.success(aviso);
      } else {
        setError(mensajeError(err));
      }
    } finally {
      setRecuperando(false);
    }
  }

  // Si ya hay sesión, no tiene sentido ver el login.
  useEffect(() => {
    if (!cargando && usuario) router.replace("/panel");
  }, [cargando, usuario, router]);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!auth) {
      setError("Firebase no está configurado. Revisa el archivo .env.local.");
      return;
    }
    setEnviando(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      router.replace("/panel");
    } catch (err) {
      setError(mensajeError(err));
      setEnviando(false);
    }
  }

  return (
    <div
      className="flex min-h-full flex-1 items-center justify-center px-4 py-12 text-white"
      style={{
        backgroundColor: "#0b0614",
        backgroundImage: "url('/fondo-landing.webp')",
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      }}
    >
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <Logo className="h-9" />
            CRM-ivormontoyaia
          </Link>
        </div>

        <Card className="border-white/10 bg-black/50 text-white backdrop-blur-md">
          <CardHeader>
            <CardTitle>Iniciar sesión</CardTitle>
            <CardDescription className="text-white/70">
              Accede con el usuario que te ha creado el administrador.
            </CardDescription>
          </CardHeader>
          <form onSubmit={enviar}>
            <CardContent className="space-y-4">
              {!firebaseConfigurado && (
                <div className="flex gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>
                    Firebase no está configurado. Copia <code>.env.example</code> a <code>.env.local</code> y
                    rellena los valores.
                  </span>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="email" className="text-white">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  className="border-white/20 bg-white/5 text-white placeholder:text-white/40"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password" className="text-white">Contraseña</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  className="border-white/20 bg-white/5 text-white placeholder:text-white/40"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <button
                type="button"
                onClick={() => void recuperarContrasena()}
                disabled={recuperando || !firebaseConfigurado}
                className="self-start text-sm text-white/70 underline-offset-4 hover:text-white hover:underline disabled:opacity-50"
              >
                {recuperando ? "Enviando enlace..." : "¿Olvidaste tu contraseña?"}
              </button>
            </CardContent>
            <CardFooter className="flex flex-col gap-3 border-white/10 bg-transparent">
              <Button
                type="submit"
                className="w-full bg-white text-black hover:bg-white/90"
                disabled={enviando || !firebaseConfigurado}
              >
                {enviando ? "Entrando..." : "Entrar"}
              </Button>
              <Link href="/" className="text-sm text-white/60 hover:text-white hover:underline">
                Volver a la portada
              </Link>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
}
