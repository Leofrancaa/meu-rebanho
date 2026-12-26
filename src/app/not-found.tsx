import Link from "next/link";
import { classeBotao } from "@/components/Botao";

export default function NaoEncontrada() {
  return (
    <div className="mx-auto max-w-md px-6 pt-24 text-center">
      <h1 className="text-2xl font-bold">Página não encontrada</h1>
      <Link href="/" className={`${classeBotao("entrada")} mt-6`}>
        Voltar para o início
      </Link>
    </div>
  );
}
