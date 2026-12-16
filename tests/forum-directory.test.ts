import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boardById, byTopic, classify, forumFor, platforms, sections, supportsPlatform, topics } from '../src/lib/directory.ts';

test('the combined forum directory keeps the approved category order and platform scopes', () => {
  assert.deepEqual(sections.map(section => section.title), [
    'AI Coding Tools', 'Game Engines & Tools', 'Game Design', 'Art & Animation', 'Music, Sound & Voice',
    'Distribution & Monetization', 'Programming & Builds', 'Launch & Growth', 'Studio & Publishing',
    'In-Game AI', 'Projects & Playtests', 'Community',
  ]);
  assert.equal(new Set(topics.map(b => b.id)).size, 122);
  assert.equal(topics.flatMap(b => b.topics).length, 742);
  const stores = (platform: string) => topics
    .filter(b => b.section === 'distribution' && supportsPlatform(b, platform)).map(b => b.id);
  assert.deepEqual(stores('Browser'), ['arcade', 'itch', 'money', 'crazygames', 'poki']);
  assert.deepEqual(stores('Mobile'), ['arcade', 'itch', 'apple', 'google', 'money']);
  assert.deepEqual(stores('Computer'), ['arcade', 'steam', 'itch', 'windows', 'money', 'epic', 'gog']);
  assert.deepEqual(stores('Console'), ['xbox', 'switch', 'ps', 'money']);
  assert.equal(boardById('prompt')?.id, 'context');
  assert.equal(boardById('safe')?.id, 'live');
});

test('each board and subject can round-trip from its link to a posted thread', () => {
  for (const b of topics) {
    assert.equal(new Set(b.topics).size, b.topics.length);
    for (const subject of b.topics) {
      const supported = platforms.filter(p => supportsPlatform(b, p, subject));
      assert.ok(supported.length);
      const url = new URL(byTopic(b.id, supported[0], subject), 'https://homebrewt.com');
      assert.equal(url.searchParams.get('subject'), subject);
      assert.equal(url.searchParams.get('platform'), supported[0]);
      const result = classify({
        engine: null, title: 'A question', forum_slug: forumFor(b, ''), tags: [b.name, subject], ai_stack: [],
      });
      assert.equal(result.topic?.id, b.id);
      assert.equal(result.subject, subject);
      assert.deepEqual(result.platforms, supported, b.name + ' / ' + subject);
    }
  }
  const steam = classify({ title: 'Steam wishlists', forum_slug: 'my-ai-game-journey',
    tags: ['Project devlogs'], ai_stack: [], engine: 'Unity' });
  assert.deepEqual(steam.platforms, ['Computer']);
  assert.ok(steam.channels.includes('steam') && steam.channels.includes('unity'));
  assert.deepEqual(classify({ ...steam, title: 'Unity prefabs' }).platforms, platforms);
});
