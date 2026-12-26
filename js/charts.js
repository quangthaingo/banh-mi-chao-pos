/**
 * Interactive Analytics Charts — Ốp La Chảo 27 POS
 * Pure SVG/DOM charts (zero external CDN dependencies, instant mobile/tablet render).
 */

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function compactMoney(n) {
  const v = Math.round(Number(n) || 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(v % 1_000_000 === 0 ? 0 : 2).replace('.', ',')}tr`;
  if (v >= 1_000) return `${Math.round(v / 1_000)}k`;
  return String(v);
}

function shortDishName(name) {
  return String(name || '')
    .replace(/^Chảo\s+/i, '')
    .replace(/Bò Sốt Tiêu Đen/i, 'Bò Tiêu')
    .replace(/2 trứng không/i, '2 Trứng')
    .replace(/trứng xúc xích/i, 'Trứng XX')
    .replace(/trứng xíu mại/i, 'Trứng XM');
}

function extractHourVN(iso) {
  if (!iso) return -1;
  const m = String(iso).match(/T(\d{2}):/);
  if (m && String(iso).includes('+07')) return Number(m[1]);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return -1;
  return d.getHours();
}

/* ============================================================================
 * 1. HOURLY PEAK CHART (Today/Yesterday) OR DAILY REV vs COST CHART (7d/All)
 * ========================================================================== */
export function renderTrendChart(container, { range, rangeBills, rangeMarket, formatMoney }) {
  if (!container) return;
  const titleEl = document.getElementById('statTrendTitle');
  const subEl = document.getElementById('statTrendSub');
  const isSingleDay = range === 'today' || range === 'yesterday';

  if (isSingleDay) {
    if (titleEl) titleEl.textContent = 'Biểu đồ khung giờ cao điểm';
    const hourBuckets = {};
    for (let h = 6; h <= 12; h++) hourBuckets[h] = { hour: h, rev: 0, count: 0 };

    (rangeBills || []).forEach((b) => {
      const h = extractHourVN(b.checkInAt || b.createdAt);
      if (h < 0) return;
      if (!hourBuckets[h]) hourBuckets[h] = { hour: h, rev: 0, count: 0 };
      hourBuckets[h].rev += Number(b.total) || 0;
      hourBuckets[h].count += 1;
    });

    const rows = Object.values(hourBuckets).sort((a, b) => a.hour - b.hour);
    const maxRev = Math.max(1, ...rows.map((r) => r.rev));
    const totalOrders = rows.reduce((s, r) => s + r.count, 0);
    const peak = rows.reduce((best, r) => (r.rev > best.rev ? r : best), rows[0]);

    if (subEl) {
      subEl.textContent =
        totalOrders > 0 && peak.rev > 0
          ? `Cao điểm ${String(peak.hour).padStart(2, '0')}h (${peak.count} đơn)`
          : 'Chưa có đơn trong ngày';
    }

    let selectedHour = peak && peak.rev > 0 ? peak.hour : 7;

    const draw = () => {
      const cur = rows.find((r) => r.hour === selectedHour) || rows[0];
      container.innerHTML = `
        <div class="chart-callout">
          <span>Khung <strong>${String(cur.hour).padStart(2, '0')}:00 – ${String(cur.hour + 1).padStart(2, '0')}:00</strong>${cur.hour === peak.hour && peak.rev > 0 ? ' · ★ Cao điểm' : ''}</span>
          <span class="chart-callout-nums"><span>${cur.count} đơn</span><span>·</span><span>${formatMoney(cur.rev)}</span></span>
        </div>
        <div class="vbar-scroll">
          <div class="vbar-grid">
            ${rows
              .map((r) => {
                const pct = r.rev > 0 ? Math.max(8, Math.round((r.rev / maxRev) * 100)) : 0;
                const isPeak = peak.rev > 0 && r.hour === peak.hour;
                const isSel = r.hour === selectedHour;
                return `
                  <button type="button" class="vbar-col ${isPeak ? 'is-peak' : ''} ${isSel ? 'is-selected' : ''} ${r.rev === 0 ? 'is-zero' : ''}" data-trend-hour="${r.hour}" aria-label="Khung ${r.hour} giờ: ${r.count} đơn, ${formatMoney(r.rev)}">
                    <div class="vbar-track">
                      <span class="vbar-val">${r.rev > 0 ? compactMoney(r.rev) : '0'}</span>
                      <div class="vbar-fill" style="height:${pct}%"></div>
                    </div>
                    <span class="vbar-lbl">${String(r.hour).padStart(2, '0')}h</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
        <div class="chart-legend">
          <span class="chart-legend-item"><i class="chart-legend-dot" style="background:#ea580c"></i>Giờ cao điểm</span>
          <span class="chart-legend-item"><i class="chart-legend-dot" style="background:#4263ec"></i>Các khung giờ khác (chạm cột để xem)</span>
        </div>
      `;

      container.querySelectorAll('[data-trend-hour]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedHour = Number(btn.dataset.trendHour);
          container.classList.add('no-chart-anim');
          draw();
        });
      });
    };

    container.classList.remove('no-chart-anim');
    draw();
    return;
  }

  // Multi-day view (7d / all): Daily Revenue vs Cost grouped bar chart
  if (titleEl) titleEl.textContent = 'Biểu đồ Doanh thu & Chi phí theo ngày';
  const byDate = {};
  (rangeBills || []).forEach((b) => {
    if (!b.date) return;
    if (!byDate[b.date]) byDate[b.date] = { date: b.date, rev: 0, cost: 0, count: 0 };
    byDate[b.date].rev += Number(b.total) || 0;
    byDate[b.date].count += 1;
  });
  (rangeMarket || []).forEach((m) => {
    if (!m.date) return;
    if (!byDate[m.date]) byDate[m.date] = { date: m.date, rev: 0, cost: 0, count: 0 };
    byDate[m.date].cost += Number(m.totalCost) || 0;
  });

  const days = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date)).slice(-14);
  if (!days.length) {
    if (subEl) subEl.textContent = 'Chưa có dữ liệu';
    container.innerHTML = `<div class="empty-state" style="padding:20px 8px;"><div class="empty-state-desc">Chưa có dữ liệu doanh thu trong kỳ này.</div></div>`;
    return;
  }

  if (subEl) subEl.textContent = `${days.length} ngày gần nhất`;
  const maxVal = Math.max(1, ...days.flatMap((d) => [d.rev, d.cost]));
  let selectedDate = days[days.length - 1].date;

  const drawDays = () => {
    const cur = days.find((d) => d.date === selectedDate) || days[days.length - 1];
    const diff = cur.rev - cur.cost;
    const shortD = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
    container.innerHTML = `
      <div class="chart-callout">
        <span>Ngày <strong>${shortD(cur.date)}</strong> (${cur.count} đơn)</span>
        <span class="chart-callout-nums">
          <span>DT ${formatMoney(cur.rev)}</span>
          <span>·</span>
          <span style="color:#ea580c;">Chi ${formatMoney(cur.cost)}</span>
          <span>·</span>
          <span style="color:${diff >= 0 ? 'var(--status-done)' : 'var(--danger)'};">${diff >= 0 ? '+' : '-'}${formatMoney(Math.abs(diff))}</span>
        </span>
      </div>
      <div class="vbar-scroll">
        <div class="vbar-grid">
          ${days
            .map((d) => {
              const rH = d.rev > 0 ? Math.max(6, Math.round((d.rev / maxVal) * 100)) : 0;
              const cH = d.cost > 0 ? Math.max(6, Math.round((d.cost / maxVal) * 100)) : 0;
              const isSel = d.date === selectedDate;
              return `
                <button type="button" class="vbar-col ${isSel ? 'is-selected' : ''}" data-trend-date="${d.date}" aria-label="Ngày ${shortD(d.date)}: Doanh thu ${formatMoney(d.rev)}, Chi phí ${formatMoney(d.cost)}">
                  <span class="vbar-val">${compactMoney(d.rev)}</span>
                  <div class="gbar-pair">
                    <div class="gbar-bar rev" style="height:${rH}%" title="Doanh thu: ${formatMoney(d.rev)}"></div>
                    <div class="gbar-bar cost" style="height:${cH}%" title="Chi phí: ${formatMoney(d.cost)}"></div>
                  </div>
                  <span class="vbar-lbl">${shortD(d.date)}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
      <div class="chart-legend">
        <span class="chart-legend-item"><i class="chart-legend-dot" style="background:#4263ec"></i>Doanh thu</span>
        <span class="chart-legend-item"><i class="chart-legend-dot" style="background:#ea580c"></i>Chi phí ngày</span>
      </div>
    `;

    container.querySelectorAll('[data-trend-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDate = btn.dataset.trendDate;
        container.classList.add('no-chart-anim');
        drawDays();
      });
    });
  };

  container.classList.remove('no-chart-anim');
  drawDays();
}

/* ============================================================================
 * 2. MAIN DISHES VERTICAL BAR CHART (Toggle: Số phần <-> Doanh thu)
 * ========================================================================== */
export function renderMainDishBarChart(container, mainList, { mode = 'qty', onModeChange, formatMoney }) {
  if (!container) return;
  const list = [...(mainList || [])];
  if (!list.length) {
    container.innerHTML = `<div class="empty-state" style="padding:20px 8px;"><div class="empty-state-desc">Chưa có dữ liệu món chính.</div></div>`;
    return;
  }

  let curMode = mode === 'rev' ? 'rev' : 'qty';
  let selectedIdx = 0;

  const draw = () => {
    const sorted = [...list].sort((a, b) =>
      curMode === 'rev'
        ? (b.rev - a.rev) || (b.qty - a.qty)
        : (b.qty - a.qty) || (b.rev - a.rev)
    );
    const totalQty = sorted.reduce((s, i) => s + i.qty, 0);
    const totalRev = sorted.reduce((s, i) => s + i.rev, 0);
    const maxVal = Math.max(1, ...sorted.map((i) => (curMode === 'rev' ? i.rev : i.qty)));
    const sel = sorted[selectedIdx] || sorted[0];
    const selPct =
      curMode === 'rev'
        ? totalRev ? Math.round((sel.rev / totalRev) * 100) : 0
        : totalQty ? Math.round((sel.qty / totalQty) * 100) : 0;

    container.innerHTML = `
      <div class="chart-header-row" style="margin-bottom:10px;">
        <div class="chart-callout" style="margin:0;flex:1;">
          <span><strong>#${selectedIdx + 1} ${escapeHtml(sel.name)}</strong></span>
          <span class="chart-callout-nums">
            <span>${sel.qty} phần</span>
            <span>·</span>
            <span>${formatMoney(sel.rev)}</span>
            <span>(${selPct}%)</span>
          </span>
        </div>
        <div class="chart-mode-tabs" role="tablist" aria-label="Chế độ xem biểu đồ món chính">
          <button type="button" class="chart-mode-btn ${curMode === 'qty' ? 'is-active' : ''}" data-dish-mode="qty" role="tab" aria-selected="${curMode === 'qty'}">Số phần</button>
          <button type="button" class="chart-mode-btn ${curMode === 'rev' ? 'is-active' : ''}" data-dish-mode="rev" role="tab" aria-selected="${curMode === 'rev'}">Doanh thu</button>
        </div>
      </div>

      <div class="vbar-scroll">
        <div class="vbar-grid">
          ${sorted
            .map((it, idx) => {
              const val = curMode === 'rev' ? it.rev : it.qty;
              const pct = val > 0 ? Math.max(7, Math.round((val / maxVal) * 100)) : 0;
              const topLabel = val > 0 ? (curMode === 'rev' ? compactMoney(val) : String(val)) : '0';
              return `
                <button type="button" class="vbar-col ${idx === 0 && val > 0 ? 'is-top1' : ''} ${idx === selectedIdx ? 'is-selected' : ''} ${val === 0 ? 'is-zero' : ''}" data-dish-idx="${idx}" aria-label="${escapeHtml(it.name)}: ${it.qty} phần, ${formatMoney(it.rev)}">
                  <div class="vbar-track">
                    <span class="vbar-val">${topLabel}</span>
                    <div class="vbar-fill" style="height:${pct}%"></div>
                  </div>
                  <span class="vbar-lbl" title="${escapeHtml(it.name)}">${escapeHtml(shortDishName(it.name))}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    `;

    container.querySelectorAll('[data-dish-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        curMode = btn.dataset.dishMode;
        selectedIdx = 0;
        if (onModeChange) onModeChange(curMode);
        container.classList.remove('no-chart-anim');
        draw();
      });
    });

    container.querySelectorAll('[data-dish-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedIdx = Number(btn.dataset.dishIdx) || 0;
        container.classList.add('no-chart-anim');
        draw();
      });
    });
  };

  container.classList.remove('no-chart-anim');
  draw();
}

/* ============================================================================
 * 3. ADD-ONS & DRINKS HORIZONTAL RANKED BAR CHART (Group 0-qty items cleanly)
 * ========================================================================== */
export function renderAddonChart(container, addonList, { formatMoney }) {
  if (!container) return;
  const sold = (addonList || []).filter((i) => i.qty > 0);
  const zeroItems = (addonList || []).filter((i) => i.qty <= 0);
  const maxQ = Math.max(1, ...sold.map((i) => i.qty));

  const barsHtml = sold.length
    ? `<div class="hbar-list">
        ${sold
          .map((it, idx) => {
            const w = Math.max(8, Math.round((it.qty / maxQ) * 100));
            const isDrink = it.category === 'drink';
            const cls = isDrink ? 'drink' : 'addon';
            return `
              <div class="hbar-row">
                <div class="hbar-top">
                  <span class="hbar-name">
                    <span style="font-size:0.74rem;font-weight:800;color:var(--text-tertiary);min-width:20px;">#${idx + 1}</span>
                    <span>${escapeHtml(it.name)}</span>
                    <span class="hbar-tag ${cls}">${isDrink ? 'Nước' : 'Gọi thêm'}</span>
                  </span>
                  <span class="hbar-nums">
                    <span class="hbar-qty">${it.qty} phần</span>
                    <span class="hbar-rev">${formatMoney(it.rev)}</span>
                  </span>
                </div>
                <div class="hbar-track"><div class="hbar-fill ${cls}" style="width:${w}%"></div></div>
              </div>
            `;
          })
          .join('')}
      </div>`
    : `<div class="empty-state" style="padding:18px 8px;"><div class="empty-state-desc">Chưa bán món gọi thêm hoặc nước uống nào trong kỳ.</div></div>`;

  const zeroHtml = zeroItems.length
    ? `<div class="hbar-zero-group"><strong>Chưa bán (${zeroItems.length}):</strong> ${zeroItems.map((z) => escapeHtml(z.name)).join(' · ')}</div>`
    : '';

  container.innerHTML = `
    ${barsHtml}
    ${zeroHtml}
    <div class="chart-legend">
      <span class="chart-legend-item"><i class="chart-legend-dot" style="background:#f59e0b"></i>Món gọi thêm</span>
      <span class="chart-legend-item"><i class="chart-legend-dot" style="background:#0284c7"></i>Nước uống</span>
    </div>
  `;
}

/* ============================================================================
 * 4. EGG DONENESS DONUT CHART + PERIOD SUMMARY
 * ========================================================================== */
export function renderEggDonutChart(container, { eggOpla, eggChin, marketCost, formatMoney }) {
  if (!container) return;
  const total = eggOpla + eggChin;
  const oplaPct = total ? Math.round((eggOpla / total) * 100) : 0;
  const chinPct = total ? 100 - oplaPct : 0;

  const r = 52;
  const C = 2 * Math.PI * r;
  const oplaLen = total ? (eggOpla / total) * C : 0;
  const chinLen = total ? (eggChin / total) * C : 0;

  container.innerHTML = `
    <div class="egg-donut-wrap">
      <div class="egg-donut-box">
        <svg class="egg-donut-svg" viewBox="0 0 132 132" aria-label="Biểu đồ tỉ lệ độ chín trứng">
          <circle cx="66" cy="66" r="${r}" fill="none" stroke="var(--bg-subtle)" stroke-width="18" />
          ${
            total > 0
              ? `
                <circle cx="66" cy="66" r="${r}" fill="none" stroke="#4263ec" stroke-width="18"
                  stroke-dasharray="${chinLen} ${C}" stroke-dashoffset="${-oplaLen}" stroke-linecap="butt" />
                <circle cx="66" cy="66" r="${r}" fill="none" stroke="#f59e0b" stroke-width="18"
                  stroke-dasharray="${oplaLen} ${C}" stroke-dashoffset="0" stroke-linecap="butt" />
              `
              : ''
          }
        </svg>
        <div class="egg-donut-center">
          <b>${total}</b>
          <small>chảo chính</small>
        </div>
      </div>

      <div class="egg-donut-legend">
        <div class="egg-legend-card">
          <span class="egg-legend-left"><span class="egg-dot opla"></span>Trứng Ốp la</span>
          <div class="egg-legend-right">
            <strong>${eggOpla} chảo</strong>
            <span>${oplaPct}%</span>
          </div>
        </div>
        <div class="egg-legend-card">
          <span class="egg-legend-left"><span class="egg-dot chinky"></span>Trứng Chín</span>
          <div class="egg-legend-right">
            <strong>${eggChin} chảo</strong>
            <span>${chinPct}%</span>
          </div>
        </div>
      </div>
    </div>

    <div class="form-grid-2">
      <div class="waterfall-box"><span class="waterfall-label">Tổng chảo chính bán</span><span class="waterfall-val" style="font-size:1.05rem;">${total} chảo</span></div>
      <div class="waterfall-box"><span class="waterfall-label">Chi phí trong kỳ</span><span class="waterfall-val" style="font-size:1.05rem;">${formatMoney(marketCost)}</span></div>
    </div>
  `;
}
