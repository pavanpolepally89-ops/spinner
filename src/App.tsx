import { useEffect, useRef, useState, type FormEvent, type TransitionEvent } from 'react';
import {
  ArrowRight,
  Cable,
  CheckCircle2,
  ArrowDown,
  CircleHelp,
  Gift,
  Headphones,
  LoaderCircle,
  MapPin,
  PackageCheck,
  Phone,
  RefreshCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { drawPrize, type DrawResponse, type PrizeKey } from '@/lib/prizeDraw';
import {
  checkSpinEligibility,
  cleanupExpiredSpins,
  releaseSpinReservation,
  reserveSpin,
} from '@/lib/spinLimit';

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
  { key: 'screen_guard', name: 'Screen Guard', probability: 15, active: true, color: '#ff5c7a', icon: ShieldCheck, imageUrl: `${import.meta.env.BASE_URL}prizes/screen-guard.jpeg`, imageAlt: 'Phone screen protector shown on a smartphone' },
  { key: 'charging_cable_65w', name: '65W Charging Cable', probability: 5, active: true, color: '#20d4c2', icon: Zap, imageUrl: `${import.meta.env.BASE_URL}prizes/charging-cable.jpeg`, imageAlt: 'Red 65W USB-C fast charging cable' },
  { key: 'mobile_holder', name: 'Mobile Holder', probability: 20, active: true, color: '#ffc928', icon: Smartphone, imageUrl: `${import.meta.env.BASE_URL}prizes/mobile-holder.png`, imageAlt: 'Smartphone displayed on a colorful angled phone stand' },
  { key: 'wired_earphones_35mm', name: '3.5mm Wired Earphones', probability: 20, active: true, color: '#478cff', icon: Headphones, imageUrl: 'https://images.pexels.com/photos/1540237/pexels-photo-1540237.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', imageAlt: 'White wired earphones displayed on a green background' },
  { key: 'neckband', name: 'Neckband', probability: 0, active: false, color: '#995bff', icon: Headphones, imageUrl: `${import.meta.env.BASE_URL}prizes/neckband.jpeg`, imageAlt: 'Wireless neckband headphones' },
  { key: 'dust_protection_cover', name: 'Dust Protection Cover', probability: 10, active: true, color: '#ff8b38', icon: PackageCheck, imageUrl: `${import.meta.env.BASE_URL}prizes/waterproof-phone-pouch.jpeg`, imageAlt: 'Pink waterproof phone protection pouch' },
  { key: 'earbuds', name: 'Earbuds', probability: 0, active: false, color: '#14c8df', icon: Headphones, imageUrl: `${import.meta.env.BASE_URL}prizes/earbuds.jpeg`, imageAlt: 'Wireless earbuds with a charging case' },
  { key: 'cable_protector', name: 'Cable Protector', probability: 30, active: true, color: '#f13f9c', icon: Cable, imageUrl: `${import.meta.env.BASE_URL}prizes/cable-protector.jpeg`, imageAlt: 'Colorful cable protectors for charging cables' },
];

const sectorAngle = 360 / prizes.length;
const wheelBackground = `conic-gradient(from -22.5deg, ${prizes
  .map((prize, index) => `${prize.color} ${index * sectorAngle}deg ${(index + 1) * sectorAngle}deg`)
  .join(', ')})`;

function App() {
  const [rotation, setRotation] = useState(0);
  const [isDrawing, setIsDrawing] = useState(false);
  const [mobileNumber, setMobileNumber] = useState('');
  const [activeMobileNumber, setActiveMobileNumber] = useState<string | null>(null);
  const [mobileError, setMobileError] = useState<string | null>(null);
  const [eligibilityMessage, setEligibilityMessage] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [pendingPrize, setPendingPrize] = useState<DrawResponse | null>(null);
  const [result, setResult] = useState<DrawResponse | null>(null);
  const [isResultOpen, setIsResultOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundError, setSoundError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const drawLockRef = useRef(false);
  const revealLockRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    try {
      cleanupExpiredSpins();
    } catch (spinHistoryError) {
      console.error('Could not clean up expired spin history', spinHistoryError);
      setStorageError('Spin history is unavailable in this browser. Enable local storage and try again.');
    }
  }, []);

  useEffect(() => {
    if (!isResultOpen) return;

    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setIsResultOpen(false);
    };

    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [isResultOpen]);

  useEffect(() => () => {
    const audioContext = audioContextRef.current;
    if (audioContext && audioContext.state !== 'closed') void audioContext.close();
  }, []);

  const toggleSound = (): void => {
    if (soundEnabled) {
      setSoundEnabled(false);
      setSoundError(null);
      return;
    }

    try {
      const audioContext = audioContextRef.current ?? new AudioContext();
      audioContextRef.current = audioContext;
      void audioContext.resume()
        .then(() => {
          setSoundEnabled(true);
          setSoundError(null);
        })
        .catch((audioError: unknown) => {
          console.error('Could not enable prize sounds', audioError);
          setSoundError('Sound effects are unavailable in this browser.');
        });
    } catch (audioError) {
      console.error('Could not enable prize sounds', audioError);
      setSoundError('Sound effects are unavailable in this browser.');
    }
  };

  const playTone = (
    frequency: number,
    duration: number,
    type: OscillatorType,
    delay: number,
    volume: number,
  ): void => {
    const audioContext = audioContextRef.current;
    if (!soundEnabled || !audioContext || audioContext.state !== 'running') return;

    const startAt = audioContext.currentTime + delay;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, startAt);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.02);
  };

  const playWheelStopSound = (): void => {
    playTone(560, 0.09, 'triangle', 0, 0.035);
    playTone(310, 0.2, 'sine', 0.07, 0.035);
  };

  const playPrizeRevealSound = (): void => {
    [523, 659, 784, 1047].forEach((frequency, index) => {
      playTone(frequency, 0.32, 'sine', index * 0.11, index === 3 ? 0.018 : 0.028);
    });
  };

  const handleContinue = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const cleanedNumber = mobileNumber.trim();

    if (!/^\d{10}$/.test(cleanedNumber)) {
      setMobileError('Enter exactly 10 digits to continue.');
      return;
    }

    setMobileError(null);
    setEligibilityMessage(null);
    setStorageError(null);

    try {
      const eligibility = checkSpinEligibility(cleanedNumber);

      if (!eligibility.allowed) {
        setEligibilityMessage('This mobile number has already participated.');
        return;
      }

      setMobileNumber(cleanedNumber);
      setActiveMobileNumber(cleanedNumber);
    } catch (spinHistoryError) {
      console.error('Could not check mobile number spin eligibility', spinHistoryError);
      setStorageError('We could not check this browser’s spin history. Enable local storage and try again.');
    }
  };

  const handleChangeNumber = (): void => {
    setActiveMobileNumber(null);
    setMobileNumber('');
    setMobileError(null);
    setEligibilityMessage(null);
    setStorageError(null);
    setIsResultOpen(false);
    setResult(null);
    setError(null);
  };

  const handleDraw = async (): Promise<void> => {
    if (isDrawing || drawLockRef.current || !activeMobileNumber) return;

    setError(null);
    setEligibilityMessage(null);
    setResult(null);
    setIsResultOpen(false);
    setIsDrawing(true);
    drawLockRef.current = true;
    revealLockRef.current = false;

    let reservation: ReturnType<typeof reserveSpin>;
    try {
      reservation = reserveSpin(activeMobileNumber);
    } catch (spinHistoryError) {
      console.error('Could not reserve this mobile number spin', spinHistoryError);
      setStorageError('We could not save this spin in the browser. Enable local storage and try again.');
      setIsDrawing(false);
      drawLockRef.current = false;
      return;
    }

    if (!reservation.allowed) {
      setEligibilityMessage('This mobile number has already participated.');
      setIsDrawing(false);
      drawLockRef.current = false;
      return;
    }

    const reservedAt = reservation.reservedAt;
    setStorageError(null);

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
      try {
        releaseSpinReservation(activeMobileNumber, reservedAt);
      } catch (spinHistoryError) {
        console.error('Could not release the failed spin reservation', spinHistoryError);
        setStorageError('We could not update this browser’s spin history. Please refresh and try again.');
      }

      setIsDrawing(false);
      drawLockRef.current = false;
      setError('We could not complete the draw. Please try again.');
    }
  };

  const handleWheelTransition = (event: TransitionEvent<HTMLDivElement>): void => {
    if (event.propertyName !== 'transform' || !pendingPrize || !drawLockRef.current || revealLockRef.current) return;

    revealLockRef.current = true;
    try {
      playWheelStopSound();
      playPrizeRevealSound();
    } catch (audioError) {
      console.error('Could not play prize reveal sounds', audioError);
      setSoundEnabled(false);
      setSoundError('Sound effects are unavailable in this browser.');
    }
    setIsDrawing(false);
    drawLockRef.current = false;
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
        {activeMobileNumber ? (
          <div className="member-nav">
            <span className="topbar-note"><span className="live-dot" /> +91 ******{activeMobileNumber.slice(-4)}</span>
            <button className="change-number-button" type="button" onClick={handleChangeNumber} disabled={isDrawing}>Change</button>
          </div>
        ) : (
          <div className="topbar-note"><span className="live-dot" /> Ready to play</div>
        )}
      </nav>

      {activeMobileNumber ? (
        <>
      <section className="hero page-width">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> Your chance to win</div>
          <h1 className="store-title">Mytrimobiles</h1>
          <StoreContact />
          <p className="hero-description">
            Discover practical mobile accessories and spin to reveal your prize.
          </p>
          <div className="hero-proof">
            <div className="proof-icon"><ShieldCheck size={20} /></div>
            <div>
              <strong>Fair by design</strong>
              <span>Weighted draws shown clearly on screen.</span>
            </div>
          </div>
        </div>

        <div className={`wheel-stage${result ? ' has-winner' : ''}`} aria-label="Prize wheel">
          <div className="wheel-halo" />
          <div className="wheel-pointer" aria-hidden="true"><ArrowDown size={22} strokeWidth={2.5} /></div>
          <div
            className={`prize-wheel${isDrawing ? ' is-spinning' : ''}${result ? ' has-winner' : ''}`}
            onTransitionEnd={handleWheelTransition}
            style={{ transform: `rotate(${rotation}deg)`, background: wheelBackground }}
            role="img"
            aria-label="Prize wheel with eight prize segments"
          >
            <div className="wheel-inner-ring" />
            {result && (
              <div
                className="winner-segment-highlight"
                aria-hidden="true"
                style={{
                  background: `conic-gradient(from ${prizes.findIndex((prize) => prize.key === result.prizeKey) * sectorAngle - 22.5}deg, rgba(255,255,255,.42) 0deg 45deg, transparent 45deg 360deg)`,
                }}
              />
            )}
            {prizes.map((prize, index) => {
              const angle = index * sectorAngle;
              return (
                <div
                  className={`wheel-label${prize.active ? '' : ' is-disabled'}${result?.prizeKey === prize.key ? ' is-winner' : ''}`}
                  key={prize.key}
                  style={{ transform: `rotate(${angle}deg) translateY(calc(-1 * var(--label-radius))) rotate(${-angle}deg)` }}
                >
                  <span>{prize.name}</span>
                  <small>{prize.active ? 'in draw' : 'not in draw'}</small>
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
            <div className="action-panel-controls">
              <span className="draw-count"><span className="live-dot" /> Live prize draw</span>
              <button
                className="sound-toggle"
                type="button"
                aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                aria-pressed={soundEnabled}
                onClick={toggleSound}
              >
                {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                <span>Sound {soundEnabled ? 'On' : 'Off'}</span>
              </button>
            </div>
          </div>
          <button className="draw-button" onClick={handleDraw} disabled={isDrawing} type="button">
            {isDrawing ? <LoaderCircle className="spin-icon" size={20} /> : <ArrowRight size={20} />}
            <span>{isDrawing ? 'Waiting for your result' : 'Spin to reveal'}</span>
          </button>
          <p className="button-note"><Sparkles size={13} /> Your prize is revealed after the wheel stops.</p>
          {error && <p className="error-message" role="alert">{error}</p>}
          {eligibilityMessage && <p className="error-message" role="alert">{eligibilityMessage}</p>}
          {storageError && <p className="error-message" role="alert">{storageError}</p>}
          {soundError && <p className="error-message" role="status">{soundError}</p>}
        </div>
      </section>

      <section className="result-section page-width" aria-live="polite">
        {result && winningPrize ? (
          <div className="result-card">
            <div className="result-icon"><WinningIcon size={25} /></div>
            <div className="result-copy">
              <span className="result-label"><CheckCircle2 size={15} /> Your prize is confirmed</span>
              <h2>{result.prizeName}</h2>
              <p>Your draw is complete.</p>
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
        </div>
        <div className="odds-grid">
          {prizes.map((prize) => {
            const PrizeIcon = prize.icon;
            return (
              <div className={`odds-card${prize.active ? '' : ' is-locked'}`} key={prize.key}>
                <div className="odds-icon" style={{ backgroundColor: prize.color }}><PrizeIcon size={18} /></div>
                <div className="odds-name"><strong>{prize.name}</strong><span>{prize.active ? 'Eligible prize' : 'Permanently excluded'}</span></div>
              </div>
            );
          })}
        </div>
      </section>
        </>
      ) : (
        <section className="phone-gate page-width">
          <div className="phone-gate-card">
            <div className="gate-card-top">
              <div className="gate-icon"><Smartphone size={25} /></div>
              <span className="gate-chip"><span className="live-dot" /> PERSONAL SPIN PASS</span>
            </div>
            <span className="eyebrow"><span className="eyebrow-line" /> Your chance to win</span>
            <h1 className="store-title">Mytrimobiles</h1>
            <StoreContact />
            <p className="gate-description">Enter your mobile number to check your spin eligibility and unlock the wheel.</p>

            <form className="phone-form" noValidate onSubmit={handleContinue}>
              <label htmlFor="mobile-number">Indian mobile number</label>
              <div className={`phone-input${mobileError ? ' has-error' : ''}`}>
                <span className="country-code">+91</span>
                <span className="phone-divider" />
                <input
                  autoComplete="tel-national"
                  id="mobile-number"
                  inputMode="numeric"
                  maxLength={12}
                  onChange={(event) => {
                    const digits = event.currentTarget.value.replace(/\D/g, '');
                    const nationalNumber = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
                    setMobileNumber(nationalNumber.slice(0, 10));
                    setMobileError(null);
                    setEligibilityMessage(null);
                  }}
                  pattern="[0-9]{10}"
                  placeholder="10-digit number"
                  type="tel"
                  value={mobileNumber}
                  aria-describedby={mobileError ? 'mobile-number-error' : undefined}
                  aria-invalid={Boolean(mobileError)}
                  required
                />
                <span className="phone-digit-count">{mobileNumber.length}/10</span>
              </div>
              {mobileError && <p className="field-error" id="mobile-number-error" role="alert">{mobileError}</p>}
              {eligibilityMessage && <p className="field-error" role="alert">{eligibilityMessage}</p>}
              {storageError && <p className="field-error" role="alert">{storageError}</p>}
              <button className="continue-button" type="submit" disabled={Boolean(storageError)}>
                Continue to Spin <ArrowRight size={18} />
              </button>
            </form>

            <div className="gate-assurance">
              <div className="gate-assurance-icon"><ShieldCheck size={19} /></div>
              <div><strong>Just enter your number.</strong><span>No OTP, login, or account required.</span></div>
            </div>
            <p className="privacy-note">Your number stays in this browser’s local storage.</p>
          </div>
        </section>
      )}

      {isResultOpen && result && winningPrize && (
        <div className="prize-modal-backdrop" role="presentation" onClick={() => setIsResultOpen(false)}>
          <div className="celebration-particles" aria-hidden="true">
            {Array.from({ length: 20 }, (_, index) => <span className="celebration-piece" key={index} />)}
          </div>
          <div className="prize-modal prize-reveal-modal" role="dialog" aria-modal="true" aria-labelledby="prize-dialog-title" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" type="button" aria-label="Close prize reveal" onClick={() => setIsResultOpen(false)}><X size={18} /></button>
            <div className="modal-image-wrap">
              <div className="reveal-spotlight" aria-hidden="true" />
              <img src={winningPrize.imageUrl} alt={winningPrize.imageAlt} className="modal-image" />
              <div className="gift-reveal" aria-hidden="true">
                <div className="gift-glow" />
                <div className="gift-box">
                  <span className="gift-box-base" />
                  <span className="gift-box-ribbon" />
                  <span className="gift-box-lid" />
                  <span className="gift-bow-loop gift-bow-left" />
                  <span className="gift-bow-loop gift-bow-right" />
                </div>
              </div>
              <div className="reveal-sparkles" aria-hidden="true">
                {Array.from({ length: 8 }, (_, index) => <span key={index} />)}
              </div>
              <span className="modal-confetti modal-confetti-one" />
              <span className="modal-confetti modal-confetti-two" />
              <span className="modal-confetti modal-confetti-three" />
              <span className="modal-confetti modal-confetti-four" />
              <span className="modal-confetti modal-confetti-five" />
              <span className="modal-confetti modal-confetti-six" />
            </div>
            <div className="modal-content">
              <span className="result-label"><Sparkles size={15} /> Prize unlocked</span>
              <h2 id="prize-dialog-title" className="modal-congratulations">CONGRATULATIONS!</h2>
              <p className="modal-subtitle">You&apos;ve won something special!</p>
              <h3 className="modal-prize-name">{result.prizeName}</h3>
              <p className="modal-confirmation">Your result is confirmed.</p>
              <button className="modal-action" type="button" onClick={() => setIsResultOpen(false)}>Awesome! <CheckCircle2 size={18} /></button>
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

function StoreContact() {
  return (
    <address className="store-details">
      <span><MapPin size={15} /> Choutuppal</span>
      <a href="tel:+919703145044"><Phone size={14} /> +91 9703145044</a>
    </address>
  );
}

export default App;
