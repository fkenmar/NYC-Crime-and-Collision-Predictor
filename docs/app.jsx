// Main dashboard app

const { useState, useEffect, useMemo, useCallback } = React;

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH_LABELS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function formatNum(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "k";
  return Math.round(n).toLocaleString();
}

function parseMetaDate(value) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatMetaDate(value) {
  const parsed = parseMetaDate(value);
  if (!parsed) return "Unknown";
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [0, 1, 2, 3, 4];
const WEEKEND = [5, 6];
const defaultFilters = () => ({
  hour: 17, hourMode: "all", dows: new Set(ALL_DAYS), month: 6, colorBy: "demand",
});

function timeOfDay(hour) {
  return (hour % 12 || 12) + ":00 " + (hour < 12 ? "AM" : "PM");
}

function FilterBar({ filters, setFilters }) {
  const [customDays, setCustomDays] = useState(false);
  const set = (next) => setFilters((previous) => ({ ...previous, ...next }));
  const days = Array.from(filters.dows).sort((a, b) => a - b).join(",");
  const dayPresets = { all: ALL_DAYS, weekdays: WEEKDAYS, weekend: WEEKEND };
  const preset = Object.keys(dayPresets).find((key) => dayPresets[key].join(",") === days);
  function toggleDay(day) {
    setFilters((prev) => {
      const next = new Set(prev.dows);
      if (next.has(day) && next.size > 1) next.delete(day);
      else if (!next.has(day)) next.add(day);
      return { ...prev, dows: next };
    });
  }

  return (
    <section className="scenario" aria-labelledby="scenario-heading">
      <div className="scenario-head">
        <h2 id="scenario-heading">Set the forecast window</h2>
        <button type="button" className="quiet-action" onClick={() => { setFilters(defaultFilters()); setCustomDays(false); }}>Reset filters</button>
      </div>
      <div className="scenario-grid">
        <label>Month<select value={filters.month} onChange={(e) => set({ month: Number(e.target.value) })}>
          {MONTH_LABELS.map((month, index) => <option key={month} value={index + 1}>{month} 2025</option>)}
        </select></label>
        <label>Days to include<select value={customDays ? "custom" : preset || "custom"} onChange={(e) => {
          const value = e.target.value;
          setCustomDays(value === "custom");
          if (dayPresets[value]) set({ dows: new Set(dayPresets[value]) });
        }}>
          <option value="all">All days</option><option value="weekdays">Weekdays</option>
          <option value="weekend">Weekend</option><option value="custom">Choose days</option>
        </select></label>
        <label>Time of day<select value={filters.hourMode === "all" ? "all" : String(filters.hour)} onChange={(e) => {
          const value = e.target.value;
          set(value === "all" ? { hourMode: "all" } : { hourMode: "single", hour: Number(value) });
        }}>
          <option value="all">All hours (average)</option>
          {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{timeOfDay(h)}</option>)}
        </select></label>
        <label>Map colors<select value={filters.colorBy} onChange={(e) => set({ colorBy: e.target.value })}>
          <option value="demand">Demand level</option><option value="count">Estimated incident count</option>
        </select></label>
      </div>
      {(customDays || !preset) && <fieldset className="day-choices"><legend>Days in this forecast</legend>
        {DAY_LABELS.map((day, index) => <label key={day} className="day-choice">
          <input type="checkbox" checked={filters.dows.has(index)} onChange={() => toggleDay(index)} />{day}
        </label>)}
      </fieldset>}
    </section>
  );
}

function ForecastHeader() {
  return <header className="forecast-header">
    <div className="forecast-identity"><span className="forecast-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none"><path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3zM9 4v13m6-10v13" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/></svg>
    </span>Sentinel <span className="header-divider" /> <span>NYC data project</span></div>
    <h1>NYC precinct demand forecast</h1>
    <p>Compare estimated incident demand by precinct, day, and hour. The model uses historical arrest and crash records; this is not a live incident feed.</p>
  </header>;
}

function ForecastStats({ kpis, allHours }) {
  return <dl className="forecast-stats">
    <div><dt>Estimated citywide incidents</dt><dd>{formatNum(kpis.cityTotal)}</dd>
      <span>{allHours ? "Per selected day" : "Per selected hour, averaged across chosen days"}</span></div>
    <div><dt>Highest-demand precinct</dt><dd>#{String(kpis.peakPrecinct).padStart(3, "0")}</dd><span>{kpis.peakBoro || "NYC"}</span></div>
    <div><dt>Busiest hour citywide</dt><dd>{timeOfDay(kpis.peakHour)}</dd><span>Across the selected month and days</span></div>
  </dl>;
}

function PrecinctRanking({ rows, hovered, selected, onHover, onSelect }) {
  const [expanded, setExpanded] = useState(false);
  const peak = rows[0]?.value || 1;
  return <section className="focus-card rank-card" aria-labelledby="rank-title">
    <div className="card-top"><h2 id="rank-title">Highest-demand precincts</h2>
      <p>Select a precinct to see its forecast by day and hour.</p></div>
    <ol className="ranking-list">
      {rows.slice(0, expanded ? 15 : 5).map((row, index) => {
        const name = String(row.precinct).padStart(3, "0");
        return <li key={row.precinct}>
          <button type="button" className="rank-row" aria-pressed={selected === row.precinct}
            data-highlighted={hovered === row.precinct} onClick={() => onSelect(row.precinct)}
            onMouseEnter={() => onHover(row.precinct)} onMouseLeave={() => onHover(null)}>
            <span className="rank-index">{String(index + 1).padStart(2, "0")}</span>
            <span className="rank-info"><strong>Precinct {name}</strong><small>{window.NYPDData.BOROUGH_OF(row.precinct)}</small>
              <span className="rank-track"><span style={{ width: Math.max(4, row.value / peak * 100) + "%", backgroundColor: DEMAND_COLORS[row.demand] }} /></span></span>
            <span className="rank-value">{formatNum(row.value)}<small>est./hr</small></span>
          </button>
        </li>;
      })}
    </ol>
    {rows.length > 5 && <button type="button" className="quiet-action rank-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? "Show top 5" : "Show all 15 precincts"}
    </button>}
  </section>;
}

function summarizeDows(dows) {
  const values = Array.from(dows).sort((a, b) => a - b);
  if (values.length === 7) return "All days";
  if (values.length === 5 && values.every((d, i) => d === i)) return "Weekdays";
  if (values.length === 2 && values[0] === 5 && values[1] === 6) return "Weekend";
  return values.map((d) => DAY_LABELS[d].slice(0, 3)).join(", ");
}

// ---------- Side panel for selected precinct ----------
function PrecinctPanel({ precinct, filters, onClose }) {
  if (!precinct) return null;
  const data = window.NYPDData;
  const grid = useMemo(
    () => data.precinctHeatmap(precinct, filters.month),
    [precinct, filters.month]
  );
  const max = Math.max(...grid.flat(), 1);
  const cluster = data.CLUSTER_OF[precinct];
  const boro = data.BOROUGH_OF(precinct);

  // Current-window stats for this precinct
  const hours = filters.hourMode === "all" ? Array.from({ length: 24 }, (_, i) => i) : [filters.hour];
  const dows = Array.from(filters.dows);
  let sum = 0, n = 0;
  hours.forEach((h) => dows.forEach((d) => { sum += data.predict(precinct, h, d, filters.month); n++; }));
  const avg = n ? sum / n : 0;
  const lvl = data.classify(avg);

  // Peak time for this precinct in this month
  let peak = { v: -1, h: 0, d: 0 };
  for (let d = 0; d < 7; d++)
    for (let h = 0; h < 24; h++) {
      const v = grid[d][h];
      if (v > peak.v) peak = { v, h, d };
    }

  return (
    <div className="fixed inset-0 z-[1000] flex justify-end">
      <button
        type="button"
        onClick={onClose}
        className="absolute inset-0 bg-neutral-950/75 backdrop-blur-sm"
        aria-label="Close precinct details"
      />
      <div className="relative h-full w-full sm:max-w-[28rem] bg-neutral-950 sm:border-l border-white/[0.08] shadow-2xl overflow-y-auto overscroll-y-contain">
        <div className="px-5 pt-4 pb-3 border-b border-white/[0.06] flex items-start justify-between">
          <div>
            <div className="text-[10px] font-mono text-neutral-500 tracking-[0.18em] mb-1">
              PRECINCT DETAIL
            </div>
            <div className="flex items-baseline gap-3">
              <span className="text-[32px] font-light tabular-nums text-neutral-100 tracking-tight leading-none">
                #{String(precinct).padStart(3, "0")}
              </span>
              <span className="text-[12px] text-neutral-400">{boro}</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-neutral-500 hover:text-neutral-200 transition-colors p-1"
            aria-label="Close precinct panel" data-precinct-close
          >
            <svg width="14" height="14" viewBox="0 0 14 14">
              <path d="M2 2 L12 12 M12 2 L2 12" stroke="currentColor" strokeWidth="1.2" />
            </svg>
          </button>
        </div>
        <div className="px-5 py-3 border-b border-white/[0.06]">
          <div className="grid grid-cols-3 gap-2">
            <PanelStat label="Forecast" value={formatNum(avg)} sub="this window" />
            <PanelStat label="Demand" value={lvl} accent={DEMAND_COLORS[lvl]} />
            <PanelStat
              label="Peak"
              value={`${DAY_LABELS[peak.d].slice(0, 3)} ${String(peak.h).padStart(2, "0")}:00`}
              sub={`${formatNum(peak.v)} incidents`}
            />
          </div>
        </div>

        <div className="px-5 py-4 border-b border-white/[0.06] bg-neutral-950">
          <div className="text-[9px] font-mono text-neutral-500 tracking-[0.18em] mb-3">
            HOUR × DAY HEATMAP · {MONTH_LABELS[filters.month - 1].toUpperCase()}
          </div>
          <HeatmapChart grid={grid} max={max} />
        </div>

        <div className="px-5 py-4 border-b border-white/[0.06]">
          <div className="text-[9px] font-mono text-neutral-500 tracking-[0.18em] mb-2">
            CLUSTER MEMBERSHIP · K-MEANS k=4
          </div>
          <div className="flex items-center gap-3 mb-3">
            <ClusterDot c={cluster} large />
            <div>
              <div className="text-[12px] text-neutral-200">
                Cluster {cluster}
              </div>
              <div className="text-[10px] text-neutral-500 font-mono">
                {data.CLUSTER_LABELS[cluster]}
              </div>
            </div>
          </div>
          <div className="flex gap-1">
            {[0, 1, 2, 3].map((c) => (
              <div
                key={c}
                className={`flex-1 h-1 rounded-full ${
                  c === cluster ? "bg-teal-300" : "bg-white/10"
                }`}
              />
            ))}
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-[9px] font-mono text-neutral-500 tracking-[0.18em] mb-2">
            STAFFING RECOMMENDATION
          </div>
          <div className="bg-white/[0.03] border border-white/[0.06] rounded p-3">
            <div className="flex items-baseline justify-between mb-1">
              <span className="text-[11px] text-neutral-400">Suggested officers</span>
              <span className="text-[20px] font-light tabular-nums text-teal-300">
                {Math.max(4, Math.round(avg / 4))}
              </span>
            </div>
            <div className="text-[10px] text-neutral-500 leading-relaxed">
              Based on {lvl.toLowerCase()} demand classification at {Math.round(avg)} predicted incidents · 1 officer per 4 incidents/hr baseline.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PanelStat({ label, value, sub, accent }) {
  return (
    <div>
      <div className="text-[9px] font-mono text-neutral-500 tracking-wider mb-0.5">
        {label}
      </div>
      <div
        className="text-[16px] font-light tabular-nums tracking-tight"
        style={{ color: accent || "#e5e5e5" }}
      >
        {value}
      </div>
      {sub && (
        <div className="text-[9.5px] font-mono text-neutral-500 mt-0.5">{sub}</div>
      )}
    </div>
  );
}

function ClusterDot({ c, large }) {
  const colors = ["#E26D5C", "#D4A24C", "#5EEAD4", "#6B7C8A"];
  const sz = large ? 28 : 10;
  return (
    <div
      className="rounded-full flex items-center justify-center"
      style={{
        width: sz,
        height: sz,
        background: `${colors[c]}25`,
        border: `1px solid ${colors[c]}80`,
      }}
    >
      {large && (
        <span className="text-[11px] font-mono tabular-nums" style={{ color: colors[c] }}>
          C{c}
        </span>
      )}
    </div>
  );
}

// ---------- Card wrapper ----------
function Card({ title, sub, right, children, className = "" }) {
  return (
    <div className={`bg-neutral-950 border border-white/[0.06] rounded-md flex flex-col ${className}`}>
      <div className="flex flex-col gap-2 px-3.5 py-2.5 border-b border-white/[0.04] sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="chart-title">{title}</h3>
          {sub && (
            <div className="text-[12px] text-neutral-400 mt-1">
              {sub}
            </div>
          )}
        </div>
        {right}
      </div>
      <div className="flex-1 min-h-0 p-3.5">{children}</div>
    </div>
  );
}

// ---------- Main Dashboard ----------
function Dashboard() {
  const data = window.NYPDData;
  const meta = data.META || {};

  const [filters, setFilters] = useState(defaultFilters);

  const [hoveredPrecinct, setHoveredPrecinct] = useState(null);
  const [selectedPrecinct, setSelectedPrecinct] = useState(null);
  const [hoveredCell, setHoveredCell] = useState(null);
  const [hoveredMonth, setHoveredMonth] = useState(null);

  useEffect(() => {
    if (selectedPrecinct == null) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const previousFocus = document.activeElement;
    document.querySelector("[data-precinct-close]")?.focus({ preventScroll: true });
    const dismiss = (e) => { if (e.key === "Escape") setSelectedPrecinct(null); };
    window.addEventListener("keydown", dismiss);
    return () => {
      window.removeEventListener("keydown", dismiss);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [selectedPrecinct]);

  // Aggregate for current filter
  const agg = useMemo(() => {
    const hours = filters.hourMode === "all" ? Array.from({ length: 24 }, (_, i) => i) : [filters.hour];
    return data.aggregate(hours, Array.from(filters.dows), filters.month);
  }, [filters]);

  // KPIs
  const kpis = useMemo(() => {
    const arr = Object.entries(agg.byPrecinct).map(([p, v]) => ({
      p: parseInt(p, 10),
      avg: v.avg,
    }));
    arr.sort((a, b) => b.avg - a.avg);
    const peak = arr[0];
    const total = arr.reduce((s, x) => s + x.avg, 0);
    const highCount = arr.filter((x) => data.classify(x.avg) === "High").length;

    // peak hour citywide for this month + current dows
    const dows = Array.from(filters.dows);
    let peakHour = 0, peakHourValue = -1;
    for (let h = 0; h < 24; h++) {
      let s = 0;
      data.PRECINCTS.forEach((p) => {
        dows.forEach((d) => (s += data.predict(p, h, d, filters.month)));
      });
      if (s > peakHourValue) { peakHourValue = s; peakHour = h; }
    }

    return {
      cityTotal: total * (filters.hourMode === "all" ? 24 : 1),
      avg: total / arr.length,
      activePrecincts: arr.length,
      peakPrecinct: peak.p,
      peakBoro: data.BOROUGH_OF(peak.p),
      peakHour,
      peakHourValue: peakHourValue / Array.from(filters.dows).length,
      highCount,
    };
  }, [agg, filters]);

  // Top-15 ranked
  const topRanked = useMemo(() => {
    const arr = Object.entries(agg.byPrecinct).map(([p, v]) => ({
      precinct: parseInt(p, 10),
      value: v.avg,
      demand: data.classify(v.avg),
    }));
    arr.sort((a, b) => b.value - a.value);
    return arr.slice(0, 15);
  }, [agg]);

  // City heatmap
  const cityHeat = useMemo(() => data.cityHeatmap(filters.month), [filters.month]);

  // Donut data
  const donut = useMemo(() => {
    const total = agg.dist.Low + agg.dist.Moderate + agg.dist.High;
    return [
      { label: "High", value: agg.dist.High, color: DEMAND_COLORS.High },
      { label: "Moderate", value: agg.dist.Moderate, color: DEMAND_COLORS.Moderate },
      { label: "Low", value: agg.dist.Low, color: DEMAND_COLORS.Low },
    ];
  }, [agg]);

  // Monthly time-series
  const monthly = useMemo(() => data.monthlySeries(), []);

  // Map values: pass {precinct: {avg}} dict
  const mapValues = useMemo(() => {
    const out = {};
    Object.entries(agg.byPrecinct).forEach(([p, v]) => (out[p] = v.avg));
    return out;
  }, [agg]);

  const windowLabel = MONTH_LABELS[filters.month - 1] + " 2025 · " +
    summarizeDows(filters.dows) + " · " + (filters.hourMode === "all" ? "All hours" : timeOfDay(filters.hour));
  return (
    <div className="forecast-app">
      <ForecastHeader />
      <main className="forecast-main" id="main-content">
        <FilterBar filters={filters} setFilters={setFilters} />
        <ForecastStats kpis={kpis} allHours={filters.hourMode === "all"} />
        <div className="forecast-workspace">
          <section className="focus-card map-card" aria-labelledby="precinct-map-title">
            <div className="card-top">
              <div className="map-heading"><h2 id="precinct-map-title">Precinct forecast map</h2><span aria-live="polite">{windowLabel}</span></div>
              <p>Click or tap a precinct for details, or select one from the ranking.</p>
            </div>
            <div className="forecast-map-frame">
              <PrecinctMap precinctValues={mapValues} colorBy={filters.colorBy}
                hovered={hoveredPrecinct} onHover={setHoveredPrecinct}
                selected={selectedPrecinct} onSelect={setSelectedPrecinct}
                classify={data.classify} />
            </div>
          </section>
          <PrecinctRanking rows={topRanked} hovered={hoveredPrecinct} selected={selectedPrecinct}
            onHover={setHoveredPrecinct} onSelect={setSelectedPrecinct} />
        </div>
        <details className="more-analysis">
          <summary><span><strong>More analysis</strong><small>Demand breakdown, time-of-day patterns, and the monthly trend</small></span></summary>
          <div className="analysis-grid">
            <Card title="Demand breakdown" sub="Share of precincts by demand level">
              <div className="flex items-center justify-center min-h-[11rem]"><DonutChart data={donut} /></div>
            </Card>
            <Card title="Monthly forecast" sub="Estimated citywide incident totals">
              <LineChart data={monthly} currentMonth={hoveredMonth || filters.month}
                onMonthHover={setHoveredMonth} height={145} />
            </Card>
            <Card title="Citywide activity by hour" sub={"Typical week in " + MONTH_LABELS[filters.month - 1]}
              className="heat-card" right={hoveredCell && <span>{DAY_LABELS[hoveredCell.d]} · {timeOfDay(hoveredCell.h)} · {formatNum(hoveredCell.v)} estimated</span>}>
              <div className="overflow-x-auto"><div className="min-w-[40rem]">
                <HeatmapChart grid={cityHeat} onCellHover={setHoveredCell} hoveredCell={hoveredCell} />
              </div></div>
            </Card>
          </div>
        </details>
        <footer className="forecast-footer">
          <div>Historical records from <a href="https://opendata.cityofnewyork.us/" target="_blank" rel="noreferrer">NYC Open Data</a>. Forecasts are model estimates.</div>
          <details><summary>Model details</summary><p>Gradient boosting · 2019–2025 source window · mean absolute error: 3.42 incidents per hour.</p>
            {parseMetaDate(meta.predictionsUpdatedAt) && <p>Predictions last updated {formatMetaDate(meta.predictionsUpdatedAt)}.</p>}
          </details>
        </footer>
        <PrecinctPanel precinct={selectedPrecinct} filters={filters} onClose={() => setSelectedPrecinct(null)} />
      </main>
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<Dashboard />);
