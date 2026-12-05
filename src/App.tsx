import { useEffect, useState, type TransitionEvent } from 'react';
import {
  ArrowRight,
  Cable,
  CheckCircle2,
  ArrowDown,
  CircleHelp,
  Gift,
  Headphones,
  LockKeyhole,
  LoaderCircle,
  PackageCheck,
  RefreshCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { drawPrize, type DrawResponse, type PrizeKey } from '@/lib/prizeDraw';

type Prize = {
  key: PrizeKey;
  name: string;
  probability: number;
  active: boolean;
  color: string;
  icon: typeof Cable;
  imageUrl: string;
  imageAlt: string;
};

const prizes: Prize[] = [
  { key: 'screen_guard', name: 'Screen Guard', probability: 15, active: true, color: '#ffb4a2', icon: ShieldCheck, imageUrl: 'https://images.pexels.com/photos/8066712/pexels-photo-8066712.png?auto=compress&cs=tinysrgb&h=650&w=940', imageAlt: 'Smartphones arranged on white geometric steps' },
  { key: 'charging_cable_65w', name: '65W Charging Cable', probability: 5, active: true, color: '#9bd6d2', icon: Zap, imageUrl: 'https://images.pexels.com/photos/3921713/pexels-photo-3921713.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', imageAlt: 'USB-C charging cable on a marble surface' },
  { key: 'mobile_holder', name: 'Mobile Holder', probability: 20, active: true, color: '#ffc96b', icon: Smartphone, imageUrl: 'https://images.pexels.com/photos/16003896/pexels-photo-16003896.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', imageAlt: 'Smartphone resting on a desk holder' },
  { key: 'wired_earphones_35mm', name: '3.5mm Wired Earphones', probability: 20, active: true, color: '#a9c7e8', icon: Headphones, imageUrl: 'https://images.pexels.com/photos/1540237/pexels-photo-1540237.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', imageAlt: 'White wired earphones displayed on a green background' },
  { key: 'neckband', name: 'Neckband', probability: 0, active: false, color: '#d8dde3', icon: Headphones, imageUrl: 'https://images.pexels.com/photos/1432236/pexels-photo-1432236.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', imageAlt: 'Black headphones with a visible cord' },
  { key: 'dust_protection_cover', name: 'Dust Protection Cover', probability: 10, active: true, color: '#f4d7a1', icon: PackageCheck, imageUrl: 'https://images.pexels.com/photos/11081352/pexels-photo-11081352.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', imageAlt: 'Hands cleaning a smartphone in an organized workspace' },
  { key: 'earbuds', name: 'Earbuds', probability: 0, active: false, color: '#d8dde3', icon: Headphones, imageUrl: 'https://images.pexels.com/photos/1432236/pexels-photo-1432236.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', imageAlt: 'Black headphones with a visible cord' },
  { key: 'cable_protector', name: 'Cable Protector', probability: 30, active: true, color: '#f38f9e', icon: Cable, imageUrl: 'https://images.pexels.com/photos/37340/promotional-products-promotional-items-promo-gifts-promo-items.jpg?auto=compress&cs=tinysrgb&h=650&w=940', imageAlt: 'Laptop and smartphone connected by a USB cable' },
];

const sectorAngle = 360 / prizes.length;
const activePrizes = prizes.filter((prize) => prize.active);
const totalProbability = activePrizes.reduce((sum, prize) => sum + prize.probability, 0);
const wheelBackground = `conic-gradient(from -22.5deg, ${prizes
  .map((prize, index) => `${prize.color} ${index * sectorAngle}deg ${(index + 1) * sectorAngle}deg`)
  .join(', ')})`;

function App() {
  const [rotation, setRotation] = useState(0);
  const [isDrawing, setIsDrawing] = useState(false);
  const [pendingPrize, setPendingPrize] = useState<DrawResponse | null>(null);
  const [result, setResult] = useState<DrawResponse | null>(null);
  const [isResultOpen, setIsResultOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isResultOpen) return;

    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setIsResultOpen(false);
    };

    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [isResultOpen]);

  const handleDraw = async (): Promise<void> => {
    if (isDrawing) return;

    setError(null);
    setResult(null);
    setIsResultOpen(false);
    setIsDrawing(true);

    try {
      const draw = await drawPrize();
      const prizeIndex = prizes.findIndex((prize) => prize.key === draw.prizeKey);

      if (prizeIndex < 0 || !prizes[prizeIndex].active) {
        throw new Error('The draw returned an unavailable prize.');
      }

      const currentAngle = ((rotation % 360) + 360) % 360;
      const desiredAngle = 360 - prizeIndex * sectorAngle;
      const extraRotation = ((desiredAngle - currentAngle + 360) % 360) + 360 * 6;

      setPendingPrize(draw);
      setRotation(rotation + extraRotation);
    } catch {
      setIsDrawing(false);
      setError('We could not complete the draw. Please try again.');
    }
  };

  const handleWheelTransition = (event: TransitionEvent<HTMLDivElement>): void => {
    if (event.propertyName !== 'transform' || !pendingPrize) return;

    setIsDrawing(false);
    setResult(pendingPrize);
    setIsResultOpen(true);
    setPendingPrize(null);
  };

  const winningPrize = result ? prizes.find((prize) => prize.key === result.prizeKey) : null;
  const WinningIcon = winningPrize?.icon ?? Trophy;

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <nav className="topbar page-width" aria-label="Primary navigation">
        <div className="brand-lockup">
          <div className="brand-mark"><Sparkles size={16} strokeWidth={2.5} /></div>
          <span>prize<span className="brand-accent">drop</span></span>
        </div>
        <div className="topbar-note"><LockKeyhole size={14} /> Server-secured draw</div>
      </nav>

      <section className="hero page-width">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> Your chance to win</div>
          <h1>One spin.<br /><em>Something useful.</em></h1>
          <p className="hero-description">
            Pick up a practical tech essential for your everyday carry. Every result is drawn securely, then the wheel brings it to life.
          </p>
          <div className="hero-proof">
            <div className="proof-icon"><ShieldCheck size={20} /></div>
            <div>
              <strong>Fair by design</strong>
              <span>One backend draw. No guesses on your screen.</span>
            </div>
          </div>
        </div>

        <div className="wheel-stage" aria-label="Prize wheel">
          <div className="wheel-halo" />
          <div className="wheel-pointer" aria-hidden="true"><ArrowDown size={22} strokeWidth={2.5} /></div>
          <div
            className={`prize-wheel${isDrawing ? ' is-spinning' : ''}`}
            onTransitionEnd={handleWheelTransition}
            style={{ transform: `rotate(${rotation}deg)`, background: wheelBackground }}
            role="img"
            aria-label="Prize wheel with eight prize segments"
          >
            <div className="wheel-inner-ring" />
            {prizes.map((prize, index) => {
              const angle = index * sectorAngle;
              return (
                <div
                  className={`wheel-label${prize.active ? '' : ' is-disabled'}`}
                  key={prize.key}
                  style={{ transform: `rotate(${angle}deg) translateY(-132px) rotate(${-angle}deg)` }}
                >
                  <span>{prize.name}</span>
                  <small>{prize.active ? `${prize.probability}%` : 'not in draw'}</small>
                </div>
              );
            })}
            <div className="wheel-center">
              <Gift size={26} strokeWidth={1.8} />
              <span>{isDrawing ? 'drawing' : 'spin'}</span>
            </div>
          </div>
          <div className="wheel-caption"><span /> The pointer marks your prize <span /></div>
        </div>

        <div className="action-panel">
          <div className="action-panel-top">
            <span className="panel-kicker">Ready when you are</span>
            <span className="draw-count"><span className="live-dot" /> Live prize draw</span>
          </div>
          <button className="draw-button" onClick={handleDraw} disabled={isDrawing} type="button">
            {isDrawing ? <LoaderCircle className="spin-icon" size={20} /> : <ArrowRight size={20} />}
            <span>{isDrawing ? 'Waiting for your result' : 'Spin to reveal'}</span>
          </button>
          <p className="button-note"><LockKeyhole size={13} /> The result is selected securely before the wheel moves.</p>
          {error && <p className="error-message" role="alert">{error}</p>}
        </div>
      </section>

      <section className="result-section page-width" aria-live="polite">
        {result && winningPrize ? (
          <div className="result-card">
            <div className="result-icon"><WinningIcon size={25} /></div>
            <div className="result-copy">
              <span className="result-label"><CheckCircle2 size={15} /> Your prize is confirmed</span>
              <h2>{result.prizeName}</h2>
              <p>That was a {result.probability}% chance. Your draw has been recorded securely.</p>
            </div>
            <button className="secondary-button" onClick={handleDraw} disabled={isDrawing} type="button">Spin again <RefreshIcon /></button>
          </div>
        ) : (
          <div className="result-placeholder"><CircleHelp size={18} /><span>Your prize will appear here after the wheel stops.</span></div>
        )}
      </section>

      <section className="odds-section page-width">
        <div className="section-heading">
          <div>
            <span className="eyebrow"><span className="eyebrow-line" /> The odds, clearly</span>
            <h2>Every prize has<br /><em>its own moment.</em></h2>
          </div>
          <div className="total-badge"><strong>{totalProbability}%</strong><span>active odds<br />in the draw</span></div>
        </div>
        <div className="odds-grid">
          {prizes.map((prize) => {
            const PrizeIcon = prize.icon;
            return (
              <div className={`odds-card${prize.active ? '' : ' is-locked'}`} key={prize.key}>
                <div className="odds-icon" style={{ backgroundColor: prize.color }}><PrizeIcon size={18} /></div>
                <div className="odds-name"><strong>{prize.name}</strong><span>{prize.active ? 'Eligible prize' : 'Permanently excluded'}</span></div>
                <strong className="odds-value">{prize.probability}%</strong>
              </div>
            );
          })}
        </div>
      </section>

      {isResultOpen && result && winningPrize && (
        <div className="prize-modal-backdrop" role="presentation" onClick={() => setIsResultOpen(false)}>
          <div className="prize-modal" role="dialog" aria-modal="true" aria-labelledby="prize-dialog-title" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" type="button" aria-label="Close prize reveal" onClick={() => setIsResultOpen(false)}><X size={18} /></button>
            <div className="modal-image-wrap">
              <img src={winningPrize.imageUrl} alt={winningPrize.imageAlt} className="modal-image" />
              <span className="modal-confetti modal-confetti-one" />
              <span className="modal-confetti modal-confetti-two" />
              <span className="modal-confetti modal-confetti-three" />
            </div>
            <div className="modal-content">
              <span className="result-label"><CheckCircle2 size={15} /> Prize unlocked</span>
              <h2 id="prize-dialog-title">{result.prizeName}</h2>
              <p>You landed on a {result.probability}% chance. Your result is confirmed and recorded.</p>
              <button className="modal-action" type="button" onClick={() => setIsResultOpen(false)}>Keep my prize <CheckCircle2 size={17} /></button>
            </div>
          </div>
        </div>
      )}

      <footer className="footer page-width">
        <span>prize<span className="brand-accent">drop</span> / practical tech, perfectly timed</span>
        <span><PackageCheck size={15} /> Built for a fair reveal</span>
      </footer>
    </main>
  );
}

function RefreshIcon() {
  return <RefreshCcw size={16} />;
}

export default App;
