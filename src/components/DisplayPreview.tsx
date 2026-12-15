import { useId, useMemo } from "react";
import QRCode from "qrcode";
import { readableOn } from "../lib/color";
import { wrapText } from "../lib/text";

export type PreviewProps = {
  designKey: string;
  businessName: string;
  tagline: string;
  callToAction: string;
  primaryColor: string;
  secondaryColor: string;
  logoUrl?: string | null;
  qrUrl: string;
  withNfc?: boolean;
  heroNfcQr?: boolean;
};

// QR em vetor (um único path), pronto para impressão
export function QrSvg({
  value,
  x,
  y,
  size,
  color = "#111111",
}: {
  value: string;
  x: number;
  y: number;
  size: number;
  color?: string;
}) {
  const { d, n } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
    const count = qr.modules.size;
    let path = "";
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        if (qr.modules.get(row, col)) path += `M${col} ${row}h1v1h-1z`;
      }
    }
    return { d: path, n: count };
  }, [value]);

  return (
    <path
      d={d}
      fill={color}
      shapeRendering="crispEdges"
      transform={`translate(${x} ${y}) scale(${size / n})`}
    />
  );
}

function NfcIcon({ x, y, color, scale = 1 }: { x: number; y: number; color: string; scale?: number }) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${scale})`}
      fill="none"
      stroke={color}
      strokeWidth={2.5}
      strokeLinecap="round"
    >
      <path d="M0 0 a10 10 0 0 1 0 20" />
      <path d="M7 -6 a18 18 0 0 1 0 32" />
      <path d="M14 -12 a26 26 0 0 1 0 44" />
    </g>
  );
}

function Lines({
  lines,
  x,
  y,
  size,
  weight = 400,
  fill,
  lineHeight,
  anchor = "middle",
  spacing,
}: {
  lines: string[];
  x: number;
  y: number;
  size: number;
  weight?: number;
  fill: string;
  lineHeight?: number;
  anchor?: "start" | "middle" | "end";
  spacing?: number;
}) {
  const lh = lineHeight ?? size * 1.25;
  return (
    <text
      x={x}
      y={y}
      fontSize={size}
      fontWeight={weight}
      fill={fill}
      textAnchor={anchor}
      letterSpacing={spacing}
      fontFamily="Inter, system-ui, sans-serif"
    >
      {lines.map((line, i) => (
        <tspan key={i} x={x} dy={i === 0 ? 0 : lh}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

function Logo({
  url,
  x,
  y,
  size,
}: {
  url?: string | null;
  x: number;
  y: number;
  size: number;
}) {
  if (!url) return null;
  return (
    <image
      href={url}
      x={x}
      y={y}
      width={size}
      height={size}
      preserveAspectRatio="xMidYMid meet"
    />
  );
}

export default function DisplayPreview(props: PreviewProps) {
  const {
    designKey,
    businessName,
    tagline,
    callToAction,
    primaryColor,
    secondaryColor,
    logoUrl,
    qrUrl,
    withNfc,
    heroNfcQr,
  } = props;
  const clipId = "clip" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const onPrimary = readableOn(primaryColor);
  const onSecondary = readableOn(secondaryColor);
  const name = businessName || "Seu negócio";
  const taglineLines = wrapText(tagline, 30, 2);
  const ctaLines = wrapText(callToAction || "Escaneie e peça", 22, 2);

  const badge =
    designKey === "minimal" || designKey === "hotel-wifi"
      ? { x: 262, y: 384 }
      : { x: 264, y: 40 };

  let body: JSX.Element;

  switch (designKey) {
    case "hotel-wifi":
      body = (
        <>
          <rect width={300} height={420} fill="#111111" />
          <rect x={10} y={10} width={280} height={400} rx={14} fill="none" stroke="#d4af37" strokeWidth={2.5} />
          <Logo url={logoUrl} x={125} y={24} size={46} />
          <Lines
            lines={[name.toUpperCase().slice(0, 24)]}
            x={150}
            y={logoUrl ? 88 : 50}
            size={13}
            weight={700}
            fill="#d4af37"
            spacing={2}
          />
          <Lines
            lines={["CONECTE-SE AO WI-FI"]}
            x={150}
            y={logoUrl ? 114 : 80}
            size={17}
            weight={800}
            fill="#ffffff"
          />
          <rect x={62} y={132} width={176} height={176} rx={12} fill="#ffffff" stroke="#d4af37" strokeWidth={2} />
          <QrSvg value={qrUrl} x={74} y={144} size={152} color="#111111" />
          {tagline && (
            <Lines
              lines={[`Rede: ${tagline}`.slice(0, 32)]}
              x={150}
              y={328}
              size={11}
              weight={600}
              fill="#f3e5ab"
            />
          )}
          <g transform="translate(96 344)">
            <NfcIcon x={0} y={4} color="#d4af37" scale={0.75} />
            <Lines
              lines={["APROXIME SEU CELULAR"]}
              x={22}
              y={17}
              size={11}
              weight={700}
              fill="#d4af37"
              anchor="start"
            />
          </g>
          <Lines
            lines={["A conexão automática depende da compatibilidade"]}
            x={150}
            y={394}
            size={8.5}
            fill="#9e9e9e"
          />
        </>
      );
      break;

    case "faixa":
      body = (
        <>
          <rect width={300} height={420} fill="#ffffff" />
          <rect width={70} height={420} fill={primaryColor} />
          <g transform="translate(40 390) rotate(-90)">
            <Lines lines={[name.slice(0, 26)]} x={0} y={0} size={20} weight={700} fill={onPrimary} anchor="start" />
          </g>
          <Logo url={logoUrl} x={120} y={20} size={60} />
          <Lines lines={wrapText(tagline, 22, 2)} x={172} y={logoUrl ? 104 : 50} size={12} fill="#555555" />
          <rect x={105} y={140} width={160} height={160} rx={10} fill="#ffffff" stroke={primaryColor} strokeWidth={3} />
          <QrSvg value={qrUrl} x={115} y={150} size={140} />
          <rect x={95} y={330} width={180} height={52} rx={26} fill={secondaryColor} />
          <Lines lines={ctaLines} x={185} y={ctaLines.length > 1 ? 352 : 362} size={14} weight={700} fill={onSecondary} lineHeight={16} />
        </>
      );
      break;

    case "foodtruck":
      body = (
        <>
          <rect width={300} height={420} fill={primaryColor} />
          {logoUrl ? (
            <>
              <circle cx={150} cy={40} r={28} fill="#ffffff" />
              <Logo url={logoUrl} x={126} y={16} size={48} />
            </>
          ) : (
            <Lines lines={[name.toUpperCase().slice(0, 24)]} x={150} y={36} size={13} weight={700} fill={onPrimary} spacing={2} />
          )}
          {heroNfcQr ? (
            <>
              <rect x={104} y={62} width={92} height={148} rx={18} fill="#202124" />
              <rect x={111} y={72} width={78} height={126} rx={11} fill="#ffffff" />
              <rect x={139} y={66} width={22} height={3} rx={1.5} fill="#aeb2b8" />
              <circle cx={150} cy={188} r={3} fill="#aeb2b8" />
              <rect x={122} y={105} width={56} height={50} rx={10} fill="#fff4e8" />
              <NfcIcon x={137} y={117} color={primaryColor} scale={0.9} />
              <Lines lines={["NFC"]} x={150} y={167} size={10} weight={800} fill="#333333" />
              <NfcIcon x={83} y={112} color={onPrimary} scale={0.85} />
              <g transform="translate(217 112) scale(-0.85 0.85)">
                <NfcIcon x={0} y={0} color={onPrimary} />
              </g>
              <rect x={75} y={232} width={150} height={150} rx={12} fill="#ffffff" />
              <QrSvg value={qrUrl} x={87} y={244} size={126} />
            </>
          ) : (
            <>
              <Lines lines={ctaLines} x={150} y={logoUrl ? 100 : 78} size={28} weight={800} fill={onPrimary} lineHeight={32} />
              <rect x={52} y={152} width={196} height={196} rx={16} fill="#ffffff" />
              <QrSvg value={qrUrl} x={67} y={167} size={166} />
              <rect x={30} y={364} width={240} height={40} rx={20} fill={secondaryColor} />
              <Lines
                lines={[(tagline || "Peça pelo celular").slice(0, 34)]}
                x={150}
                y={389}
                size={12}
                weight={600}
                fill={onSecondary}
              />
            </>
          )}
        </>
      );
      break;

    case "minimal":
      body = (
        <>
          <rect width={300} height={420} fill="#fafaf7" />
          <rect x={10} y={10} width={280} height={400} rx={10} fill="none" stroke="#dcdcd4" />
          <Logo url={logoUrl} x={125} y={26} size={50} />
          <Lines lines={[name.toUpperCase().slice(0, 28)]} x={150} y={logoUrl ? 100 : 56} size={13} weight={600} fill="#222222" spacing={3} />
          <rect x={130} y={logoUrl ? 112 : 70} width={40} height={3} fill={primaryColor} />
          <rect x={65} y={140} width={170} height={170} fill="#ffffff" stroke="#dcdcd4" />
          <QrSvg value={qrUrl} x={77} y={152} size={146} />
          <Lines lines={ctaLines} x={150} y={342} size={16} weight={600} fill="#222222" lineHeight={20} />
          <Lines lines={taglineLines} x={150} y={ctaLines.length > 1 ? 386 : 366} size={11} fill="#777777" lineHeight={14} />
        </>
      );
      break;

    case "evento":
      body = (
        <>
          <rect width={300} height={420} fill="#14141c" />
          <rect x={8} y={8} width={284} height={404} rx={14} fill="none" stroke={primaryColor} strokeWidth={4} />
          <Logo url={logoUrl} x={125} y={24} size={50} />
          <Lines
            lines={wrapText(name, 18, 2)}
            x={150}
            y={logoUrl ? 98 : 62}
            size={22}
            weight={800}
            fill="#ffffff"
            lineHeight={26}
          />
          <rect x={70} y={150} width={160} height={160} rx={12} fill="#ffffff" />
          <QrSvg value={qrUrl} x={82} y={162} size={136} />
          <rect x={50} y={330} width={200} height={38} rx={19} fill={primaryColor} />
          <Lines lines={[(callToAction || "Escaneie").slice(0, 24)]} x={150} y={354} size={14} weight={700} fill={onPrimary} />
          <Lines lines={[(tagline || "").slice(0, 36)]} x={150} y={392} size={11} fill="#b5b5c4" />
        </>
      );
      break;

    case "tag-nfc":
      body = (
        <>
          <rect width={300} height={420} fill="#ffffff" />
          <rect width={300} height={96} fill={primaryColor} />
          <Logo url={logoUrl} x={20} y={18} size={60} />
          <Lines
            lines={wrapText(name, 16, 2)}
            x={logoUrl ? 92 : 150}
            y={logoUrl ? 48 : 46}
            size={20}
            weight={800}
            fill={onPrimary}
            anchor={logoUrl ? "start" : "middle"}
            lineHeight={24}
          />
          <rect x={24} y={130} width={152} height={152} rx={12} fill="#ffffff" stroke={primaryColor} strokeWidth={3} />
          <QrSvg value={qrUrl} x={34} y={140} size={132} />
          <NfcIcon x={214} y={170} color={primaryColor} scale={1.6} />
          <Lines lines={["Toque aqui"]} x={238} y={262} size={12} weight={700} fill="#222222" />
          <Lines lines={ctaLines} x={150} y={326} size={18} weight={800} fill="#222222" lineHeight={22} />
          <Lines lines={taglineLines} x={150} y={ctaLines.length > 1 ? 378 : 356} size={11} fill="#666666" lineHeight={14} />
        </>
      );
      break;

    case "classico":
    default:
      body = (
        <>
          <rect width={300} height={420} fill="#ffffff" />
          <Logo url={logoUrl} x={118} y={22} size={64} />
          <Lines
            lines={[name.slice(0, 26)]}
            x={150}
            y={logoUrl ? 112 : 62}
            size={logoUrl ? 16 : 24}
            weight={800}
            fill="#222222"
          />
          <Lines lines={taglineLines} x={150} y={logoUrl ? 134 : 90} size={12} fill="#666666" lineHeight={15} />
          <rect x={60} y={168} width={180} height={180} rx={14} fill="#ffffff" stroke={primaryColor} strokeWidth={3} />
          <QrSvg value={qrUrl} x={72} y={180} size={156} />
          <rect y={370} width={300} height={50} fill={primaryColor} />
          <Lines lines={[(callToAction || "Escaneie e peça").slice(0, 30)]} x={150} y={401} size={15} weight={700} fill={onPrimary} />
        </>
      );
  }

  return (
    <svg
      viewBox="0 0 300 420"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`Pré-visualização do display de ${name}`}
      style={{ width: "100%", height: "auto", display: "block" }}
    >
      <defs>
        <clipPath id={clipId}>
          <rect width={300} height={420} rx={18} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>{body}</g>
      {withNfc && designKey !== "tag-nfc" && !heroNfcQr && (
        <g clipPath={`url(#${clipId})`}>
          <circle cx={badge.x} cy={badge.y} r={20} fill="#ffffff" opacity={0.95} stroke="#dddddd" />
          <NfcIcon x={badge.x - 7} y={badge.y - 10} color="#222222" scale={0.7} />
        </g>
      )}
    </svg>
  );
}
