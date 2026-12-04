'use client';

import { useEffect, useRef, useState } from 'react';
import './delivery-flow.css';

const steps = [
  {
    title: 'Saída da base',
    text: 'O caminhão sai da base em Sorocaba/SP com a rota definida.',
  },
  {
    title: 'Chegada à coleta',
    text: 'O veículo encosta no endereço de coleta informado no orçamento.',
  },
  {
    title: 'Carregamento',
    text: 'A carga é embarcada e acomodada no baú para a viagem.',
  },
  {
    title: 'Em rota',
    text: 'Transporte direto até o destino: local, regional ou interestadual sob consulta.',
  },
  {
    title: 'Chegada ao destino',
    text: 'O caminhão chega ao endereço de entrega e abre o baú.',
  },
  {
    title: 'Entrega concluída',
    text: 'A carga é descarregada no local combinado.',
  },
];

const STEP_AT = [0, 0.15, 0.3, 0.5, 0.7, 0.84];

const labelText: Record<string, string> = {
  base: 'Base Porto Belo · Sorocaba/SP',
  pickup: 'Local de coleta',
  load: 'Carga embarcada no baú',
  route: 'Em rota até o destino',
  dest: 'Endereço de entrega',
  done: 'Entrega concluída',
};

// Fluxo do frete em 3D (Three.js), guiado pelo scroll.
export function DeliveryFlow() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>(
    'loading',
  );

  useEffect(() => {
    const section = sectionRef.current!;
    const stage = stageRef.current!;
    const canvas = canvasRef.current!;
    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    let target = 0;
    const readScroll = () => {
      const rect = section.getBoundingClientRect();
      const total = rect.height - window.innerHeight;
      target = Math.min(1, Math.max(0, -rect.top / (total || 1)));
    };
    let current = -1;
    const onProgress = (p: number) => {
      hudRef.current?.style.setProperty('--p', p.toFixed(3));
      let idx = 0;
      STEP_AT.forEach((s, i) => {
        if (p >= s) idx = i;
      });
      if (idx !== current) {
        current = idx;
        setStep(idx);
      }
    };
    readScroll();
    onProgress(target);
    window.addEventListener('scroll', readScroll, { passive: true });

    let dispose: (() => void) | undefined;
    let cancelled = false;
    let fallbackRaf = 0;
    const fail = () => {
      if (cancelled) return;
      setStatus('fallback');
      const loop = () => {
        onProgress(target);
        fallbackRaf = requestAnimationFrame(loop);
      };
      loop();
    };
    const start = () => {
      Promise.all([import('three'), import('./deliveryScene')])
        .then(([THREE, mod]) => {
          if (cancelled) return;
          const labels = Object.fromEntries(
            Array.from(
              labelsRef.current!.querySelectorAll<HTMLElement>('[data-label]'),
            ).map((el) => [el.dataset.label!, el]),
          );
          dispose = mod.buildScene(THREE, {
            stage,
            canvas,
            labels,
            getProgress: () => target,
            onProgress,
            reduceMotion,
          });
          setStatus('ready');
        })
        .catch(fail);
    };

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          start();
        }
      },
      { rootMargin: '100% 0px' },
    );
    io.observe(section);

    return () => {
      cancelled = true;
      io.disconnect();
      window.removeEventListener('scroll', readScroll);
      cancelAnimationFrame(fallbackRaf);
      dispose?.();
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      id="como-funciona"
      className="delivery-flow"
      aria-labelledby="delivery-flow-title"
    >
      <div className="delivery-flow__sticky">
        <div className="delivery-flow__copy">
          <p className="delivery-flow__kicker">DA COLETA À ENTREGA</p>
          <h2 id="delivery-flow-title">
            O caminho da sua carga, do endereço de coleta ao destino.
          </h2>
          <ol className="delivery-flow__steps">
            {steps.map((s, i) => (
              <li
                key={s.title}
                className={
                  i === step ? 'is-active' : i < step ? 'is-done' : undefined
                }
              >
                <span>{String(i + 1).padStart(2, '0')}</span>
                <p>
                  <strong>{s.title}</strong>
                  {s.text}
                </p>
              </li>
            ))}
          </ol>
          <p className="delivery-flow__note">
            Ilustração representativa do processo.
          </p>
        </div>

        <div ref={stageRef} className={`delivery-flow__stage is-${status}`}>
          <canvas
            ref={canvasRef}
            className="delivery-flow__canvas"
            aria-hidden="true"
          />
          <div
            ref={labelsRef}
            className="delivery-flow__labels"
            aria-hidden="true"
          >
            {Object.entries(labelText).map(([key, text]) => (
              <span key={key} data-label={key}>
                {text}
              </span>
            ))}
          </div>
          <div ref={hudRef} className="delivery-flow__hud" aria-hidden="true">
            <span>
              ETAPA <b>{String(step + 1).padStart(2, '0')}</b> /{' '}
              {String(steps.length).padStart(2, '0')}
            </span>
            <strong>{steps[step].title}</strong>
            <i>
              <b />
            </i>
          </div>
          <div className="delivery-flow__loading" aria-hidden="true">
            Carregando o percurso…
          </div>
          {status === 'fallback' && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="delivery-flow__fallback"
              src="/frota-completa-porto-belo.png"
              alt="Frota da Porto Belo Transportes"
              loading="lazy"
            />
          )}
        </div>
      </div>
    </section>
  );
}
