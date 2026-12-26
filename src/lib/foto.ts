import type { FotoPronta } from "./tipos";

async function abrir(arquivo: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(arquivo);
  try {
    // <img> já respeita a rotação gravada pela câmera (EXIF).
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function reduzir(img: HTMLImageElement, lado: number, qualidade: number): Promise<Blob> {
  const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
  const tela = document.createElement("canvas");
  tela.width = Math.max(1, Math.round(img.naturalWidth * escala));
  tela.height = Math.max(1, Math.round(img.naturalHeight * escala));
  const ctx = tela.getContext("2d");
  if (!ctx) throw new Error("Não foi possível processar a foto.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, tela.width, tela.height);
  return new Promise((ok, erro) =>
    tela.toBlob((b) => (b ? ok(b) : erro(new Error("Não foi possível processar a foto."))), "image/jpeg", qualidade)
  );
}

/** Reduz a foto da câmera (vários MB) para uma versão leve e uma miniatura. */
export async function prepararFoto(arquivo: Blob): Promise<FotoPronta> {
  let img: HTMLImageElement;
  try {
    img = await abrir(arquivo);
  } catch {
    throw new Error("Não consegui abrir esta imagem. Tente uma foto JPG ou PNG.");
  }
  const [grande, mini] = await Promise.all([reduzir(img, 1280, 0.8), reduzir(img, 320, 0.75)]);
  return { grande, mini };
}
