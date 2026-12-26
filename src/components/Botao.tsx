const TONS = {
  entrada: "bg-pasto text-white hover:bg-mata",
  saida: "bg-saida text-tinta hover:brightness-95",
  neutro: "bg-chao text-tinta hover:bg-linha",
  contorno: "border-[1.5px] border-linha bg-white text-tinta hover:bg-chao",
  perigo: "bg-perigo text-white hover:brightness-90",
};
export const classeBotao = (tom: keyof typeof TONS) =>
  `inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl px-5 py-2 text-center text-[1.0625rem] leading-tight font-semibold transition disabled:opacity-50 ${TONS[tom]}`;

export function Botao({
  tom = "entrada",
  className = "",
  type = "button",
  ...resto
}: React.ComponentProps<"button"> & { tom?: keyof typeof TONS }) {
  return <button type={type} className={`${classeBotao(tom)} ${className}`} {...resto} />;
}
