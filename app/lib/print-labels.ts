import type { Product, Shop } from "../types";
import { money } from "./utils";

export type PrintFormat = "a4" | "roll" | "roll50";
export const labelDimensions = { a4: {width:47,height:33}, roll: {width:40,height:30}, roll50: {width:50,height:30} } as const;

export const labelStyle = `
.barafor-label{box-sizing:border-box;color:#111;background:#fff;font-family:Arial,sans-serif;display:flex;flex-direction:column;padding:1.4mm;gap:1mm;width:47mm;height:33mm;border:1px dashed #888;break-inside:avoid;}
.barafor-label.roll,.barafor-label.roll50{width:40mm;height:30mm;border-style:solid;border-color:transparent;}
.barafor-label.roll50{width:50mm;}
.barafor-label-title{display:block;flex-shrink:0;color:#000;font-weight:700;line-height:1.07;overflow-wrap:anywhere;word-break:normal;font-size:9pt;}
.barafor-label-title.compact{font-size:7.5pt;}
.barafor-label-title.dense{font-size:6.5pt;}
.barafor-label-details{display:flex;align-items:center;gap:1.3mm;min-width:0;min-height:0;}
.barafor-label-details img{display:block;flex:0 0 16mm;width:16mm;height:16mm;}
.barafor-label-details div{min-width:0;overflow-wrap:anywhere;}
.barafor-label-details strong{display:block;font-size:8pt;line-height:1.1;}
.barafor-label-details small{display:block;font-size:6.5pt;line-height:1.15;margin-top:.6mm;}
.qr-product-list .qr-ready-tag{font-size:.76rem;line-height:1.1;text-align:center;color:#244c3a;background:#edf6f0;border-radius:8px;padding:5px 2px;font-weight:700;}
@media(max-width:600px){.qr-product-list .qr-ready-tag{justify-self:start;grid-column:3;padding-inline:6px;}}
.barafor-label.preview{width:calc(2 * 47mm);height:calc(2 * 33mm);padding:2.8mm;gap:2mm;}
.barafor-label.preview.roll,.barafor-label.preview.roll50{width:80mm;height:60mm;border:1px solid #a7b7ad;}
.barafor-label.preview.roll50{width:100mm;}
.barafor-label.preview .barafor-label-title{font-size:18pt;}
.barafor-label.preview .barafor-label-title.compact{font-size:15pt;}
.barafor-label.preview .barafor-label-title.dense{font-size:13pt;}
.barafor-label.preview .barafor-label-details{gap:2.6mm;}
.barafor-label.preview .barafor-label-details img{flex-basis:32mm;width:32mm;height:32mm;pointer-events:none;}
.barafor-label.preview .barafor-label-details strong{font-size:16pt;}
.barafor-label.preview .barafor-label-details small{font-size:13pt;margin-top:1.2mm;}
`;

export const getTitleSize = (name:string) => name.length > 76 ? "dense" : name.length > 46 ? "compact" : "";
/** The print frame uses Arial; reserve a small margin for browser rounding and paper. */
export function fitsLabelTitle(title: string, format: PrintFormat, canvas: CanvasRenderingContext2D) {
  const size = getTitleSize(title);
  const points = size === "dense" ? 6.5 : size === "compact" ? 7.5 : 9;
  canvas.font = `700 ${points}pt Arial, sans-serif`;
  const width = (labelDimensions[format].width - 2.8) * 96 / 25.4 - 5;
  const maxHeight = (labelDimensions[format].height - 2.8 - 16 - 1) * 96 / 25.4 - 4;
  let lines = 1, line = "";
  for (const word of title.trim().split(/\s+/u)) {
    const joined = line ? line + " " + word : word;
    if (canvas.measureText(joined).width <= width) { line = joined; continue; }
    if (line) lines += 1;
    line = "";
    for (const character of word) {
      if (line && canvas.measureText(line + character).width > width) { lines += 1; line = ""; }
      line += character;
    }
  }
  return lines * points * 96 / 72 * 1.07 <= maxHeight + 0.5;
}

const escape = (value: string) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export function labelDocument(format: PrintFormat, products: Product[], shop: Shop, images: Record<string, string>) {
  const roll = format !== "a4";
  const {width,height}=labelDimensions[format];
  const labels = products.map((p) => `<article class="barafor-label ${format}"><b class="barafor-label-title ${getTitleSize(p.name)}">${escape(p.name)}</b><div class="barafor-label-details"><img width="240" height="240" src="${images[p.qrId!]}" alt=""><div><strong>${escape(money(p.price, shop.currency))}</strong><small>${escape(p.unit)}</small></div></div></article>`).join("");
  const layout = roll
    ? `@page{size:${width}mm ${height}mm;margin:0}body{display:block}.barafor-label+.barafor-label{break-before:page}`
    : "@page{size:A4;margin:7mm}body{display:grid;grid-template-columns:repeat(4,47mm);grid-auto-rows:33mm;gap:2mm}";
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>QR BARAFOR</title><style>*{box-sizing:border-box}body{margin:0}${labelStyle}${layout}@media screen{body{padding:10px;background:#f2f4f2}.barafor-label+.barafor-label{margin-bottom:0}}</style></head><body>${labels}<script>window.addEventListener("load",()=>window.print(),{once:true})<\/script></body></html>`;
}

/** 50 × 30 mm at ~203 dpi: one label, aligned on whole QR modules. */
export function p5LabelPng(title: string, price: string, unit: string, modules: { size:number; get(row:number,column:number):number; }) {
  const canvas = document.createElement("canvas");
  canvas.width = 400;
  canvas.height = 240;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Le navigateur ne peut pas créer le PNG.");
  ctx.fillStyle="#fff"; ctx.fillRect(0,0,400,240);
  const quiet = 4;
  const pixels = Math.floor(144/(modules.size+quiet*2));
  if(pixels<2)throw new Error("QR trop dense pour une étiquette P5.");
  const qrSize=(modules.size+quiet*2)*pixels;
  const qrTop=232-qrSize, qrLeft=8;
  ctx.fillStyle="#000";
  for(let row=0;row<modules.size;row++)for(let column=0;column<modules.size;column++){
    if(modules.get(row,column))ctx.fillRect(qrLeft+(column+quiet)*pixels,qrTop+(row+quiet)*pixels,pixels,pixels);
  }
  const wrap=(value:string,max:number)=>{
    const lines:string[]=[];
    let line="";
    for(const word of value.trim().split(/\s+/u)){
      const joined=line?line+" "+word:word;
      if(ctx.measureText(joined).width<=max){line=joined;continue;}
      if(line)lines.push(line);
      line="";
      for(const char of word){
        if(line&&ctx.measureText(line+char).width>max){lines.push(line);line="";}
        line+=char;
      }
    }
    if(line)lines.push(line);
    return lines;
  };
  ctx.textBaseline="top";
  let font=24, lines:string[]=[];
  for(;font>=17;font--){
    ctx.font=`700 ${font}px Arial, sans-serif`;
    lines=wrap(title,376);
    if(lines.length*(font+2)<=qrTop-18)break;
  }
  if(font<17)throw new Error("Nom trop long pour le PNG. Raccourcissez le nom sur l’étiquette.");
  lines.forEach((line,i)=>ctx.fillText(line,12,14+i*(font+2)));
  const x=qrLeft+qrSize+12;
  ctx.font="700 23px Arial, sans-serif";
  ctx.fillText(price,x,qrTop+16,388-x);
  ctx.font="18px Arial, sans-serif";
  ctx.fillText(unit,x,qrTop+51,388-x);
  return canvas.toDataURL("image/png");
}
