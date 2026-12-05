/* Actividad general del inicio admin: gráfico ApexCharts con datos reales.
   Los colores salen de variables CSS para responder al modo claro/oscuro. */
(() => {
  const el = document.querySelector('[data-home-activity]');
  if (!el || typeof ApexCharts === 'undefined') return;

  const css = (name, fallback) => getComputedStyle(document.documentElement)
    .getPropertyValue(name).trim() || fallback;

  const palette = () => ({
    users: css('--chart-users', css('--accent', '#00ff00')),
    courses: css('--chart-courses', css('--ink', '#000000')),
    grid: css('--chart-grid', css('--line', 'rgba(0, 0, 0, .1)')),
    axis: css('--chart-axis', css('--muted', '#667085')),
    tooltip: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
    font: css('--nav', 'system-ui, sans-serif'),
  });

  const max = Math.max(1, Number(el.dataset.max) || 1);
  const days = Math.max(1, Number(el.dataset.days) || 30);
  const [year, month, day] = (el.dataset.from || '').split('-').map(Number);

  const labels = Array.from({ length: days }, (_, index) => {
    const date = new Date(year, month - 1, day + index);
    return date.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
  });

  const fullDate = (index) => {
    const date = new Date(year, month - 1, day + index);
    return date.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  /* Los puntos del servicio usan el antiguo lienzo SVG (y entre 40 y 210). */
  const toValues = (raw) => (raw || '').trim().split(/\s+/).filter(Boolean).map((point) => {
    const y = Number(point.split(',')[1]);
    return Number.isFinite(y) ? Math.max(0, Math.round((210 - y) * max / 170)) : 0;
  });

  const users = toValues(el.dataset.users);
  const courses = toValues(el.dataset.courses);

  const step = Math.max(1, Math.ceil(max / 4));
  const top = Math.ceil(max / step) * step;
  const tickCount = Math.max(2, Math.round(days / 5));

  const optionsFor = (p) => ({
    chart: {
      type: 'area',
      height: '100%',
      parentHeightOffset: 0,
      toolbar: { show: false },
      zoom: { enabled: false },
      fontFamily: p.font,
      foreColor: p.axis,
      animations: { enabled: true, speed: 450 },
      redrawOnParentResize: true,
      redrawOnWindowResize: true,
    },
    series: [
      { name: 'Usuarios', data: users },
      { name: 'Cursos', data: courses },
    ],
    colors: [p.users, p.courses],
    stroke: { curve: 'smooth', width: 2, colors: [p.users, p.courses] },
    markers: {
      size: 4,
      strokeWidth: 1.5,
      hover: { size: 6 },
      colors: [p.users, p.courses],
      strokeColors: [p.users, p.courses],
    },
    fill: {
      type: ['gradient', 'solid'],
      gradient: { shadeIntensity: 1, opacityFrom: 0.24, opacityTo: 0.02, stops: [0, 90, 100] },
      opacity: [0.24, 0],
    },
    dataLabels: { enabled: false },
    grid: {
      show: true,
      borderColor: p.grid,
      strokeDashArray: 4,
      padding: { top: 4, right: 6, bottom: 22, left: 0 },
      xaxis: { lines: { show: false } },
      yaxis: { lines: { show: true } },
    },
    xaxis: {
      categories: labels,
      tickAmount: tickCount,
      axisBorder: { show: false },
      axisTicks: { show: false },
      labels: {
        rotate: 0,
        rotateAlways: false,
        hideOverlappingLabels: true,
        trim: false,
        style: { fontSize: '12px', colors: p.axis },
      },
      tooltip: { enabled: false },
    },
    yaxis: {
      min: 0,
      max: top,
      stepSize: step,
      forceNiceScale: false,
      labels: {
        formatter: (value) => String(Math.round(value)),
        style: { fontSize: '12px', colors: p.axis },
      },
    },
    legend: { show: false },
    tooltip: {
      theme: p.tooltip,
      shared: true,
      intersect: false,
      x: {
        formatter: (value, opts) => fullDate(opts.dataPointIndex),
      },
      y: { formatter: (value) => String(Math.round(value)) },
    },
    noData: { text: 'Sin actividad en el período', style: { color: p.axis } },
  });

  let chart = new ApexCharts(el, optionsFor(palette()));
  chart.render();

  const syncTheme = () => {
    const p = palette();
    try {
      chart.updateOptions({
        chart: { fontFamily: p.font, foreColor: p.axis },
        colors: [p.users, p.courses],
        stroke: { colors: [p.users, p.courses] },
        markers: { colors: [p.users, p.courses], strokeColors: [p.users, p.courses] },
        grid: { borderColor: p.grid },
        xaxis: { labels: { style: { colors: p.axis } } },
        yaxis: { labels: { style: { colors: p.axis } } },
        legend: { labels: { colors: p.axis } },
        tooltip: { theme: p.tooltip },
        noData: { text: 'Sin actividad en el período', style: { color: p.axis } },
      }, false, false);
    } catch {
      /* Si el gráfico aún no está listo, el tema se aplicará en el próximo cambio. */
    }
  };

  new MutationObserver(syncTheme).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  document.addEventListener('themechange', syncTheme);
})();
