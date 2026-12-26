import { useId, useState } from 'preact/hooks';
import { type HistoryFilter, historyList, last7Days, thisWeek, today } from '../core/stats';
import type { AppData } from '../core/types';
import { strings } from '../i18n';
import { formatDayTime, formatLongDay, formatMinutes, formatShortDay } from './format';

const t = strings.history;
const PAGE = 50;

export function HistorySection({ data }: { data: AppData }) {
  const now = Date.now();
  const day = today(data.history, now);
  return (
    <>
      <h2>{t.today}</h2>
      <dl class="totals">
        <div>
          <dt>{t.blocks}</dt>
          <dd data-testid="today-blocks">{day.blocks}</dd>
        </div>
        <div>
          <dt>{t.minutes}</dt>
          <dd data-testid="today-minutes">{formatMinutes(day.minutes)}</dd>
        </div>
      </dl>
      <Chart data={data} now={now} />
      <Week data={data} now={now} />
      <BlockList data={data} />
    </>
  );
}

function Chart({ data, now }: { data: AppData; now: number }) {
  const days = last7Days(data.history, now);
  const most = Math.max(...days.map((d) => d.minutes), 1);
  return (
    <>
      <h2>{t.chart}</h2>
      <ul class="chart" data-testid="chart" aria-label={t.chartLabel}>
        {days.map(({ day, minutes }) => (
          <li key={day.getTime()} data-testid="bar" data-minutes={formatMinutes(minutes)}>
            <span class="visually-hidden">{t.chartBar(formatLongDay(day), formatMinutes(minutes))}</span>
            <span class="bar-space" aria-hidden="true">
              <span class="bar-value">{formatMinutes(minutes)}</span>
              <span class="bar" style={{ height: `${(minutes / most) * 80}%` }} />
            </span>
            <span class="bar-day" aria-hidden="true">
              {formatShortDay(day)}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Week({ data, now }: { data: AppData; now: number }) {
  const days = thisWeek(data.history, now);
  const id = useId();
  return (
    <>
      <h2 id={id}>{t.week}</h2>
      <table aria-labelledby={id}>
        <thead>
          <tr>
            <th scope="col">{t.day}</th>
            <th scope="col">{t.blocks}</th>
            <th scope="col">{t.minutes}</th>
          </tr>
        </thead>
        <tbody>
          {days.map(({ day, blocks, minutes }) => (
            <tr key={day.getTime()}>
              <th scope="row">{formatLongDay(day)}</th>
              <td>{blocks}</td>
              <td>{formatMinutes(minutes)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{t.total}</th>
            <td>{days.reduce((sum, d) => sum + d.blocks, 0)}</td>
            <td>{formatMinutes(days.reduce((sum, d) => sum + d.minutes, 0))}</td>
          </tr>
        </tfoot>
      </table>
    </>
  );
}

function parseFilter(value: string): HistoryFilter {
  if (value === 'all' || value === 'none') return { type: value };
  return { type: 'preset', id: value.slice('preset:'.length) };
}

function BlockList({ data }: { data: AppData }) {
  const [filter, setFilter] = useState('all');
  const [limit, setLimit] = useState(PAGE);
  const id = useId();
  // Every preset that has blocks, also deleted ones, with its latest name.
  const names = new Map(data.history.flatMap((r) => (r.taskId === null ? [] : [[r.taskId, r.taskName ?? '']])));
  const records = historyList(data.history, parseFilter(filter));

  return (
    <>
      <h2>{t.list}</h2>
      <div class="field">
        <label for={id}>{t.filter}</label>
        <select
          id={id}
          value={filter}
          onChange={(event) => {
            setFilter(event.currentTarget.value);
            setLimit(PAGE);
          }}
        >
          <option value="all">{t.allPresets}</option>
          <option value="none">{t.noPreset}</option>
          {[...names].map(([presetId, name]) => (
            <option key={presetId} value={`preset:${presetId}`}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {records.length === 0 && <p class="muted">{t.empty}</p>}
      <ul class="records" data-testid="history-list">
        {records.slice(0, limit).map((r) => (
          <li key={r.id}>
            <span class="wrap">{r.taskName ?? t.noPreset}</span>
            <span class="muted">
              {r.kind === 'shortStart' && `${strings.block.shortStart} · `}
              {formatDayTime(r.startedAt)}
              {' · '}
              {t.duration(formatMinutes(r.actualMs / 60_000), formatMinutes(r.plannedMs / 60_000))}
            </span>
            <span class={`status ${r.status}`}>{t[r.status]}</span>
          </li>
        ))}
      </ul>
      {records.length > limit && (
        <button type="button" onClick={() => setLimit(limit + PAGE)}>
          {t.showMore}
        </button>
      )}
    </>
  );
}
