import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import sharp from "sharp";

const root = process.cwd();
const outDir = path.join(root, "output", "motion-design-barafor");
const width = 1080;
const height = 1920;
const dark = "#063d31";
const green = "#075f46";
const lime = "#d9f45a";
const cream = "#f5f3ec";
const ink = "#17231d";
const muted = "#708079";
const white = "#ffffff";

const svg = (body, background = dark) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="22" stdDeviation="28" flood-color="#001b14" flood-opacity=".18"/>
    </filter>
    <linearGradient id="deep" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0a7256"/><stop offset="1" stop-color="#042f26"/>
    </linearGradient>
    <linearGradient id="soft" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eaf2ed"/>
    </linearGradient>
    <pattern id="pattern" width="120" height="120" patternUnits="userSpaceOnUse">
      <path d="M60 8 112 60 60 112 8 60Z" fill="none" stroke="#d9f45a" stroke-opacity=".06" stroke-width="8"/>
      <path d="M60 36 84 60 60 84 36 60Z" fill="none" stroke="#d9f45a" stroke-opacity=".05" stroke-width="7"/>
    </pattern>
  </defs>
  <rect width="1080" height="1920" fill="${background}"/>
  ${body}
</svg>`;

const brand = (x, y, color = white, scale = 1) => `
  <g transform="translate(${x} ${y}) scale(${scale})">
    <rect width="76" height="76" rx="22" ry="22" fill="${lime}"/>
    <text x="38" y="55" text-anchor="middle" font-family="Arial" font-size="48" font-weight="900" fill="${dark}">B</text>
    <text x="98" y="55" font-family="Arial" font-size="48" font-weight="900" letter-spacing="2" fill="${color}">BARAFOR</text>
  </g>`;

const scene1 = svg(`
  <rect width="1080" height="1920" fill="url(#deep)"/>
  <rect width="1080" height="1920" fill="url(#pattern)"/>
  <circle cx="960" cy="250" r="290" fill="${lime}" opacity=".12"/>
  <circle cx="65" cy="1650" r="310" fill="#ffffff" opacity=".045"/>
  ${brand(108, 142, white, 1.15)}
  <text x="108" y="590" font-family="Arial" font-size="112" font-weight="900" fill="${white}">
    <tspan x="108" dy="0">Votre activité,</tspan><tspan x="108" dy="124" fill="${lime}">bien gérée.</tspan>
  </text>
  <text x="108" y="915" font-family="Arial" font-size="44" font-weight="500" fill="#d7e6df">
    <tspan x="108" dy="0">La gestion simple, pensée pour</tspan><tspan x="108" dy="60">les commerces africains.</tspan>
  </text>
  <g transform="translate(108 1185)" filter="url(#shadow)">
    <rect width="864" height="330" rx="46" fill="#ffffff" opacity=".98"/>
    <rect x="46" y="48" width="104" height="104" rx="30" fill="${lime}"/>
    <path d="M75 113 99 89l20 18 22-34" fill="none" stroke="${dark}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="190" y="98" font-family="Arial" font-size="30" font-weight="700" fill="${muted}">AUJOURD’HUI</text>
    <text x="190" y="175" font-family="Arial" font-size="66" font-weight="900" fill="${ink}">186 500 F</text>
    <rect x="46" y="230" width="772" height="2" fill="#e2e9e4"/>
    <circle cx="73" cy="276" r="12" fill="#33a477"/>
    <text x="100" y="288" font-family="Arial" font-size="30" font-weight="700" fill="${green}">Ventes enregistrées et sécurisées</text>
  </g>
  <text x="540" y="1760" text-anchor="middle" font-family="Arial" font-size="28" font-weight="700" letter-spacing="5" fill="#c4d8cf">DÉCOUVREZ BARAFOR</text>
`);

const scene2 = svg(`
  <circle cx="940" cy="120" r="260" fill="${lime}" opacity=".65"/>
  <circle cx="85" cy="1780" r="280" fill="#0b7658" opacity=".07"/>
  ${brand(82, 105, dark, .78)}
  <text x="82" y="360" font-family="Arial" font-size="88" font-weight="900" fill="${ink}">
    <tspan x="82" dy="0">Fini les cahiers</tspan><tspan x="82" dy="100">qui se perdent.</tspan>
  </text>
  <text x="82" y="610" font-family="Arial" font-size="38" fill="${muted}">Toutes les informations utiles au même endroit.</text>
  <g filter="url(#shadow)">
    <g transform="translate(82 760)">
      <rect width="916" height="220" rx="42" fill="#fff"/>
      <rect x="34" y="34" width="152" height="152" rx="38" fill="#e6f7ef"/>
      <text x="110" y="135" text-anchor="middle" font-family="Arial" font-size="75">🧾</text>
      <text x="228" y="100" font-family="Arial" font-size="32" font-weight="700" fill="${muted}">VENTES</text>
      <text x="228" y="158" font-family="Arial" font-size="50" font-weight="900" fill="${ink}">Encaissez rapidement</text>
    </g>
    <g transform="translate(82 1018)">
      <rect width="916" height="220" rx="42" fill="#fff"/>
      <rect x="34" y="34" width="152" height="152" rx="38" fill="#fff1d6"/>
      <text x="110" y="135" text-anchor="middle" font-family="Arial" font-size="75">📦</text>
      <text x="228" y="100" font-family="Arial" font-size="32" font-weight="700" fill="${muted}">STOCK</text>
      <text x="228" y="158" font-family="Arial" font-size="50" font-weight="900" fill="${ink}">Évitez les ruptures</text>
    </g>
    <g transform="translate(82 1276)">
      <rect width="916" height="220" rx="42" fill="#fff"/>
      <rect x="34" y="34" width="152" height="152" rx="38" fill="#e9effc"/>
      <text x="110" y="135" text-anchor="middle" font-family="Arial" font-size="75">🤝</text>
      <text x="228" y="100" font-family="Arial" font-size="32" font-weight="700" fill="${muted}">CRÉDITS CLIENTS</text>
      <text x="228" y="158" font-family="Arial" font-size="50" font-weight="900" fill="${ink}">Gardez une trace claire</text>
    </g>
  </g>
  <rect x="82" y="1630" width="600" height="86" rx="43" fill="${lime}"/>
  <text x="382" y="1687" text-anchor="middle" font-family="Arial" font-size="34" font-weight="900" fill="${dark}">SIMPLE • CLAIR • ACCESSIBLE</text>
`, cream);

const scene3 = svg(`
  <rect width="1080" height="1920" fill="url(#deep)"/>
  <rect width="1080" height="1920" fill="url(#pattern)"/>
  ${brand(82, 90, white, .78)}
  <text x="82" y="330" font-family="Arial" font-size="86" font-weight="900" fill="${white}">
    <tspan x="82" dy="0">Vendez en</tspan><tspan x="82" dy="98" fill="${lime}">quelques secondes.</tspan>
  </text>
  <g transform="translate(144 570)" filter="url(#shadow)">
    <rect width="792" height="1060" rx="78" fill="#111d19"/>
    <rect x="20" y="20" width="752" height="1020" rx="62" fill="#f7f8f5"/>
    <rect x="300" y="42" width="192" height="22" rx="11" fill="#17231d"/>
    <text x="70" y="145" font-family="Arial" font-size="34" font-weight="900" fill="${ink}">Nouvelle vente</text>
    <rect x="70" y="190" width="652" height="86" rx="22" fill="#ffffff" stroke="#dce4df" stroke-width="3"/>
    <text x="105" y="245" font-family="Arial" font-size="28" fill="${muted}">Rechercher un produit…</text>
    <rect x="586" y="198" width="124" height="70" rx="18" fill="${green}"/>
    <text x="648" y="244" text-anchor="middle" font-family="Arial" font-size="34" font-weight="900" fill="${white}">QR</text>
    <g transform="translate(70 330)">
      <rect width="200" height="240" rx="30" fill="#fff"/>
      <text x="100" y="108" text-anchor="middle" font-family="Arial" font-size="78">🍅</text>
      <text x="25" y="170" font-family="Arial" font-size="26" font-weight="900" fill="${ink}">Tomates</text>
      <text x="25" y="210" font-family="Arial" font-size="23" font-weight="800" fill="${green}">500 F</text>
      <circle cx="168" cy="204" r="22" fill="${lime}"/><text x="168" y="213" text-anchor="middle" font-family="Arial" font-size="28" font-weight="900" fill="${dark}">+</text>
    </g>
    <g transform="translate(296 330)">
      <rect width="200" height="240" rx="30" fill="#fff"/>
      <text x="100" y="108" text-anchor="middle" font-family="Arial" font-size="78">🧼</text>
      <text x="25" y="170" font-family="Arial" font-size="26" font-weight="900" fill="${ink}">Savon</text>
      <text x="25" y="210" font-family="Arial" font-size="23" font-weight="800" fill="${green}">400 F</text>
      <circle cx="168" cy="204" r="22" fill="${lime}"/><text x="168" y="213" text-anchor="middle" font-family="Arial" font-size="28" font-weight="900" fill="${dark}">+</text>
    </g>
    <g transform="translate(522 330)">
      <rect width="200" height="240" rx="30" fill="#fff"/>
      <text x="100" y="108" text-anchor="middle" font-family="Arial" font-size="78">🥤</text>
      <text x="25" y="170" font-family="Arial" font-size="26" font-weight="900" fill="${ink}">Bissap</text>
      <text x="25" y="210" font-family="Arial" font-size="23" font-weight="800" fill="${green}">300 F</text>
      <circle cx="168" cy="204" r="22" fill="${lime}"/><text x="168" y="213" text-anchor="middle" font-family="Arial" font-size="28" font-weight="900" fill="${dark}">+</text>
    </g>
    <rect x="70" y="630" width="652" height="210" rx="30" fill="#fff"/>
    <text x="105" y="690" font-family="Arial" font-size="25" font-weight="700" fill="${muted}">PANIER • 3 ARTICLES</text>
    <text x="105" y="775" font-family="Arial" font-size="34" font-weight="900" fill="${ink}">Total</text>
    <text x="675" y="775" text-anchor="end" font-family="Arial" font-size="52" font-weight="900" fill="${green}">1 200 F</text>
    <rect x="70" y="870" width="652" height="108" rx="28" fill="${lime}"/>
    <text x="396" y="938" text-anchor="middle" font-family="Arial" font-size="31" font-weight="900" fill="${dark}">VALIDER LA VENTE + REÇU</text>
  </g>
  <g transform="translate(700 1580) rotate(5)" filter="url(#shadow)">
    <rect width="260" height="300" rx="20" fill="#fff"/>
    <rect x="58" y="40" width="144" height="144" fill="#fff" stroke="${ink}" stroke-width="12" stroke-dasharray="24 11"/>
    <text x="130" y="225" text-anchor="middle" font-family="Arial" font-size="26" font-weight="900" fill="${ink}">REÇU QR</text>
    <text x="130" y="258" text-anchor="middle" font-family="Arial" font-size="20" fill="${muted}">Toujours accessible</text>
  </g>
`);

const scene4 = svg(`
  ${brand(82, 90, dark, .78)}
  <text x="82" y="340" font-family="Arial" font-size="84" font-weight="900" fill="${ink}">
    <tspan x="82" dy="0">Comprenez votre</tspan><tspan x="82" dy="98" fill="${green}">boutique d’un regard.</tspan>
  </text>
  <text x="82" y="590" font-family="Arial" font-size="38" fill="${muted}">Les bons chiffres pour prendre les bonnes décisions.</text>
  <g transform="translate(82 735)" filter="url(#shadow)">
    <rect width="916" height="760" rx="46" fill="#fff"/>
    <text x="48" y="75" font-family="Arial" font-size="27" font-weight="800" fill="${muted}">TABLEAU DE BORD • AUJOURD’HUI</text>
    <text x="48" y="160" font-family="Arial" font-size="60" font-weight="900" fill="${ink}">186 500 FCFA</text>
    <text x="48" y="205" font-family="Arial" font-size="27" fill="${green}">↗ +18 % cette semaine</text>
    <g transform="translate(48 270)">
      <rect width="385" height="170" rx="28" fill="#e9f7f0"/>
      <text x="30" y="55" font-family="Arial" font-size="25" font-weight="700" fill="${muted}">BÉNÉFICE ESTIMÉ</text>
      <text x="30" y="122" font-family="Arial" font-size="48" font-weight="900" fill="${green}">74 200 F</text>
    </g>
    <g transform="translate(483 270)">
      <rect width="385" height="170" rx="28" fill="#fff3df"/>
      <text x="30" y="55" font-family="Arial" font-size="25" font-weight="700" fill="${muted}">VENTES</text>
      <text x="30" y="122" font-family="Arial" font-size="48" font-weight="900" fill="#936213">32</text>
    </g>
    <path d="M60 650 C160 610, 200 520, 300 560 S470 650, 560 530 S700 440, 850 350" fill="none" stroke="${green}" stroke-width="16" stroke-linecap="round"/>
    <path d="M60 650 C160 610, 200 520, 300 560 S470 650, 560 530 S700 440, 850 350 L850 690 L60 690Z" fill="${lime}" opacity=".18"/>
    <circle cx="850" cy="350" r="20" fill="${lime}" stroke="${green}" stroke-width="10"/>
  </g>
  <g transform="translate(82 1570)">
    <rect width="916" height="150" rx="38" fill="${dark}"/>
    <text x="55" y="64" font-family="Arial" font-size="30" font-weight="900" fill="${lime}">PRIX D’ACHAT • VENTE • BÉNÉFICE</text>
    <text x="55" y="108" font-family="Arial" font-size="27" fill="#d4e4dc">Les informations sensibles restent réservées au propriétaire.</text>
  </g>
`, cream);

const scene5 = svg(`
  <rect width="1080" height="1920" fill="url(#deep)"/>
  <rect width="1080" height="1920" fill="url(#pattern)"/>
  ${brand(82, 90, white, .78)}
  <text x="82" y="340" font-family="Arial" font-size="72" font-weight="900" fill="${white}">
    <tspan x="82" dy="0">Votre équipe avance.</tspan><tspan x="82" dy="88" fill="${lime}">Vous gardez le contrôle.</tspan>
  </text>
  <g transform="translate(82 650)" filter="url(#shadow)">
    <rect width="916" height="800" rx="46" fill="#fff"/>
    <text x="48" y="78" font-family="Arial" font-size="28" font-weight="900" fill="${ink}">MON ÉQUIPE</text>
    <g transform="translate(48 130)">
      <circle cx="62" cy="62" r="62" fill="${lime}"/><text x="62" y="78" text-anchor="middle" font-family="Arial" font-size="48" font-weight="900" fill="${dark}">YA</text>
      <text x="160" y="52" font-family="Arial" font-size="35" font-weight="900" fill="${ink}">Yannick</text>
      <text x="160" y="95" font-family="Arial" font-size="27" fill="${muted}">Propriétaire • Accès complet</text>
      <rect x="700" y="34" width="130" height="54" rx="27" fill="#e4f6ee"/><text x="765" y="69" text-anchor="middle" font-family="Arial" font-size="23" font-weight="900" fill="${green}">ACTIF</text>
    </g>
    <line x1="48" x2="868" y1="285" y2="285" stroke="#e3e9e5" stroke-width="3"/>
    <g transform="translate(48 330)">
      <circle cx="62" cy="62" r="62" fill="#e7f0fc"/><text x="62" y="78" text-anchor="middle" font-family="Arial" font-size="48" font-weight="900" fill="#315f9a">AM</text>
      <text x="160" y="52" font-family="Arial" font-size="35" font-weight="900" fill="${ink}">Aminata</text>
      <text x="160" y="95" font-family="Arial" font-size="27" fill="${muted}">Caisse • Ventes et bilan du jour</text>
      <rect x="700" y="34" width="130" height="54" rx="27" fill="#e4f6ee"/><text x="765" y="69" text-anchor="middle" font-family="Arial" font-size="23" font-weight="900" fill="${green}">ACTIF</text>
    </g>
    <line x1="48" x2="868" y1="485" y2="485" stroke="#e3e9e5" stroke-width="3"/>
    <g transform="translate(48 530)">
      <circle cx="62" cy="62" r="62" fill="#fff1d6"/><text x="62" y="78" text-anchor="middle" font-family="Arial" font-size="48" font-weight="900" fill="#8b621c">KS</text>
      <text x="160" y="52" font-family="Arial" font-size="35" font-weight="900" fill="${ink}">Koffi</text>
      <text x="160" y="95" font-family="Arial" font-size="27" fill="${muted}">Stock • Quantités et inventaire</text>
      <rect x="700" y="34" width="130" height="54" rx="27" fill="#e4f6ee"/><text x="765" y="69" text-anchor="middle" font-family="Arial" font-size="23" font-weight="900" fill="${green}">ACTIF</text>
    </g>
  </g>
  <g transform="translate(120 1500)">
    <path d="M110 0 220 38v110c0 98-73 160-110 180C73 308 0 246 0 148V38Z" fill="${lime}"/>
    <path d="m61 155 34 35 70-82" fill="none" stroke="${dark}" stroke-width="19" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="270" y="85" font-family="Arial" font-size="36" font-weight="900" fill="${white}">Chaque action est tracée.</text>
    <text x="270" y="145" font-family="Arial" font-size="29" fill="#c9ddd4">Droits adaptés à chaque rôle.</text>
    <text x="270" y="195" font-family="Arial" font-size="29" fill="#c9ddd4">Données sensibles protégées.</text>
  </g>
`);

const scene6 = svg(`
  <rect width="1080" height="1920" fill="${lime}"/>
  <circle cx="960" cy="120" r="310" fill="#ffffff" opacity=".25"/>
  <circle cx="70" cy="1810" r="360" fill="${dark}" opacity=".08"/>
  ${brand(110, 135, dark, 1.08)}
  <text x="110" y="530" font-family="Arial" font-size="100" font-weight="900" fill="${dark}">
    <tspan x="110" dy="0">Prêt à mieux</tspan><tspan x="110" dy="112">gérer votre</tspan><tspan x="110" dy="112">boutique ?</tspan>
  </text>
  <text x="110" y="970" font-family="Arial" font-size="40" font-weight="600" fill="#345146">
    <tspan x="110" dy="0">Ventes • Stock • Crédits • QR</tspan><tspan x="110" dy="58">Équipe • Reçus • Pilotage</tspan>
  </text>
  <g transform="translate(110 1180)" filter="url(#shadow)">
    <rect width="860" height="250" rx="46" fill="${dark}"/>
    <text x="55" y="80" font-family="Arial" font-size="28" font-weight="800" letter-spacing="3" fill="#b8d0c5">BARAFOR BOUTIQUE</text>
    <text x="55" y="165" font-family="Arial" font-size="68" font-weight="900" fill="${white}">10 000 FCFA</text>
    <text x="785" y="165" text-anchor="end" font-family="Arial" font-size="30" font-weight="700" fill="${lime}">/ MOIS</text>
  </g>
  <g transform="translate(110 1510)">
    <rect width="860" height="118" rx="59" fill="#ffffff"/>
    <text x="430" y="76" text-anchor="middle" font-family="Arial" font-size="38" font-weight="900" fill="${dark}">TESTEZ BARAFOR MAINTENANT</text>
  </g>
  <text x="540" y="1745" text-anchor="middle" font-family="Arial" font-size="30" font-weight="800" fill="#27493c">Contactez l’équipe BARAFOR</text>
  <text x="540" y="1800" text-anchor="middle" font-family="Arial" font-size="25" font-weight="700" letter-spacing="3" fill="#527264">VOTRE ACTIVITÉ, BIEN GÉRÉE.</text>
`, lime);

const scenes = [scene1, scene2, scene3, scene4, scene5, scene6];
await fs.mkdir(outDir, { recursive: true });

for (let index = 0; index < scenes.length; index += 1) {
  const destination = path.join(outDir, `scene-${index + 1}.png`);
  await sharp(Buffer.from(scenes[index])).png({ compressionLevel: 9 }).toFile(destination);
}

const duration = 5.6;
const transition = 0.7;
const fps = 25;
const inputs = scenes.flatMap((_, index) => [
  "-loop", "1", "-t", String(duration), "-i", path.join(outDir, `scene-${index + 1}.png`),
]);
const filters = scenes.map((_, index) =>
  `[${index}:v]zoompan=z='min(zoom+0.00065,1.065)':x='iw/2-(iw/zoom/2)+sin(on/19)*5':y='ih/2-(ih/zoom/2)+cos(on/23)*5':d=${Math.round(duration * fps)}:s=${width}x${height}:fps=${fps},format=yuv420p,setpts=PTS-STARTPTS[v${index}]`,
);

let previous = "v0";
for (let index = 1; index < scenes.length; index += 1) {
  const output = index === scenes.length - 1 ? "video" : `x${index}`;
  const offset = (duration - transition) * index;
  filters.push(`[${previous}][v${index}]xfade=transition=smoothleft:duration=${transition}:offset=${offset.toFixed(1)}[${output}]`);
  previous = output;
}

const totalDuration = duration * scenes.length - transition * (scenes.length - 1);
const soundtrack = `aevalsrc=0.045*sin(2*PI*98*t)*exp(-8*mod(t\\,0.5))+0.012*sin(2*PI*196*t)+0.008*sin(2*PI*294*t):s=48000:d=${totalDuration.toFixed(1)}`;
const mp4Path = path.join(outDir, "BARAFOR-publicite-motion-verticale.mp4");
const ffmpeg = spawnSync("ffmpeg", [
  "-y", ...inputs,
  "-f", "lavfi", "-i", soundtrack,
  "-filter_complex", filters.join(";"),
  "-map", "[video]", "-map", `${scenes.length}:a`,
  "-af", `afade=t=in:st=0:d=1,afade=t=out:st=${(totalDuration - 1.6).toFixed(1)}:d=1.6,volume=0.8`,
  "-t", totalDuration.toFixed(1),
  "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
  "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", mp4Path,
], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });

if (ffmpeg.status !== 0) {
  throw new Error(`FFmpeg a échoué.\n${ffmpeg.stderr}`);
}

const previewPath = path.join(outDir, "BARAFOR-publicite-apercu.gif");
const gif = spawnSync("ffmpeg", [
  "-y", "-i", mp4Path,
  "-vf", "fps=10,scale=360:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer",
  "-loop", "0", previewPath,
], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });

if (gif.status !== 0) {
  throw new Error(`La création de l’aperçu GIF a échoué.\n${gif.stderr}`);
}

console.log(JSON.stringify({ mp4Path, previewPath, duration: totalDuration, scenes: scenes.length }, null, 2));
