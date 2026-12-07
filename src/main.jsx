import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/golos-text';
import '@fontsource/ibm-plex-mono/cyrillic-500.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './style.css';
import { Topics } from './Topics.jsx';
import { Adaptation, Editor, Library, Unavailable } from './Workshop.jsx';
import { Player, Result } from './Player.jsx';
import { Alert, Footer, Header } from './ui.jsx';
import { storageIssue, useStudio } from './store.js';
import { useRanking } from './wikimedia.js';

const getRoute = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);

function App() {
  const [route, setRoute] = useState(getRoute);
  const state = useStudio();
  const ranking = useRanking();
  const [section = 'topics', id] = route;
  const player = section === 'play' || section === 'result';

  useEffect(() => {
    function listen() { setRoute(getRoute()); }
    window.addEventListener('hashchange', listen);
    return () => window.removeEventListener('hashchange', listen);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [section]);

  function go(path, { keepScroll = false } = {}) {
    window.location.hash = path;
    if (!keepScroll && !path.endsWith('/materials')) window.scrollTo(0, 0);
  }

  const quiz = state.quizzes[id];
  const attempt = state.attempts.find(item => item.id === id);
  const navSection = section === 'edit' ? 'library' : section;
  let content;
  switch (section) {
    case 'topics':
      content = <Topics route={route} state={state} ranking={ranking} go={go} />;
      break;
    case 'library':
      content = <Library state={state} route={route} />;
      break;
    case 'adaptation':
      content = <Adaptation state={state} />;
      break;
    case 'edit':
      content = quiz ? <Editor key={quiz.id} quiz={quiz} state={state} /> : <Unavailable>Этот выпуск ещё не создан в редакции.</Unavailable>;
      break;
    case 'play':
      content = quiz ? <Player key={quiz.id} quiz={quiz} state={state} go={go} /> : <Unavailable>Этот выпуск ещё не создан в редакции.</Unavailable>;
      break;
    case 'result':
      content = attempt ? <Result attempt={attempt} /> : <Unavailable>Результат этой игры недоступен в текущем браузере.</Unavailable>;
      break;
    default:
      content = <Unavailable>Такого раздела нет.</Unavailable>;
  }

  return <>
    <a className="skip-link" href="#main-content" onClick={event => {
      event.preventDefault();
      const main = document.getElementById('main-content');
      main?.setAttribute('tabindex', '-1');
      main?.focus();
    }}>К содержанию</a>
    <Header section={navSection} player={player} hasQuizzes={Object.keys(state.quizzes).length > 0} />
    {storageIssue && <div className="container"><Alert>{storageIssue}</Alert></div>}
    {content}
    <Footer />
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
