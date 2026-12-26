/**
 * Renders one line in the LogPane with structure, soft-tinted badges, semantic colour
 * and sleek progress bars across all 8 visual themes.
 */
import { Text } from 'ink';
import { cellWidth, padEnd, truncateEnd } from './format.ts';
import { brailleFraction, classifyLogLine, durationPulse, formatTarget, type ParsedLogLine, type TargetParts } from './logParse.ts';
import { SleekBar, semanticPalette, type PillColors, type SleekBarState } from './ProgressBar.tsx';
import { useTone, type Tone } from './theme.ts';

export { brailleFraction, classifyLogLine, formatTarget, type ParsedLogLine, type TargetParts };

const KIND_BADGE: Record<string, string> = {
  image: 'IMG',
  container: 'CTR',
  network: 'NET',
  volume: 'VOL',
  service: 'SVC',
  build: 'BLD',
};

function kindPill(resourceKind: string, tone: Tone): PillColors {
  const { pills } = semanticPalette(tone);
  switch (resourceKind.toLowerCase()) {
    case 'image':
      return pills.image;
    case 'container':
      return pills.container;
    case 'network':
      return pills.network;
    case 'volume':
      return pills.volume;
    default:
      return pills.service;
  }
}

function statusPill(state: SleekBarState, tone: Tone): PillColors {
  const { pills } = semanticPalette(tone);
  switch (state) {
    case 'done':
      return pills.done;
    case 'error':
      return pills.error;
    case 'extracting':
      return pills.extracting;
    case 'waiting':
      return pills.waiting;
    default:
      return pills.active;
  }
}

export interface LogLineProps {
  line: string;
  columns: number;
  serviceId: string;
  link?: (serviceId: string, text: string) => string;
  /** True when this line is the newest live line in a running service. */
  active?: boolean;
  /** True when this line is the newest line of a failed/crashed service. */
  failed?: boolean;
}

export function LogLine({ line, columns, serviceId, link, active = true, failed = false }: LogLineProps) {
  const tone = useTone();
  const pal = semanticPalette(tone);
  const inner = Math.max(1, columns - 1);
  const parsed = classifyLogLine(line);

  if (parsed.kind === 'compose-header') {
    const frac = parsed.total > 0 ? Math.min(1, parsed.done / parsed.total) : 0;
    const pct = Math.round(frac * 100);
    const done = parsed.total > 0 && parsed.done >= parsed.total;
    const hdrPill = done ? pal.pills.done : pal.pills.active;
    const barW = inner >= 62 ? 22 : inner >= 42 ? 12 : 0;
    const countText = `${parsed.done}/${parsed.total}`;
    const pctText = `${String(pct).padStart(3)}%`;
    const durText = parsed.duration ?? '';

    if (pal.style === 'zen') {
      const dot = done ? '●' : '◐';
      return (
        <Text wrap="truncate">
          {'  '}
          <Text color={done ? pal.done : pal.active} bold>
            {dot}
          </Text>
          <Text>{'  '}</Text>
          {barW > 0 ? (
            <>
              <SleekBar fraction={frac} width={barW} state={done ? 'done' : 'active'} />
              <Text>{'  '}</Text>
            </>
          ) : null}
          <Text color={done ? pal.done : pal.active} bold>
            {pctText}
          </Text>
          <Text>{'   '}</Text>
          <Text color={tone.text} bold>
            {`▸ ${parsed.action}`}
          </Text>
          <Text color={tone.muted}>{`  ·  ${countText}`}</Text>
          {durText ? <Text color={tone.muted}>{`  ·  ${durText}`}</Text> : null}
        </Text>
      );
    }

    const railColor = done ? pal.done : pal.rose;
    const leftPill = pal.style === 'cyber' ? ` ◈ ${parsed.action.toUpperCase()} ` : ` ▸ ${parsed.action} `;
    const leadW = (pal.style === 'cyber' ? 2 : 0) + cellWidth(leftPill);
    const used = leadW + 2 + (barW > 0 ? barW + 2 : 0) + cellWidth(countText) + 2 + cellWidth(pctText) + (durText ? cellWidth(durText) + 2 : 0);
    const gap = Math.max(1, inner - used);

    return (
      <Text wrap="truncate">
        {pal.style === 'cyber' ? (
          <Text color={railColor} bold>
            {'┃ '}
          </Text>
        ) : (
          ' '
        )}
        <Text color={hdrPill.fg} backgroundColor={hdrPill.bg} bold>
          {leftPill}
        </Text>
        <Text>{'  '}</Text>
        {barW > 0 ? (
          <>
            <SleekBar fraction={frac} width={barW} state={done ? 'done' : 'active'} />
            <Text>{'  '}</Text>
          </>
        ) : null}
        <Text color={tone.text} bold>
          {countText}
        </Text>
        <Text color={done ? pal.done : pal.active} bold>
          {`  ${pctText}`}
        </Text>
        {durText ? (
          <>
            <Text>{' '.repeat(gap)}</Text>
            <Text color={tone.muted}>{durText}</Text>
          </>
        ) : null}
      </Text>
    );
  }

  if (parsed.kind === 'compose-resource') {
    const kindCode = KIND_BADGE[parsed.resourceKind.toLowerCase()] ?? 'SVC';
    const kPill = kindPill(parsed.resourceKind, tone);
    const sPill = statusPill(parsed.state, tone);
    const glyphChar = parsed.state === 'done' ? '✓' : parsed.state === 'error' ? '✕' : parsed.state === 'waiting' ? '◌' : parsed.glyph;
    const parts = formatTarget(parsed.target);

    let frac: number | undefined;
    if (parsed.state === 'done') frac = 1;
    else if (parsed.braille) {
      const bf = brailleFraction(parsed.braille);
      frac = bf >= 0.99 ? 0.94 : bf;
    }

    if (pal.style === 'zen') {
      const dot = parsed.state === 'done' ? '●' : parsed.state === 'error' ? '✕' : parsed.state === 'waiting' ? '◌' : '◐';
      const barW = inner >= 70 ? 20 : inner >= 50 ? 12 : 0;
      const pctText = frac === undefined ? ' ···' : `${String(Math.round(frac * 100)).padStart(3)}%`;
      const durText = parsed.duration ?? '';
      const statusText = padEnd(truncateEnd(parsed.status, 11), 11);
      const nameW = Math.max(8, Math.min(20, inner - (barW + 30)));
      const shownName = padEnd(truncateEnd(parts.name, nameW), nameW);
      const meta = [parts.prefix.replace(/\/$/, ''), parts.tag.replace(/^:/, ''), durText].filter(Boolean).join(' · ');
      const used = 5 + (barW > 0 ? barW + 2 : 0) + 4 + 3 + nameW + 1 + 11;
      const metaRoom = Math.max(0, inner - used - 2);
      const shownMeta = metaRoom > 4 ? truncateEnd(meta, metaRoom) : '';
      const gap = Math.max(1, inner - used - cellWidth(shownMeta));

      return (
        <Text wrap="truncate">
          {'  '}
          <Text color={sPill.fg} bold>
            {dot}
          </Text>
          <Text>{'  '}</Text>
          {barW > 0 ? (
            <>
              <SleekBar fraction={frac} width={barW} state={parsed.state} pulse={durationPulse(parsed.duration)} />
              <Text>{'  '}</Text>
            </>
          ) : null}
          <Text color={sPill.fg} bold={parsed.state === 'done'}>
            {pctText}
          </Text>
          <Text>{'   '}</Text>
          <Text color={tone.text} bold>
            {shownName}
          </Text>
          <Text> </Text>
          <Text color={sPill.fg}>{statusText}</Text>
          {shownMeta ? (
            <>
              <Text>{' '.repeat(gap)}</Text>
              <Text color={pal.tag}>{shownMeta}</Text>
            </>
          ) : null}
        </Text>
      );
    }

    if (pal.style === 'swiss') {
      const barW = inner >= 74 ? 18 : inner >= 54 ? 10 : 0;
      const verbCol = 10;
      const durCol = parsed.duration ? Math.max(5, cellWidth(parsed.duration)) : 0;
      const rightWidth = (barW > 0 ? barW + 3 : 0) + verbCol + 3 + (durCol > 0 ? durCol + 3 : 0);
      const nameRoom = Math.max(6, inner - 10 - rightWidth);

      let shownPrefix = parts.prefix;
      let shownName = parts.name;
      let shownTag = parts.tag;
      const totalTargetW = () => cellWidth(shownPrefix) + cellWidth(shownName) + cellWidth(shownTag);
      if (totalTargetW() > nameRoom) shownPrefix = '';
      if (totalTargetW() > nameRoom) shownTag = '';
      if (cellWidth(shownName) > nameRoom) shownName = truncateEnd(shownName, nameRoom);
      const padAfterName = Math.max(1, nameRoom - totalTargetW());

      return (
        <Text wrap="truncate">
          {' '}
          <Text color={tone.line}>├─ </Text>
          <Text color={kPill.fg} bold>
            {kindCode}
          </Text>
          <Text>{'  '}</Text>
          {shownPrefix ? <Text color={tone.muted}>{shownPrefix}</Text> : null}
          <Text color={tone.text} bold>
            {shownName}
          </Text>
          {shownTag ? <Text color={pal.tag}>{shownTag}</Text> : null}
          <Text>{' '.repeat(padAfterName)}</Text>
          <Text color={tone.line}>{' │ '}</Text>
          {barW > 0 ? (
            <>
              <SleekBar fraction={frac} width={barW} state={parsed.state} pulse={durationPulse(parsed.duration)} />
              <Text color={tone.line}>{' │ '}</Text>
            </>
          ) : null}
          <Text color={sPill.fg} bold={parsed.state === 'done'}>
            {padEnd(truncateEnd(`${glyphChar} ${parsed.status}`, verbCol), verbCol)}
          </Text>
          {parsed.duration ? (
            <>
              <Text color={tone.line}>{' │ '}</Text>
              <Text color={tone.muted}>{parsed.duration.padStart(durCol)}</Text>
            </>
          ) : null}
        </Text>
      );
    }

    const isCyber = pal.style === 'cyber';
    const badge = isCyber ? kindCode : ` ${kindCode} `;
    const barW = inner >= 74 ? 18 : inner >= 54 ? 10 : 0;
    const rawStatus = isCyber ? parsed.status.toUpperCase() : parsed.status;
    const statusText = truncateEnd(rawStatus, 10);
    const usePillBg = !isCyber && (parsed.state === 'done' || parsed.state === 'error');
    const verbPillText = usePillBg ? ` ${padEnd(statusText, 8)} ` : padEnd(statusText, 10);
    const verbCol = cellWidth(verbPillText);
    const durCol = parsed.duration ? Math.max(5, cellWidth(parsed.duration)) : 0;
    const rightWidth = (barW > 0 ? barW + 2 : 0) + verbCol + (durCol > 0 ? 1 + durCol : 0);
    const leadCells = (isCyber ? 2 : 0) + 2 + cellWidth(badge) + 2;
    const nameRoom = Math.max(6, inner - leadCells - rightWidth - 2);

    let shownPrefix = parts.prefix;
    let shownName = parts.name;
    let shownTag = parts.tag;
    const totalTargetW = () => cellWidth(shownPrefix) + cellWidth(shownName) + cellWidth(shownTag);
    if (totalTargetW() > nameRoom) shownPrefix = '';
    if (totalTargetW() > nameRoom) shownTag = '';
    if (cellWidth(shownName) > nameRoom) shownName = truncateEnd(shownName, nameRoom);
    const padAfterName = Math.max(1, nameRoom - totalTargetW()) + 2;

    return (
      <Text wrap="truncate">
        {isCyber ? (
          <Text color={sPill.fg} bold>
            {'┃ '}
          </Text>
        ) : (
          ' '
        )}
        <Text color={sPill.fg} bold>
          {glyphChar}
        </Text>
        <Text>{' '}</Text>
        <Text color={kPill.fg} backgroundColor={isCyber ? undefined : kPill.bg} bold>
          {badge}
        </Text>
        <Text>{'  '}</Text>
        {shownPrefix ? <Text color={tone.muted}>{shownPrefix}</Text> : null}
        <Text color={tone.text} bold>
          {shownName}
        </Text>
        {shownTag ? <Text color={pal.tag}>{shownTag}</Text> : null}
        <Text>{' '.repeat(padAfterName)}</Text>
        {barW > 0 ? (
          <>
            <SleekBar fraction={frac} width={barW} state={parsed.state} pulse={durationPulse(parsed.duration)} />
            <Text>{'  '}</Text>
          </>
        ) : null}
        <Text color={sPill.fg} backgroundColor={usePillBg ? sPill.bg : undefined} bold={parsed.state !== 'waiting'}>
          {verbPillText}
        </Text>
        {parsed.duration ? <Text color={tone.muted}>{` ${parsed.duration.padStart(durCol)}`}</Text> : null}
      </Text>
    );
  }

  if (parsed.kind === 'docker-layer') {
    const glyphChar = parsed.state === 'done' ? '✓' : parsed.state === 'error' ? '✕' : parsed.state === 'waiting' ? '◌' : '⠋';
    const sPill = statusPill(parsed.state, tone);
    const shortHash = parsed.hash.slice(0, 8);
    const barW = inner >= 58 ? 16 : inner >= 42 ? 8 : 0;
    const detail = parsed.detail ? `  ${parsed.detail}` : '';
    const used = 1 + 2 + shortHash.length + 2 + (barW > 0 ? barW + 2 : 0) + cellWidth(parsed.status);
    const detailRoom = Math.max(0, inner - used);

    return (
      <Text wrap="truncate">
        {' '}
        <Text color={sPill.fg} bold>
          {glyphChar}
        </Text>
        <Text color={pal.tag}>{`  ${shortHash}  `}</Text>
        {barW > 0 ? (
          <>
            <SleekBar fraction={parsed.fraction} width={barW} state={parsed.state} />
            <Text>{'  '}</Text>
          </>
        ) : null}
        <Text color={sPill.fg} bold={parsed.state === 'done'}>
          {parsed.status}
        </Text>
        {detail && detailRoom > 3 ? <Text color={tone.muted}>{truncateEnd(detail, detailRoom)}</Text> : null}
      </Text>
    );
  }

  if (parsed.kind === 'buildkit') {
    const frac = parsed.total > 0 ? Math.min(1, parsed.done / parsed.total) : 0;
    const pct = Math.round(frac * 100);
    const isDone = parsed.total > 0 && parsed.done >= parsed.total;
    const barState: SleekBarState = failed ? 'error' : isDone || !active ? 'done' : 'active';
    const cachedTag = parsed.cached ? ' CACHED ' : '';
    const dur = parsed.duration ?? '';

    if (parsed.action === 'copying') {
      const barW = inner >= 68 ? 18 : inner >= 56 ? 10 : 0;
      const countText = parsed.step;
      const pctText = `${String(pct).padStart(3)}%`;
      const titleRaw = `${parsed.stage}: copying`;
      const leadW = 2 + (parsed.cached ? cellWidth(cachedTag) + 1 : 0);
      const rightW = (barW > 0 ? barW + 2 : 0) + cellWidth(countText) + 2 + cellWidth(pctText) + (dur ? cellWidth(dur) + 2 : 0);
      const titleRoom = Math.max(6, inner - leadW - rightW - 2);
      const title = truncateEnd(titleRaw, titleRoom);
      const gap = Math.max(1, inner - leadW - cellWidth(title) - rightW);

      return (
        <Text wrap="truncate">
          {' '}
          <Text color={barState === 'done' ? pal.done : barState === 'error' ? tone.error : pal.active} bold>
            {barState === 'done' ? '✓ ' : barState === 'error' ? '✕ ' : '▸ '}
          </Text>
          {parsed.cached ? (
            <>
              <Text color={pal.pills.cached.fg} backgroundColor={pal.pills.cached.bg} bold>
                {cachedTag}
              </Text>
              <Text> </Text>
            </>
          ) : null}
          <Text color={tone.text} bold>
            {title}
          </Text>
          <Text>{' '.repeat(gap)}</Text>
          {barW > 0 ? (
            <>
              <SleekBar fraction={frac} width={barW} state={barState} />
              <Text>{'  '}</Text>
            </>
          ) : null}
          <Text color={tone.muted}>{countText}</Text>
          <Text color={barState === 'done' ? pal.done : pal.active} bold>
            {`  ${pctText}`}
          </Text>
          {dur ? <Text color={tone.muted}>{`  ${dur}`}</Text> : null}
        </Text>
      );
    }

    const pill = `[${parsed.stage} ${parsed.step}]`;
    const barW = inner >= 84 ? 12 : 0;
    const leadW = 2 + (parsed.cached ? cellWidth(cachedTag) + 1 : 0) + cellWidth(pill) + 2;
    const rightW = (barW > 0 ? barW + 2 : 0) + (dur ? cellWidth(dur) + 2 : 0);
    const cmdRoom = Math.max(6, inner - leadW - rightW);
    const cmd = truncateEnd(parsed.command, cmdRoom);
    const gap = Math.max(1, inner - leadW - cellWidth(cmd) - rightW);

    return (
      <Text wrap="truncate">
        {' '}
        <Text color={parsed.cached ? pal.teal : barState === 'done' ? pal.done : pal.active}>▸ </Text>
        {parsed.cached ? (
          <>
            <Text color={pal.pills.cached.fg} backgroundColor={pal.pills.cached.bg} bold>
              {cachedTag}
            </Text>
            <Text> </Text>
          </>
        ) : null}
        <Text color={parsed.cached ? tone.muted : pal.active} bold={!parsed.cached}>
          {pill}
        </Text>
        <Text>{'  '}</Text>
        <Text color={parsed.cached ? tone.muted : tone.text}>{cmd}</Text>
        {barW > 0 || dur ? <Text>{' '.repeat(gap)}</Text> : null}
        {barW > 0 ? (
          <>
            <SleekBar fraction={frac} width={barW} state={barState} />
            {dur ? <Text>{'  '}</Text> : null}
          </>
        ) : null}
        {dur ? <Text color={tone.muted}>{dur}</Text> : null}
      </Text>
    );
  }

  if (parsed.kind === 'spinner') {
    const state: SleekBarState = failed ? 'error' : active ? 'active' : 'done';
    const barW = inner >= 60 ? 18 : inner >= 42 ? 10 : 0;
    const leadGlyph = state === 'done' ? '✓ ' : state === 'error' ? '✕ ' : '▸ ';
    const leadColor = state === 'done' ? pal.done : state === 'error' ? tone.error : pal.active;
    const labelRoom = Math.max(6, inner - 2 - (barW > 0 ? barW + 2 : 0));
    const lbl = truncateEnd(parsed.label, labelRoom);
    const gap = Math.max(2, inner - 2 - cellWidth(lbl) - barW);

    return (
      <Text wrap="truncate">
        {' '}
        <Text color={leadColor} bold>
          {leadGlyph}
        </Text>
        <Text color={state === 'done' ? tone.muted : tone.text} bold={state === 'active'}>
          {lbl}
        </Text>
        {barW > 0 ? (
          <>
            <Text>{' '.repeat(gap)}</Text>
            <SleekBar fraction={state === 'done' ? 1 : undefined} width={barW} state={state} pulse={parsed.pulse} />
          </>
        ) : null}
      </Text>
    );
  }

  if (parsed.kind === 'copy-progress') {
    const isDone = parsed.fraction !== undefined && parsed.fraction >= 1;
    const state: SleekBarState = failed ? 'error' : isDone || !active ? 'done' : 'active';
    const barW = inner >= 64 ? 16 : inner >= 44 ? 10 : 0;
    const title = `${parsed.title}:`;
    const pctText = parsed.fraction !== undefined ? `${String(Math.round(parsed.fraction * 100)).padStart(3)}%` : '';
    const rightTail = pctText || parsed.detail;
    const tailRoom = rightTail ? Math.min(22, cellWidth(rightTail)) : 0;
    const shownTail = tailRoom > 0 ? truncateEnd(rightTail, tailRoom) : '';
    const used = 2 + cellWidth(title) + 2 + (barW > 0 ? barW + 2 : 0) + cellWidth(shownTail);
    const detailRoom = pctText && parsed.detail ? Math.max(0, inner - used - 2) : 0;
    const extraDetail = detailRoom > 4 ? truncateEnd(parsed.detail, detailRoom) : '';
    const leadGlyph = state === 'done' ? '✓ ' : state === 'error' ? '✕ ' : '▸ ';
    const leadColor = state === 'done' ? pal.done : state === 'error' ? tone.error : pal.active;

    return (
      <Text wrap="truncate">
        {' '}
        <Text color={leadColor} bold>
          {leadGlyph}
        </Text>
        <Text color={tone.text} bold>
          {title}
        </Text>
        <Text>{'  '}</Text>
        {barW > 0 ? (
          <>
            <SleekBar fraction={state === 'done' ? 1 : parsed.fraction} width={barW} state={state} pulse={parsed.pulse} />
            <Text>{'  '}</Text>
          </>
        ) : null}
        {shownTail ? (
          <Text color={pctText ? (state === 'done' ? pal.done : pal.active) : tone.muted} bold={Boolean(pctText)}>
            {shownTail}
          </Text>
        ) : null}
        {extraDetail ? <Text color={tone.muted}>{`  ${extraDetail}`}</Text> : null}
      </Text>
    );
  }

  if (parsed.kind === 'ascii-progress') {
    const done = parsed.percent >= 100;
    const barW = inner >= 56 ? 18 : inner >= 38 ? 10 : 0;
    const pctText = `${String(parsed.percent).padStart(3)}%`;
    const labelRoom = Math.max(6, inner - 2 - (barW > 0 ? barW + 2 : 0) - 5 - (parsed.tail ? Math.min(20, cellWidth(parsed.tail) + 2) : 0));
    const lbl = truncateEnd(parsed.label || 'progress', labelRoom);

    return (
      <Text wrap="truncate">
        {' '}
        <Text color={done ? pal.done : pal.active} bold>
          {done ? '✓ ' : '▸ '}
        </Text>
        <Text color={tone.text} bold>
          {lbl}
        </Text>
        <Text>{'  '}</Text>
        {barW > 0 ? (
          <>
            <SleekBar fraction={parsed.fraction} width={barW} state={done ? 'done' : 'active'} />
            <Text>{'  '}</Text>
          </>
        ) : null}
        <Text color={done ? pal.done : pal.active} bold>
          {pctText}
        </Text>
        {parsed.tail ? <Text color={tone.muted}>{`  ${truncateEnd(parsed.tail, 20)}`}</Text> : null}
      </Text>
    );
  }

  const color =
    parsed.severity === 'error'
      ? tone.error
      : parsed.severity === 'warn'
        ? tone.activity
        : parsed.severity === 'success'
          ? pal.done
          : parsed.severity === 'header'
            ? tone.accent
            : tone.text;
  const text = truncateEnd(parsed.text.replace(/\t/g, '  '), inner);
  const shown = link ? link(serviceId, text) : text;

  return (
    <Text wrap="truncate">
      {' '}
      <Text color={color} bold={parsed.severity === 'header'}>
        {shown}
      </Text>
    </Text>
  );
}
