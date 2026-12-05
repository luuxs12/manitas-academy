/**
 * Inicializa gráficos ApexCharts en tarjetas KPI del panel admin.
 * Busca contenedores con [data-kpi-chart] y renderiza el tipo indicado.
 */
(() => {
  const charts = [];

  function cssColor(value, fallback) {
    if (!value) return fallback;
    const v = value.trim();
    if (!v.startsWith('var(')) return v;
    const name = v.slice(4, -1).trim();
    const resolved = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return resolved || fallback;
  }

  function buildRadial(el) {
    const raw = String(el.dataset.kpiPercent || '').trim();
    const numeric = parseFloat(raw.replace('%', '').replace('+', ''));
    const percent = Number.isFinite(numeric)
      ? Math.max(0, Math.min(100, Math.abs(numeric)))
      : (raw ? 100 : 0);
    const color = cssColor(el.dataset.kpiColor, '#ff6a00');
    const track = cssColor('var(--progress-track)', '#e7ebf0');
    const labelColor = cssColor('var(--muted)', '#667085');
    const size = Math.max(42, Math.min(92, el.clientWidth || 92, el.clientHeight || 92));

    return {
      chart: {
        type: 'radialBar',
        height: size,
        width: size,
        sparkline: { enabled: true },
        animations: { enabled: true, speed: 500 },
        fontFamily: 'inherit',
      },
      series: [percent],
      colors: [color],
      plotOptions: {
        radialBar: {
          startAngle: -90,
          endAngle: 90,
          hollow: { size: '58%' },
          track: {
            background: track,
            strokeWidth: '100%',
            margin: 0,
          },
          dataLabels: {
            name: { show: false },
            value: {
              show: true,
              offsetY: -2,
              fontSize: '12px',
              fontWeight: 700,
              color: labelColor,
              formatter: (val) => Math.round(val) + '%',
            },
          },
        },
      },
      stroke: { lineCap: 'round' },
      tooltip: { enabled: false },
    };
  }

  function render() {
    if (typeof ApexCharts === 'undefined') return;
    document.querySelectorAll('[data-kpi-chart]').forEach((el) => {
      if (el.__kpiChart) return;
      const type = el.dataset.kpiChart;
      let options = null;
      if (type === 'radial') options = buildRadial(el);
      if (!options) return;
      const chart = new ApexCharts(el, options);
      chart.render();
      el.__kpiChart = chart;
      charts.push({ el, chart, type });
    });
  }

  function rerender() {
    charts.forEach(({ chart }) => {
      try { chart.destroy(); } catch (_) {}
    });
    charts.length = 0;
    document.querySelectorAll('[data-kpi-chart]').forEach((el) => { el.__kpiChart = null; el.innerHTML = ''; });
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', render);
  } else {
    render();
  }

  document.addEventListener('themechange', () => {
    // Re-render to pick up CSS variable colors after theme switch.
    setTimeout(rerender, 30);
  });

  new MutationObserver(() => {
    setTimeout(rerender, 30);
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
})();