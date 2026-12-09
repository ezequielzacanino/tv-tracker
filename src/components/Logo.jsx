// Ícono: Z caligráfica sobre fondo teal, con dos tiras de película en diagonal
// (arriba a la izquierda y abajo a la derecha) que no tocan la Z.

const Z_PATH =
  "M367 215 L438 223 L529 215 L644 189 L879 120 L961 99 L1029 89 L1078 94 L1111 105 L1143 123 L1180 152 L1223 195 L1270 250 L1311 305 L1418 466 L1429 470 L1475 468 L1485 456 L1482 443 L1405 319 L1337 220 L1296 168 L1252 118 L1209 76 L1170 44 L1130 18 L1086 -5 L1042 -20 L998 -30 L947 -36 L892 -37 L836 -33 L782 -25 L650 8 L424 78 L384 87 L338 92 L289 91 L262 81 L237 60 L178 -2 L139 -36 L129 -36 L120 -31 L92 17 L96 30 L735 829 L661 847 L595 850 L534 841 L438 810 L425 809 L409 816 L398 829 L395 846 L402 865 L418 877 L494 902 L546 915 L594 920 L635 920 L680 915 L727 905 L781 888 L1235 1455 L1144 1418 L1057 1390 L977 1374 L914 1370 L871 1375 L821 1387 L572 1480 L530 1487 L492 1485 L469 1479 L451 1469 L401 1424 L342 1350 L277 1249 L264 1244 L218 1246 L209 1257 L211 1271 L302 1424 L373 1523 L415 1568 L455 1599 L499 1619 L546 1629 L606 1629 L664 1618 L729 1592 L899 1514 L941 1503 L986 1499 L1079 1509 L1174 1532 L1285 1572 L1332 1595 L1390 1628 L1398 1629 L1406 1626 L1439 1580 L1441 1569 L1438 1561 L876 855 L944 840 L1007 838 L1065 847 L1161 878 L1174 879 L1190 872 L1201 859 L1204 839 L1197 823 L1181 811 L1109 787 L1057 774 L1013 768 L972 767 L927 771 L883 780 L829 796 L367 215Z";

const HOLES = Array.from({ length: 26 }, (_, i) => -35.5 + 22 * i);
const FRAMES = Array.from({ length: 12 }, (_, i) => -63 + 54 * i);

/** Una tira de película horizontal centrada en y = 256, que después se rota 45°. */
function FilmStrip({ dx }) {
  return (
    <g transform={`translate(${dx} ${dx})`}>
      <g transform="rotate(-45 256 256)">
        <rect x="-4" y="214" width="520" height="84" fill="#141716" />
        {HOLES.map((x) => (
          <g key={x}>
            <rect x={x} y="221" width="11" height="13" rx="2.5" fill="#F7F8F6" />
            <rect x={x} y="278" width="11" height="13" rx="2.5" fill="#F7F8F6" />
          </g>
        ))}
        {FRAMES.map((x) => (
          <rect key={x} x={x} y="240" width="44" height="32" rx="3" fill="#C8EBE3" />
        ))}
      </g>
    </g>
  );
}

export default function Logo({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" className="logo">
      <defs>
        <clipPath id="tvt-logo-clip">
          <rect width="512" height="512" rx="112" />
        </clipPath>
      </defs>
      <g clipPath="url(#tvt-logo-clip)">
        <rect width="512" height="512" fill="var(--teal)" />
        <FilmStrip dx={-132.95} />
        <FilmStrip dx={132.95} />
        <g transform="translate(256 256) scale(0.9) translate(-256 -256)">
          <g transform="translate(114.8 398.6) scale(0.17917)">
            <path transform="scale(1,-1)" fill="var(--logo-z)" d={Z_PATH} />
          </g>
        </g>
      </g>
    </svg>
  );
}
