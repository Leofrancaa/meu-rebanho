import { formatarCentavos, KG_VIVO_POR_ARROBA } from "@/lib/formato";
import { erroDoValor } from "@/lib/validar";
import { Campo } from "./Campos";

interface Props {
  arroba: string;
  valor: string;
  aoMudarArroba: (v: string) => void;
  aoMudarValor: (v: string) => void;
  conferir: boolean;
  /** Resultado da conta pela arroba, mostrado enquanto o valor por cabeça está vazio. */
  calculado?: number;
}

/** Preço da arroba e valor por cabeça. O valor digitado ganha do calculado. */
export function CamposValor({ arroba, valor, aoMudarArroba, aoMudarValor, conferir, calculado }: Props) {
  return (
    <div>
      <div className="grid grid-cols-2 items-end gap-3">
        <Campo
          rotulo="Valor da arroba"
          value={arroba}
          aoMudar={aoMudarArroba}
          erro={conferir ? erroDoValor(arroba) : undefined}
          inputMode="decimal"
          unidade="R$"
        />
        <Campo
          rotulo="Valor por cabeça"
          value={valor}
          aoMudar={aoMudarValor}
          erro={conferir ? erroDoValor(valor) : undefined}
          placeholder={calculado === undefined ? undefined : formatarCentavos(calculado)}
          inputMode="decimal"
          unidade="R$"
        />
      </div>
      {arroba.trim() && !valor.trim() && (
        <p className="mt-2 text-[0.9375rem] text-suave">
          O valor por cabeça é calculado pelo peso: 1 arroba a cada {KG_VIVO_POR_ARROBA} kg do animal vivo. Se
          combinou outro valor, digite.
        </p>
      )}
    </div>
  );
}
