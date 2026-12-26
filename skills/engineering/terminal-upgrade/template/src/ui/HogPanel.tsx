/**
 * The memory hogs at the bottom of the deck. With rows to spare it is a card like the
 * service cards: the title and total set into the top rule, one row per hog with its
 * scope colour, an orphan badge, a memory bar scaled to the largest hog, a hint for
 * what to do, and Stop, Restart and Clear cache buttons. Without the rows it is one strip line.
 * Geometry comes from hogPlan.ts, which the mouse hit test reads too.
 */
import { memo } from 'react';
import { Box, Text } from 'ink';
import type { Hog, HogScope } from '../types.ts';
import { box } from './glyphs.ts';
import { GradientCapsuleBar, semanticPalette } from './ProgressBar.tsx';
import { labelOn, useTone, type Tone } from './theme.ts';
import { cellWidth, formatAge, formatMb, padEnd, padStart } from './format.ts';
import {
  BAR_W,
  CLEAR_LABEL,
  IDLE_BADGE,
  ORPHAN_BADGE,
  RESTART_LABEL,
  STRIP_KEY,
  STRIP_LEAD,
  STRIP_SEP,
  STRIP_WORD,
  formatCpu,
  planHogStrip,
  type HogPanelPlan,
  type HogRowPlan,
} from './hogPlan.ts';

/** One colour per scope, adapted to the active theme style and Spectrum hues. */
export function scopeColor(tone: Tone, scope: HogScope): string {
  const pal = semanticPalette(tone);
  if (scope === 'run') return pal.done;
  if (scope === 'platform') return pal.amber;
  if (scope === 'agent') return tone.hues?.[3] ?? pal.violet;
  return tone.hues?.[1] ?? pal.active;
}

export interface HogPanelProps {
  plan: HogPanelPlan;
  width: number;
  rows: number;
  focused: boolean;
  selectedPid?: number;
}

export const HogPanel = memo(function HogPanel({ plan, width, rows, focused, selectedPid }: HogPanelProps) {
  const tone = useTone();
  if (rows < 1) return null;
  const maxMemMb = plan.rows.reduce((max, r) => Math.max(max, r.hog.memMb), 0);
  const [label, ...rest] = plan.rule.title.split(' · ');
  const armed = plan.rule.right.endsWith('? ]');
  return (
    <Box flexDirection="column" width={width} height={rows} overflow="hidden">
      <Text wrap="truncate">
        <Text color={tone.line}>{box.tl} </Text>
        <Text color={focused ? tone.accent : tone.activity} bold>
          {label}
        </Text>
        {rest.length > 0 ? <Text color={armed ? tone.error : tone.muted}>{` · ${rest.join(' · ')}`}</Text> : null}
        <Text color={tone.line}> {box.h.repeat(plan.rule.fill)}</Text>
        {plan.rule.right ? (
          <>
            <Text color={tone.line}> </Text>
            {armed ? (
              <Text backgroundColor={tone.error} color={labelOn(tone.error)} bold>
                {plan.rule.right}
              </Text>
            ) : (
              <Text color={tone.error} bold>
                {plan.rule.right}
              </Text>
            )}
            <Text color={tone.line}> </Text>
          </>
        ) : null}
        <Text color={tone.line}>{box.tr}</Text>
      </Text>
      {rows > 1 ? (
        <Box flexDirection="column" width={width} height={rows - 1} borderStyle="round" borderTop={false} borderColor={tone.line} paddingX={1} overflow="hidden">
          {plan.rows.map((row, i) => (
            <Box key={row.hog.pid} flexDirection="column">
              {plan.ruled && i > 0 ? (
                <Text wrap="truncate" color={tone.line}>
                  {'┈'.repeat(Math.max(0, width - 4))}
                </Text>
              ) : null}
              <HogLine row={row} plan={plan} maxMemMb={maxMemMb} selected={focused && row.hog.pid === selectedPid} />
            </Box>
          ))}
        </Box>
      ) : null}
    </Box>
  );
});

function HogLine({ row, plan, maxMemMb, selected }: { row: HogRowPlan; plan: HogPanelPlan; maxMemMb: number; selected: boolean }) {
  const tone = useTone();
  const pal = semanticPalette(tone);
  const { hog, label } = row;
  const { cols } = plan;
  const hue = scopeColor(tone, hog.scope);
  const pct = maxMemMb > 0 ? (hog.memMb / maxMemMb) * 100 : 0;
  return (
    <Text wrap="truncate">
      <Text color={hue}>{selected ? '› ' : '● '}</Text>
      <Text color={hue} bold={selected}>
        {padEnd(label, cols.nameW)}
      </Text>
      <Text> </Text>
      {cols.badge ? (
        <>
          {hog.orphan ? (
            <Text backgroundColor={tone.error} color={labelOn(tone.error)} bold>
              {ORPHAN_BADGE}
            </Text>
          ) : hog.stale ? (
            <Text backgroundColor={tone.activity} color={labelOn(tone.activity)} bold>
              {IDLE_BADGE}
            </Text>
          ) : (
            <Text>{' '.repeat(cellWidth(ORPHAN_BADGE))}</Text>
          )}
          <Text> </Text>
        </>
      ) : null}
      {cols.bar ? (
        <>
          <GradientCapsuleBar percent={pct} width={BAR_W} failed={hog.orphan || hog.cpu >= 150} />
          <Text> </Text>
        </>
      ) : null}
      <Text color={tone.text} bold>
        {padStart(formatMb(hog.memMb), 7)}
      </Text>
      {cols.cpu ? <Text color={hog.cpu >= 150 ? tone.error : hog.cpu >= 80 ? pal.amber : tone.muted} bold={hog.cpu >= 150}>{padStart(formatCpu(hog.cpu), 6)}</Text> : null}
      {cols.age ? <Text color={tone.muted}>{padStart(formatAge(hog.ageSec), 8)}</Text> : null}
      <Text>{'  '}</Text>
      <Text color={row.confirming ? tone.error : tone.muted}>{padEnd(row.hint, cols.hintW)}</Text>
      <Text> </Text>
      {cols.clear ? (
        <>
          {row.clearX !== undefined ? (
            <Text color={pal.pills.cached.fg} backgroundColor={pal.pills.cached.bg} bold>
              {CLEAR_LABEL}
            </Text>
          ) : (
            <Text>{' '.repeat(cellWidth(CLEAR_LABEL))}</Text>
          )}
          <Text> </Text>
        </>
      ) : null}
      {cols.restart ? (
        <>
          {row.restartX !== undefined ? (
            <Text color={pal.pills.active.fg} backgroundColor={pal.pills.active.bg} bold>
              {RESTART_LABEL}
            </Text>
          ) : (
            <Text>{' '.repeat(cellWidth(RESTART_LABEL))}</Text>
          )}
          <Text> </Text>
        </>
      ) : null}
      {row.stopX === undefined ? null : row.confirming ? (
        <Text backgroundColor={tone.error} color={labelOn(tone.error)} bold>
          {row.stopLabel}
        </Text>
      ) : (
        <Text color={pal.pills.error.fg} backgroundColor={pal.pills.error.bg} bold>
          {row.stopLabel}
        </Text>
      )}
    </Text>
  );
}

/** `hogs  Brave Browser 3.4 GB · vitest orphan 1.7 GB          m list`, exactly one row. */
export const HogStrip = memo(function HogStrip({ hogs, width }: { hogs: readonly Hog[]; width: number }) {
  const tone = useTone();
  const plan = planHogStrip(hogs, width);
  const used =
    (plan.lead ? cellWidth(STRIP_LEAD) : 0) +
    plan.items.reduce((sum, item, i) => sum + (i > 0 ? STRIP_SEP.length : 0) + cellWidth(item.name) + (item.hog.orphan ? 7 : item.hog.stale ? 5 : 0) + 1 + cellWidth(item.mem), 0);
  const tail = cellWidth(STRIP_KEY + STRIP_WORD);
  const gap = plan.key ? Math.max(0, width - used - tail) : 0;
  return (
    <Box width={width} height={1} overflow="hidden">
      <Text wrap="truncate">
        {plan.lead ? <Text color={tone.activity} bold>{STRIP_LEAD}</Text> : null}
        {plan.items.map((item, i) => (
          <Text key={item.hog.pid}>
            {i > 0 ? <Text color={tone.line}>{STRIP_SEP}</Text> : null}
            <Text color={scopeColor(tone, item.hog.scope)}>{item.name}</Text>
            {item.hog.orphan ? <Text color={tone.error} bold>{' orphan'}</Text> : item.hog.stale ? <Text color={tone.activity} bold>{' idle'}</Text> : null}
            <Text color={tone.text}> {item.mem}</Text>
          </Text>
        ))}
        {plan.key ? (
          <>
            <Text>{' '.repeat(gap)}</Text>
            <Text color={tone.text}>{STRIP_KEY}</Text>
            <Text color={tone.muted}>{STRIP_WORD}</Text>
          </>
        ) : null}
      </Text>
    </Box>
  );
});
