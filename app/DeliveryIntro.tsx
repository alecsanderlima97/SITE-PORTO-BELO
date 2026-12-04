'use client';

import { useState } from 'react';
import './delivery-intro.css';

// Projeção isométrica: x avança para baixo/direita, y para baixo/esquerda, z para cima.
const UNIT = 26;
const COS = UNIT * 0.866;
const SIN = UNIT * 0.5;

type Point = [number, number, number];

function iso([x, y, z]: Point) {
  return `${((x - y) * COS).toFixed(1)},${((x + y) * SIN - z * UNIT).toFixed(1)}`;
}

function poly(points: Point[]) {
  return points.map(iso).join(' ');
}

type BoxColors = { top: string; front: string; side: string };

function IsoBox({
  x,
  y,
  z = 0,
  w,
  d,
  h,
  colors,
}: {
  x: number;
  y: number;
  z?: number;
  w: number;
  d: number;
  h: number;
  colors: BoxColors;
}) {
  const t = z + h;
  return (
    <g>
      <polygon
        fill={colors.top}
        points={poly([
          [x, y, t],
          [x + w, y, t],
          [x + w, y + d, t],
          [x, y + d, t],
        ])}
      />
      <polygon
        fill={colors.front}
        points={poly([
          [x, y + d, z],
          [x + w, y + d, z],
          [x + w, y + d, t],
          [x, y + d, t],
        ])}
      />
      <polygon
        fill={colors.side}
        points={poly([
          [x + w, y, z],
          [x + w, y + d, z],
          [x + w, y + d, t],
          [x + w, y, t],
        ])}
      />
    </g>
  );
}

// Face frontal (plano y fixo) — portas, faixas e detalhes.
function FrontFace({
  x,
  y,
  z,
  w,
  h,
  fill,
}: {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  fill: string;
}) {
  return (
    <polygon
      fill={fill}
      points={poly([
        [x, y, z],
        [x + w, y, z],
        [x + w, y, z + h],
        [x, y, z + h],
      ])}
    />
  );
}

const wall = { top: '#e8eef8', front: '#c3d0e4', side: '#9fb1cc' };
const navy = { top: '#24406e', front: '#14284a', side: '#0d1d38' };
const red = { top: '#ff6b74', front: '#e5303d', side: '#b81f2b' };
const cargo = { top: '#ffffff', front: '#e9eef6', side: '#c9d4e4' };
const parcel = { top: '#e3b77a', front: '#c8955a', side: '#a87842' };

function Package({ x, y, z = 0 }: { x: number; y: number; z?: number }) {
  return (
    <g>
      <IsoBox x={x} y={y} z={z} w={0.7} d={0.7} h={0.6} colors={parcel} />
      <polygon
        fill="#8a5f30"
        points={poly([
          [x + 0.3, y, z + 0.6],
          [x + 0.4, y, z + 0.6],
          [x + 0.4, y + 0.7, z + 0.6],
          [x + 0.3, y + 0.7, z + 0.6],
        ])}
      />
    </g>
  );
}

function Truck() {
  const y = 3.1;
  const d = 1.4;
  return (
    <g>
      {/* sombra */}
      <polygon
        fill="rgb(0 0 0 / 0.28)"
        points={poly([
          [-0.1, y + 0.1, 0],
          [3.6, y + 0.1, 0],
          [3.6, y + d + 0.2, 0],
          [-0.1, y + d + 0.2, 0],
        ])}
      />
      <IsoBox x={0} y={y} z={0.15} w={3.4} d={d} h={0.2} colors={navy} />
      <IsoBox x={0} y={y} z={0.35} w={2.4} d={d} h={1.55} colors={cargo} />
      <FrontFace x={0.15} y={y + d} z={0.75} w={2.1} h={0.22} fill="#e5303d" />
      <FrontFace x={0.15} y={y + d} z={1.02} w={2.1} h={0.1} fill="#14284a" />
      <IsoBox x={2.5} y={y} z={0.35} w={0.9} d={d} h={1.05} colors={red} />
      {/* para-brisa */}
      <polygon
        fill="#9fd3ff"
        points={poly([
          [3.4, y + 0.15, 0.95],
          [3.4, y + d - 0.15, 0.95],
          [3.4, y + d - 0.15, 1.3],
          [3.4, y + 0.15, 1.3],
        ])}
      />
      <FrontFace x={2.6} y={y + d} z={0.9} w={0.45} h={0.35} fill="#9fd3ff" />
      {/* rodas */}
      {[0.55, 1.75, 2.95].map((wx) => {
        const [cx, cy] = iso([wx, y + d, 0.2])
          .split(',')
          .map(Number);
        return (
          <g key={wx}>
            <ellipse cx={cx} cy={cy} rx={8} ry={9} fill="#0a1222" />
            <ellipse cx={cx} cy={cy} rx={3.5} ry={4} fill="#8d9bb3" />
          </g>
        );
      })}
    </g>
  );
}

function Scene() {
  return (
    <svg
      className="delivery-intro__scene"
      viewBox="-150 -100 520 350"
      aria-hidden="true"
    >
      {/* chão */}
      <polygon
        fill="#0d2347"
        points={poly([
          [-10, -1.5, 0],
          [18, -1.5, 0],
          [18, 6.5, 0],
          [-10, 6.5, 0],
        ])}
      />
      {/* estrada */}
      <polygon
        fill="#1a2e52"
        points={poly([
          [-10, 2.7, 0],
          [18, 2.7, 0],
          [18, 4.9, 0],
          [-10, 4.9, 0],
        ])}
      />
      {Array.from({ length: 14 }, (_, i) => -9 + i * 2).map((x) => (
        <polygon
          key={x}
          fill="#f2c94c"
          opacity="0.75"
          points={poly([
            [x, 3.75, 0],
            [x + 0.9, 3.75, 0],
            [x + 0.9, 3.85, 0],
            [x, 3.85, 0],
          ])}
        />
      ))}

      {/* galpão de coleta */}
      <IsoBox x={-0.2} y={-0.2} w={3.4} d={2.4} h={2.1} colors={wall} />
      <IsoBox
        x={-0.3}
        y={-0.3}
        z={2.1}
        w={3.6}
        d={2.6}
        h={0.18}
        colors={navy}
      />
      <FrontFace x={0.95} y={2.2} z={0} w={1.3} h={1.35} fill="#2b3f61" />
      <FrontFace x={0.95} y={2.2} z={0.45} w={1.3} h={0.04} fill="#3d5683" />
      <FrontFace x={0.95} y={2.2} z={0.9} w={1.3} h={0.04} fill="#3d5683" />
      <Package x={-0.05} y={1.45} />
      <Package x={0.25} y={1.45} z={0.6} />

      {/* destino */}
      <IsoBox x={9.6} y={-0.2} w={3} d={2.4} h={1.8} colors={wall} />
      <IsoBox x={9.5} y={-0.3} z={1.8} w={3.2} d={2.6} h={0.18} colors={red} />
      <FrontFace x={10.45} y={2.2} z={0} w={0.9} h={1.2} fill="#2b3f61" />
      <FrontFace x={11.6} y={2.2} z={0.6} w={0.75} h={0.55} fill="#9fd3ff" />

      {/* encomenda: galpão → caminhão */}
      <g className="delivery-intro__pkg-pickup">
        <Package x={1.25} y={2.25} />
      </g>

      {/* encomenda: caminhão → destino */}
      <g className="delivery-intro__pkg-drop">
        <Package x={11.05} y={3.25} z={0.4} />
      </g>

      <g className="delivery-intro__truck">
        <Truck />
      </g>

      {/* confirmação de entrega */}
      <g transform={`translate(${iso([11.4, 2.6, 2.3])})`}>
        <g className="delivery-intro__check">
          <circle r="15" fill="#19b55b" />
          <path
            d="M-6 0 l4 4 l8 -9"
            fill="none"
            stroke="#fff"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </g>
    </svg>
  );
}

// Animação isométrica de apresentação: o caminhão chega à coleta, carrega a
// encomenda e a leva até o destino. Exibida uma vez por sessão; pulada com
// prefers-reduced-motion.
export function DeliveryIntro() {
  const [done, setDone] = useState(false);

  if (done) return null;

  return (
    <>
      <script
        dangerouslySetInnerHTML={{
          __html:
            "try{if(sessionStorage.getItem('pb-intro'))document.documentElement.setAttribute('data-intro-seen','');else sessionStorage.setItem('pb-intro','1')}catch(e){}",
        }}
      />
      <div
        className="delivery-intro"
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget) setDone(true);
        }}
      >
        <img
          src="/porto-belo-logo.svg"
          alt="Porto Belo Transportes"
          className="delivery-intro__logo"
        />
        <Scene />
        <p className="delivery-intro__captions" aria-live="off">
          <span>Chegando ao local de coleta</span>
          <span>Encomenda a bordo, a caminho do destino</span>
          <span>Entregue no destino</span>
        </p>
        <button
          type="button"
          className="delivery-intro__skip"
          onClick={() => setDone(true)}
        >
          Pular apresentação
        </button>
      </div>
    </>
  );
}
