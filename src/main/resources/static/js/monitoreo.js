/* Consola de monitoreo: solo pinta lo que devuelve /admin/api/monitoreo.
   Cada gráfico usa su propia unidad y se actualiza con datos reales. */

(() => {
    const root = document.querySelector("[data-monitoreo]");
    if (!root) return;

    const CONFIG_RECURSO = { izquierda: 8, derecha: 292, arriba: 12, abajo: 112 };
    const MUESTRAS_RECURSO = 60;
    const SELECTORES_RECURSO = {
        cpu: {
            area: "[data-area-cpu]", linea: "[data-linea-cpu]",
            grafico: "[data-grafico-cpu]", crosshair: "[data-crosshair-cpu]",
            campo: "serieCpu", nombre: "CPU del proceso"
        },
        memoria: {
            area: "[data-area-memoria]", linea: "[data-linea-memoria]",
            grafico: "[data-grafico-memoria]", crosshair: "[data-crosshair-memoria]",
            campo: "serieMemoria", nombre: "Memoria JVM"
        }
    };
    const uno = (selector) => root.querySelector(selector);
    const f = (valor) => numero(valor).toFixed(1);
    let busy = false;
    let ultimaCarga = 0;
    let instantanea = null;
    const sparkCharts = {};

    const numero = (valor) => {
        const parsed = Number(valor);
        return Number.isFinite(parsed) ? parsed : 0;
    };

    const serie = (valor) => (Array.isArray(valor) ? valor.map(numero) : []);
    const cssValor = (nombre, fallback) => getComputedStyle(document.documentElement).getPropertyValue(nombre).trim() || fallback;

    const texto = (selector, valor) => {
        const elemento = uno(selector);
        if (elemento) elemento.textContent = String(valor);
    };

    const estado = (valor) => {
        const badge = uno("[data-monitoreo-estado]");
        if (!badge) return;
        const normal = String(valor || "operativo").toLowerCase();
        const sinConexion = normal.includes("conexión") || normal.includes("conexion");
        const nivel = normal === "caido" || sinConexion ? "bad"
                : normal === "degradado" ? "warn" : "ok";
        badge.textContent = normal;
        badge.className = "monitor-live-badge is-" + nivel;
    };

    const xEn = (indice, total, config) => config.izquierda
            + indice * (config.derecha - config.izquierda) / Math.max(1, total - 1);

    const coordsDe = (valores, tope, config) => valores.map((valor, indice) => ({
        x: xEn(indice, valores.length, config),
        y: config.abajo - valor * (config.abajo - config.arriba) / tope
    }));

    const curva = (puntos, inicial = "M") => {
        if (!puntos.length) return "";
        if (puntos.length === 1) return inicial + " " + f(puntos[0].x) + " " + f(puntos[0].y);
        let trazo = inicial + " " + f(puntos[0].x) + " " + f(puntos[0].y);
        for (let indice = 0; indice < puntos.length - 1; indice++) {
            const anterior = puntos[indice - 1] || puntos[indice];
            const actual = puntos[indice];
            const siguiente = puntos[indice + 1];
            const posterior = puntos[indice + 2] || siguiente;
            trazo += " C "
                    + f(actual.x + (siguiente.x - anterior.x) / 6) + " "
                    + f(actual.y + (siguiente.y - anterior.y) / 6) + " "
                    + f(siguiente.x - (posterior.x - actual.x) / 6) + " "
                    + f(siguiente.y - (posterior.y - actual.y) / 6) + " "
                    + f(siguiente.x) + " " + f(siguiente.y);
        }
        return trazo;
    };

    const areaDe = (puntos, config) => {
        if (!puntos.length) return "";
        const primero = puntos[0];
        const ultimo = puntos[puntos.length - 1];
        return curva(puntos) + " L " + f(ultimo.x) + " " + config.abajo
                + " L " + f(primero.x) + " " + config.abajo + " Z";
    };


    const avisoSimple = (titulo) => {
        const normal = String(titulo || "").toLowerCase();
        if (normal.includes("base de datos")) return "La base de datos no responde";
        if (normal.includes("caída") || normal.includes("caida")) return "Algunas visitas fallaron";
        if (normal.includes("latencia") || normal.includes("lento")) return "El sitio está lento";
        if (normal.includes("pago")) return "Hubo pagos rechazados";
        return "Aviso del servicio";
    };

    const spark = (clave, valores) => {
        const contenedor = uno('[data-spark="' + clave + '"]');
        if (!contenedor) return;
        const datos = serie(valores);
        if (!datos.length) return;
        const color = getComputedStyle(contenedor).getPropertyValue('--spark-color').trim()
                || cssValor('--accent', '#ff6a00');

        if (typeof ApexCharts !== 'undefined') {
            if (!sparkCharts[clave]) {
                contenedor.innerHTML = '';
                sparkCharts[clave] = new ApexCharts(contenedor, {
                    chart: {
                        type: 'area',
                        height: 44,
                        sparkline: { enabled: true },
                        animations: { enabled: false },
                        fontFamily: 'inherit',
                    },
                    series: [{ data: datos }],
                    stroke: { curve: 'smooth', width: 2, colors: [color] },
                    fill: {
                        type: 'gradient',
                        gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0.02, stops: [0, 95, 100] },
                        colors: [color],
                    },
                    colors: [color],
                    tooltip: { enabled: false },
                });
                sparkCharts[clave].render();
                return;
            }
            sparkCharts[clave].updateOptions({ colors: [color], stroke: { curve: 'smooth', width: 2, colors: [color] }, fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0.02, stops: [0, 95, 100] }, colors: [color] } }, false, false);
            sparkCharts[clave].updateSeries([{ data: datos }], false);
            return;
        }

        const linea = contenedor.querySelector('[data-spark-line]');
        if (!linea) return;
        const tope = Math.max(1, ...datos);
        linea.setAttribute('points', datos.map((valor, indice) =>
                (indice * 160 / Math.max(1, datos.length - 1)).toFixed(1) + ','
                + (40 - valor * 34 / tope).toFixed(1)).join(' '));
    };

    const incidentes = (listaDatos) => {
        const lista = uno("[data-monitoreo-incidentes]");
        const vacio = uno("[data-monitoreo-sin-incidentes]");
        if (!lista) return;
        lista.replaceChildren();
        for (const dato of Array.isArray(listaDatos) ? listaDatos : []) {
            const item = document.createElement("li");
            item.className = "monitor-incident is-" + (dato.nivel || "prevencion");
            const tituloItem = document.createElement("strong");
            tituloItem.textContent = avisoSimple(dato.titulo);
            const cuando = document.createElement("time");
            cuando.textContent = dato.cuando || "";
            item.append(tituloItem, cuando);
            lista.append(item);
        }
        if (vacio) vacio.hidden = lista.childElementCount > 0;
    };

    const nombreServicio = (nombre) => {
        if (nombre === "Pasarela de pago") return "Pagos";
        if (nombre === "Correo") return "Correos";
        if (nombre === "Servidor") return "Servidor web";
        return nombre || "Servicio";
    };

    const servicios = (listaDatos) => {
        const lista = uno("[data-monitoreo-servicios]");
        if (!lista) return;
        lista.replaceChildren();
        for (const dato of Array.isArray(listaDatos) ? listaDatos : []) {
            if (dato.nombre === "CPU del proceso" || dato.nombre === "Memoria") continue;
            const item = document.createElement("li");
            item.className = "monitor-service " + (dato.ok ? "is-ok" : "is-bad");
            const dot = document.createElement("span");
            dot.className = "monitor-service-dot";
            dot.setAttribute("aria-hidden", "true");
            const nombre = document.createElement("strong");
            nombre.textContent = nombreServicio(dato.nombre);
            const detalle = document.createElement("span");
            detalle.textContent = dato.ok ? "Funciona bien" : "Necesita revisión";
            item.append(dot, nombre, detalle);
            lista.append(item);
        }
    };




    const porcentaje = (valor) => Math.round(numero(valor)) + "%";

    const recurso = (clave, valores, actual, nombre) => {
        const reales = serie(valores);
        const ultimos = reales.slice(-MUESTRAS_RECURSO);
        const alineados = Array.from({ length: MUESTRAS_RECURSO }, (_, indice) => {
            const posicion = indice - (MUESTRAS_RECURSO - ultimos.length);
            return posicion < 0 ? 0 : ultimos[posicion];
        });
        const selectores = SELECTORES_RECURSO[clave];
        const puntos = coordsDe(alineados, 100, CONFIG_RECURSO);
        const area = uno(selectores.area);
        const linea = uno(selectores.linea);
        if (area) area.setAttribute("d", areaDe(puntos, CONFIG_RECURSO));
        if (linea) linea.setAttribute("d", curva(puntos));

        texto("[data-monitoreo-" + clave + "]", porcentaje(actual));
        texto("[data-monitoreo-" + clave + "-min]", porcentaje(reales.length ? Math.min(...reales) : actual));
        texto("[data-monitoreo-" + clave + "-max]", porcentaje(reales.length ? Math.max(...reales) : actual));
        texto("[data-monitoreo-" + clave + "-prom]",
                porcentaje(reales.length ? reales.reduce((suma, valor) => suma + valor, 0) / reales.length : actual));
        const grafico = uno(selectores.grafico);
        if (grafico) {
            grafico.setAttribute("aria-label", nombre + " durante el último minuto. Máximo "
                    + Math.round(numero(actual)) + "%.");
        }
    };

    const recursos = (datos) => {
        recurso("cpu", datos.serieCpu, datos.cpu, "Uso de CPU del proceso");
        recurso("memoria", datos.serieMemoria, datos.memoria, "Uso de memoria JVM");
    };

    const indicePuntero = (evento, grafico, anchoVista, config, total) => {
        if (!total || !grafico) return -1;
        const rect = grafico.getBoundingClientRect();
        if (!rect.width) return -1;
        const x = (evento.clientX - rect.left) * anchoVista / rect.width;
        return Math.max(0, Math.min(total - 1, Math.round(
                (x - config.izquierda) / (config.derecha - config.izquierda) * (total - 1))));
    };

    const crosshair = (selector, indice, total, config) => {
        const linea = uno(selector);
        if (!linea || indice < 0) return;
        const x = f(xEn(indice, total, config));
        linea.setAttribute("x1", x);
        linea.setAttribute("x2", x);
        linea.classList.add("is-visible");
    };

    const ocultarCrosshair = (selector) => {
        const linea = uno(selector);
        if (linea) linea.classList.remove("is-visible");
    };

    const mostrarTooltip = (evento, lineas) => {
        const tooltip = uno("[data-monitoreo-tooltip]");
        if (!tooltip) return;
        tooltip.textContent = lineas.filter(Boolean).join("\n");
        tooltip.hidden = false;
        const ancho = tooltip.offsetWidth || 240;
        const alto = tooltip.offsetHeight || 96;
        tooltip.style.left = Math.max(8, Math.min(window.innerWidth - ancho - 8, evento.clientX + 16)) + "px";
        tooltip.style.top = Math.max(8, Math.min(window.innerHeight - alto - 8, evento.clientY - 10)) + "px";
    };

    const ocultarTooltip = () => {
        const tooltip = uno("[data-monitoreo-tooltip]");
        if (tooltip) tooltip.hidden = true;
    };

    const configurarGraficos = () => {
        for (const [clave, selectores] of Object.entries(SELECTORES_RECURSO)) {
            const grafico = uno(selectores.grafico);
            if (!grafico) continue;
            grafico.addEventListener("pointermove", (evento) => {
                if (!instantanea) return;
                const valores = serie(instantanea[selectores.campo]);
                const indice = indicePuntero(evento, grafico, 300, CONFIG_RECURSO, MUESTRAS_RECURSO);
                const real = indice - (MUESTRAS_RECURSO - valores.length);
                if (indice < 0 || real < 0 || real >= valores.length) {
                    ocultarCrosshair(selectores.crosshair);
                    ocultarTooltip();
                    return;
                }
                crosshair(selectores.crosshair, indice, MUESTRAS_RECURSO, CONFIG_RECURSO);
                mostrarTooltip(evento, [
                    selectores.nombre + " " + Math.round(valores[real]) + "%",
                    "Hace " + (valores.length - 1 - real) * 2 + " s"
                ]);
            });
            grafico.addEventListener("pointerleave", () => {
                ocultarCrosshair(selectores.crosshair);
                ocultarTooltip();
            });
        }
    };

    const render = (datos) => {
        instantanea = datos;
        estado(datos.estado);
        const fecha = new Date(datos.servidor);
        texto("[data-monitoreo-reloj]", Number.isNaN(fecha.getTime())
                ? (datos.servidor || "—")
                : new Intl.DateTimeFormat("es-AR", {
                    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
                }).format(fecha));

        texto("[data-monitoreo-disponibilidad]", numero(datos.disponibilidad) + "%");
        texto("[data-monitoreo-disponibilidad-chip]", numero(datos.peticiones) === 0 ? "sin tráfico" : "30 min");
        texto("[data-monitoreo-errores-count]", numero(datos.erroresServidor));
        texto("[data-monitoreo-p95]", numero(datos.latenciaP95) + " ms");
        texto("[data-monitoreo-en-linea]", numero(datos.actividad && datos.actividad.usuariosEnLinea));

        const peticiones = serie(datos.seriePeticiones);
        const fallos = serie(datos.serieErroresServidor);
        spark("errores", fallos);
        spark("latencia", serie(datos.serieLatencia));
        spark("disponibilidad", peticiones.map((cantidad, indice) => cantidad === 0
                ? 100 : Math.max(0, (cantidad - numero(fallos[indice])) * 100 / cantidad)));

        recursos(datos);
        incidentes(datos.incidentes);
        servicios(datos.servicios);

        ultimaCarga = Date.now();
        document.dispatchEvent(new CustomEvent("monitoreo:actualizado", { detail: datos }));
    };

    const refrescar = async () => {
        if (busy) return;
        busy = true;
        try {
            const respuesta = await fetch("/admin/api/monitoreo", {
                headers: { Accept: "application/json" },
                cache: "no-store"
            });
            if (!respuesta.ok) throw new Error("respuesta no válida");
            render(await respuesta.json());
            texto("[data-monitoreo-sonda]", "Actualizado hace un momento");
        } catch (_) {
            estado("sin conexión");
            texto("[data-monitoreo-sonda]", "Sin conexión");
        } finally {
            busy = false;
        }
    };

    const reloj = () => {
        if (!ultimaCarga) return;
        const segundos = Math.max(0, Math.round((Date.now() - ultimaCarga) / 1000));
        texto("[data-monitoreo-actualizado]", "hace " + segundos + " s");
    };

    const botonRefrescar = uno("[data-monitoreo-refrescar]");
    if (botonRefrescar) botonRefrescar.addEventListener("click", () => refrescar());

    configurarGraficos();
    refrescar();
    setInterval(refrescar, 2000);
    setInterval(reloj, 1000);
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) refrescar();
    });
})();
