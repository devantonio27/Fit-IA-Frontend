"use client";

import { authClient } from "@/app/_lib/auth-client";
import { Button } from "@/components/ui/button";
import { Loader2Icon } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";

export const SignInWithGoogle = () => {
  const [isLoading, setIsLoading] = useState(false);

  // Ao voltar do Google pelo botão "voltar", o navegador pode restaurar a
  // página do cache com o estado de loading ainda ativo.
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setIsLoading(false);
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  const handleGoogleLogin = async () => {
    setIsLoading(true);

    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: `${process.env.NEXT_PUBLIC_BASE_URL}/`,
      });

      if (error) {
        console.error(error.message);
        setIsLoading(false);
      }
      // Em caso de sucesso o navegador é redirecionado para o Google,
      // então o loading continua até a página sair.
    } catch (error) {
      console.error(error);
      setIsLoading(false);
    }
  };

  return (
    <Button
      onClick={handleGoogleLogin}
      disabled={isLoading}
      aria-busy={isLoading}
      className="h-[38px] rounded-full bg-white px-6 text-black hover:bg-white/90 disabled:opacity-80"
    >
      {isLoading ? (
        <Loader2Icon className="size-4 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        <Image
          src="/google-icon.svg"
          alt=""
          width={16}
          height={16}
          className="shrink-0"
        />
      )}
      {isLoading ? "Entrando..." : "Fazer login com Google"}
    </Button>
  );
};
