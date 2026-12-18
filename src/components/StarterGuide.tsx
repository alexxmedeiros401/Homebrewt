import { usePageMeta } from '../lib/usePageMeta';
import { guideTitle } from '../../shared/discussions';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

const steps: [string, string, [string, string][]][] = [
  [
    'Choose where people will play',
    'Open Forums and choose Browser, Mobile, Computer or Console. If you’re unsure, try a tiny browser game you can share with a friend.',
    [
      ['Browser games', '/boards?platform=Browser'],
      ['Compare engines', '/boards/setup'],
    ],
  ],
  [
    'Build one thing at a time',
    'Give your AI assistant one small task. Try “I’m using Godot 4. Help me move a square with the arrow keys. Explain each change and how to test it.” Run the scene yourself. Save a working copy before adding the coins or the restart button.',
    [
      ['Godot discussions', '/explore/godot'],
      ['Start with Three.js', '/explore/three'],
      ['AI coding assistants', '/boards/agents'],
    ],
  ],
  [
    'Find an answer before posting',
    'A board is a collection of discussions. A thread is one conversation, and a post is one message in it. A sticky thread stays pinned at the top of its board so rules and guides are easy to find. Latest posts shows recent activity across boards.',
    [
      ['News & rules', '/boards/notice'],
      ['Search the forum', '/search'],
      ['Latest posts', '/'],
    ],
  ],
  [
    'Ask one clear question',
    'Choose one board. Include your engine, platform and the problem in the title. “Godot on Android counts the last coin twice” works well. Say what you expected, what happened and what you tried. Add a short clip or error message. Remove private keys and personal details.',
    [
      ['Draft a question', '/new-thread?type=question'],
      ['Introduce yourself', '/boards/hello'],
    ],
  ],
  [
    'Ask for a playtest',
    'When the loop works, let a friend try it without explaining the controls. Ask where they got stuck. Keep progress in one devlog and reply with the fix so the next developer can learn from it.',
    [
      ['Project devlogs', '/boards/log'],
      ['Find playtesters', '/boards/test'],
      ['Homebrew Arcade', '/explore/arcade'],
    ],
  ],
];
export function StarterGuide() {
  usePageMeta({ title: guideTitle, canonicalPath: '/start' });
  return (
    <div className="brew starter-content mx-auto max-w-3xl px-5 py-8">
      <h1 className="mb-5">{guideTitle}</h1>
      <div className="guidebody">
        <p>
          Welcome to Homebrewt! If you’ve never made a game, try this first. Make a square collect three coins
          in one room. Show a win message, then let the player restart.
        </p>
        {steps.map(([title, copy, links], i) => (
          <section className="guidepart" key={title}>
            <b>{i + 1}</b>
            <div>
              <h3>{title}</h3>
              <p>{copy}</p>
              <div className="guidelinks">
                {links.map(([label, to]) => (
                  <Link key={to} className="btnlink guidejump" to={to}>
                    {label}
                    <ArrowUpRight size={13} />
                  </Link>
                ))}
              </div>
            </div>
          </section>
        ))}
        <p className="guidetip">
          Use <strong>Watch</strong> to follow replies. The bookmark saves a thread for later. Both are in{' '}
          <Link to="/bookmarks" className="lime">
            Bookmarks & watching
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
