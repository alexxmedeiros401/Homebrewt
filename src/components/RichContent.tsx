import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, ChevronRight, Copy, Info, Quote } from 'lucide-react';

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="my-3 rounded-lg border border-[#303444] bg-[#0e1016] overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#262936] bg-[#151822] text-xs text-slate-400">
        <span className="font-mono uppercase tracking-wider text-[11px] text-[#c2f538]">{lang || 'code'}</span>
        <button
          onClick={() => {
            navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
          className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-[#c2f538] cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-[#c2f538]" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-xs sm:text-label leading-relaxed text-slate-200 font-mono">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function SpoilerBlock({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="my-3 rounded-lg border border-[#353949] bg-[#14161d] overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs font-bold uppercase tracking-wide text-[#c2f538] bg-[#1c1f29] hover:bg-[#232734] cursor-pointer"
      >
        {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        Spoiler: {title || 'Click to reveal'}
      </button>
      {open && <div className="p-3.5 border-t border-[#2a2e3c]">{children}</div>}
    </div>
  );
}

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|@[a-zA-Z0-9_-]{3,24}|https?:\/\/[^\s<]+)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={k++} className="font-bold text-white">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={k++} className="italic text-slate-200">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={k++}
          className="rounded bg-[#252834] border border-[#363a4c] px-1.5 py-0.5 text-xs font-mono text-[#d8ff72]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('@')) {
      const uname = token.slice(1);
      parts.push(
        <Link
          key={k++}
          to={`/u/${uname}`}
          className="font-semibold text-[#c2f538] hover:underline"
        >
          {token}
        </Link>,
      );
    } else if (token.startsWith('http')) {
      parts.push(
        <a
          key={k++}
          href={token}
          target="_blank"
          rel="noreferrer"
          className="text-sky-400 hover:underline break-all"
        >
          {token}
        </a>,
      );
    }
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < text.length) parts.push(text.slice(lastIdx));
  return parts;
}

function renderMarkdownBlocks(raw: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const codeRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  const pushText = (chunk: string) => {
    const lines = chunk.split('\n');
    let listItems: string[] = [];
    let isOrdered = false;

    const flushList = () => {
      if (listItems.length === 0) return;
      const Tag = isOrdered ? 'ol' : 'ul';
      nodes.push(
        <Tag
          key={key++}
          className={`${isOrdered ? 'list-decimal' : 'list-disc'} pl-5 my-2.5 space-y-1 text-slate-200 text-sm sm:text-reading leading-relaxed`}
        >
          {listItems.map((li, i) => (
            <li key={i}>{renderInline(li)}</li>
          ))}
        </Tag>,
      );
      listItems = [];
    };

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        flushList();
        continue;
      }
      if (trimmed.startsWith('### ')) {
        flushList();
        nodes.push(
          <h4 key={key++} className="text-base font-bold text-white mt-4 mb-1.5">
            {renderInline(trimmed.slice(4))}
          </h4>,
        );
      } else if (trimmed.startsWith('## ')) {
        flushList();
        nodes.push(
          <h3 key={key++} className="text-lg font-extrabold text-white mt-4 mb-2 pb-1 border-b border-[#2b2e3a]">
            {renderInline(trimmed.slice(3))}
          </h3>,
        );
      } else if (/^[-*]\s+/.test(trimmed)) {
        if (listItems.length > 0 && isOrdered) flushList();
        isOrdered = false;
        listItems.push(trimmed.replace(/^[-*]\s+/, ''));
      } else if (/^\d+\.\s+/.test(trimmed)) {
        if (listItems.length > 0 && !isOrdered) flushList();
        isOrdered = true;
        listItems.push(trimmed.replace(/^\d+\.\s+/, ''));
      } else {
        flushList();
        nodes.push(
          <p key={key++} className="my-2 text-sm sm:text-reading leading-relaxed text-slate-200">
            {renderInline(trimmed)}
          </p>,
        );
      }
    }
    flushList();
  };

  while ((match = codeRegex.exec(raw)) !== null) {
    if (match.index > lastIndex) pushText(raw.slice(lastIndex, match.index));
    nodes.push(<CodeBlock key={key++} lang={match[1]} code={match[2].trimEnd()} />);
    lastIndex = codeRegex.lastIndex;
  }
  if (lastIndex < raw.length) pushText(raw.slice(lastIndex));
  return nodes;
}

export function RichContent({ content }: { content: string }) {
  // Parse BBCode blocks: [QUOTE=user;post=N]...[/QUOTE], [SPOILER=title]...[/SPOILER], [CALLOUT]...[/CALLOUT]
  const blocks: React.ReactNode[] = [];
  const bbRegex = /\[(QUOTE|SPOILER|CALLOUT)(?:=([^\]]+))?\]([\s\S]*?)\[\/\1\]/gi;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = bbRegex.exec(content)) !== null) {
    if (match.index > lastIdx) {
      blocks.push(<div key={key++}>{renderMarkdownBlocks(content.slice(lastIdx, match.index))}</div>);
    }
    const tag = match[1].toUpperCase();
    const attr = match[2] || '';
    const inner = match[3].trim();

    if (tag === 'QUOTE') {
      const [author, postPart] = attr.split(';');
      const postNum = postPart?.replace('post=', '');
      blocks.push(
        <blockquote
          key={key++}
          className="my-3 rounded-lg border-l-[3px] border-[#c2f538] bg-[#13151c] border border-[#292d3a] overflow-hidden"
        >
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1a1d27] text-xs font-semibold text-slate-300 border-b border-[#262a36]">
            <Quote className="w-3.5 h-3.5 text-[#c2f538]" />
            <span>{author ? `${author} said:` : 'Quote'}</span>
            {postNum && <span className="text-slate-500">(#{postNum})</span>}
          </div>
          <div className="px-3.5 py-2.5 text-sm text-slate-300 italic">{renderMarkdownBlocks(inner)}</div>
        </blockquote>,
      );
    } else if (tag === 'SPOILER') {
      blocks.push(
        <SpoilerBlock key={key++} title={attr}>
          {renderMarkdownBlocks(inner)}
        </SpoilerBlock>,
      );
    } else if (tag === 'CALLOUT') {
      blocks.push(
        <div
          key={key++}
          className="my-3 rounded-lg border border-[#c2f538]/35 bg-[#c2f538]/[0.06] px-4 py-3 flex gap-3"
        >
          <Info className="w-5 h-5 text-[#c2f538] shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">{renderMarkdownBlocks(inner)}</div>
        </div>,
      );
    }

    lastIdx = bbRegex.lastIndex;
  }

  if (lastIdx < content.length) {
    blocks.push(<div key={key++}>{renderMarkdownBlocks(content.slice(lastIdx))}</div>);
  }

  return <div className="break-words">{blocks}</div>;
}
