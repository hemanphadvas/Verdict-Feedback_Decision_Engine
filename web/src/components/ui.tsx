import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { ALERT_RISK_THRESHOLD } from '../../shared/engine';
import { STATUS_LABEL, type Customer, type RequestItem, type Status } from '../types';

export function Logo({ className = 'brand-mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="var(--text)" />
      <path d="M8 9.5h4.2l3.8 10.2 3.8-10.2H24L18 24h-4z" fill="var(--surface)" />
      <rect x="8" y="25.5" width="16" height="2" rx="1" fill="var(--accent)" />
    </svg>
  );
}

export function StatusPill({ status }: { status: Status }) {
  return (
    <span className={`status status-${status}`}>
      <span className="dot" aria-hidden="true" />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function TierChip({ tier }: { tier: number }) {
  return (
    <span className="tier" title={`Tier ${tier} of 10 (1 = largest account)`} aria-label={`Tier ${tier}`}>
      T{tier}
    </span>
  );
}

export function riskClass(risk: number | null): string {
  if (risk === null) return '';
  if (risk >= ALERT_RISK_THRESHOLD) return 'risk-critical';
  if (risk >= 7) return 'risk-high';
  return '';
}

export function RiskValue({ risk }: { risk: number | null }) {
  if (risk === null) return <span className="subtle">–</span>;
  const cls = riskClass(risk);
  return (
    <span className={`risk ${cls}`} aria-label={`Risk ${risk}${cls === 'risk-critical' ? ', critical' : cls === 'risk-high' ? ', high' : ''}`}>
      {cls === 'risk-critical' && <AlertTriangle size={12} aria-hidden="true" />}
      {risk}
    </span>
  );
}

export function SourceBadge({ r }: { r: RequestItem }) {
  return r.source === 'live' ? (
    <span className="badge badge-live" title="Submitted in this session and scored live">
      <span className="dot" aria-hidden="true" /> Live
    </span>
  ) : (
    <span className="badge badge-neutral" title="Synthetic seed data from the committed engine run">
      Synthetic
    </span>
  );
}

export function Empty({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty" role="status">
      <div className="empty-icon" aria-hidden="true">
        {icon}
      </div>
      <h4>{title}</h4>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Banner({ kind = 'info', children }: { kind?: 'info' | 'error' | 'warn'; children: ReactNode }) {
  const Icon = kind === 'error' ? XCircle : kind === 'warn' ? AlertTriangle : Info;
  return (
    <div className={`banner ${kind}`} role={kind === 'error' ? 'alert' : 'note'}>
      <Icon size={15} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

export function SkeletonRows({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton sk-line" style={{ width: `${92 - ((i * 13) % 30)}%` }} />
      ))}
    </div>
  );
}

export function ToastIcon({ kind }: { kind: 'success' | 'error' | 'info' }) {
  if (kind === 'success') return <CheckCircle2 size={16} aria-hidden="true" />;
  if (kind === 'error') return <XCircle size={16} aria-hidden="true" />;
  return <Info size={16} aria-hidden="true" />;
}

export function formatDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}) });
}

export function formatRevenue(n: number | null): string {
  if (n === null || n === undefined) return '–';
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${Math.round(n / 1e6)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${n}`;
}

export function customerById(customers: Customer[], id: string): Customer | undefined {
  return customers.find((c) => c.id === id);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

/**
 * Renders a small, safe subset of Markdown (headings, paragraphs, bullet lists,
 * `code`, **bold**) as React elements. Never uses innerHTML: every piece of
 * text, including uploaded or customer-written text, is rendered as text.
 */
export function SafeMarkdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flushPara = () => {
    if (para.length) blocks.push(<p key={blocks.length}>{inline(para.join(' '))}</p>);
    para = [];
  };
  const flushList = () => {
    if (list.length)
      blocks.push(
        <ul key={blocks.length}>
          {list.map((li, i) => (
            <li key={i}>{inline(li)}</li>
          ))}
        </ul>,
      );
    list = [];
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    const li = line.match(/^\s*[-*]\s+(.*)$/);
    if (h) {
      flushPara();
      flushList();
      const level = h[1]!.length;
      const Tag = (level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3') as 'h1';
      blocks.push(<Tag key={blocks.length}>{inline(h[2]!)}</Tag>);
    } else if (li) {
      flushPara();
      list.push(li[1]!);
    } else if (line.trim() === '') {
      flushPara();
      flushList();
    } else if (list.length && /^\s{2,}\S/.test(raw)) {
      list[list.length - 1] += ` ${line.trim()}`;
    } else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara();
  flushList();
  return <div className="article-body">{blocks}</div>;
}

function inline(s: string): ReactNode {
  const parts = s.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((p, i) => {
    if (p.startsWith('`') && p.endsWith('`') && p.length > 1) return <code key={i}>{p.slice(1, -1)}</code>;
    if (p.startsWith('**') && p.endsWith('**') && p.length > 3) return <strong key={i}>{p.slice(2, -2)}</strong>;
    return <Fragment key={i}>{p}</Fragment>;
  });
}

export function useReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}
