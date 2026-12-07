import { useEffect, useRef, useState } from 'react';
import { animate } from 'animejs';
import { motion, useReducedMotion } from 'motion/react';

export const number = value => new Intl.NumberFormat('ru-RU').format(value);
export const digit = value => String(value).padStart(2, '0');

export function period(snapshot) {
  if (!snapshot?.start || !snapshot?.end) return 'Нет данных о периоде';
  const date = value => new Date(`${value}T12:00:00Z`);
  const start = date(snapshot.start);
  const end = date(snapshot.end);
  const short = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const full = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return `${short.format(start)} – ${full.format(end).replace(/ г\.$/, '')}`;
}

export function Brand({ href = '#/' }) {
  return <a className="brand" href={href} aria-label="Тираж — на главную">
    <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
    <span>ТИРАЖ<span className="brand-dot">.</span></span>
  </a>;
}

export function Header({ section, player, hasQuizzes }) {
  return <header className={`topbar ${player ? 'topbar--player' : ''}`}>
    <div className="topbar-inner">
      <Brand />
      {player
        ? <a className="top-link" href="#/library">К опросникам</a>
        : <nav className="tabs" aria-label="Разделы редакции">
          <a href="#/" aria-current={section === 'topics' ? 'page' : undefined}>Темы</a>
          <a href="#/library" aria-current={section === 'library' ? 'page' : undefined}>Опросники</a>
          <a href="#/adaptation" aria-current={section === 'adaptation' ? 'page' : undefined}>Адаптация</a>
        </nav>}
      {!player && <span className="top-context"><i className={hasQuizzes ? 'status-dot status-dot--on' : 'status-dot'} /> Редакция</span>}
    </div>
  </header>;
}

export function Stage({ children, className = '' }) {
  const reduced = useReducedMotion();
  return <motion.main id="main-content" className={className}
    initial={reduced ? false : { opacity: 0, y: 7 }}
    animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26, ease: [0.2, 0.65, 0.3, 1] }}>
    {children}
  </motion.main>;
}

export function Media({ image, className = '', reveal = false, decorative = false, eager = false, alt }) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const element = useRef(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (failed || !reveal || reduced || !element.current) return undefined;
    const animation = animate(element.current, {
      clipPath: ['inset(0 100% 0 0)', 'inset(0 0% 0 0)'], duration: 680, ease: 'outExpo',
    });
    return () => animation.revert();
  }, [failed, attempt, reveal, reduced]);

  if (!image) return <div className={`media ${className} media--blank`} />;
  if (failed) {
    return <div className={`media ${className} media--error`} role="group" aria-label="Ошибка загрузки изображения">
      <span>{decorative ? 'Фото недоступно' : 'Не загрузилось изображение.'}</span>
      <button className="text-button" onClick={() => { setFailed(false); setAttempt(value => value + 1); }}>Загрузить снова</button>
    </div>;
  }
  const src = attempt ? `${image.src}${image.src.includes('?') ? '&' : '?'}retry=${attempt}` : image.src;
  return <div className={`media ${className}`}>
    <img ref={element} src={src} alt={decorative ? '' : alt ?? image.alt} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(true)} />
  </div>;
}

export function External({ url, children, className = '' }) {
  return <a className={className} href={url} target="_blank" rel="noopener noreferrer">{children}</a>;
}

export function Alert({ children, retry, retryLabel = 'Повторить' }) {
  return <div className="alert" role="status">
    <span>{children}</span>
    {retry && <button className="text-button" onClick={retry}>{retryLabel}</button>}
  </div>;
}

export function Footer() {
  return <footer className="footer">
    <span><strong>ТИРАЖ.</strong> Фабрика опросников</span>
    <span>Материалы — <External url="https://www.wikimedia.org/">Wikimedia</External></span>
  </footer>;
}
