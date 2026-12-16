/**
 * Capa Vista (MVC): Renderizado de componentes de interfaz, tablas,
 * panel de estadísticas, formularios dinámicos y notificaciones.
 */
const Vista = (() => {
    const contenedorPrincipal = () => document.getElementById('contenido-principal');

    /**
     * Escapa caracteres HTML para prevenir inyección XSS en renderizados dinámicos.
     */
    function escaparHTML(valor) {
        if (valor === null || valor === undefined) return '';
        return String(valor)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    /**
     * Formatea importes en euros (€).
     */
    function formatearMoneda(valor) {
        return new Intl.NumberFormat('es-ES', {
            style: 'currency',
            currency: 'EUR'
        }).format(Number(valor || 0));
    }

    /**
     * Formatea TIMESTAMP SQLite a formato legible en español.
     */
    function formatearFecha(fechaSql) {
        if (!fechaSql) return '-';
        const iso = fechaSql.replace(' ', 'T');
        const fecha = new Date(iso);
        if (Number.isNaN(fecha.getTime())) return escaparHTML(fechaSql);
        return fecha.toLocaleString('es-ES', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    /**
     * Actualiza el encabezado superior y los contadores del menú lateral.
     */
    function actualizarNavegacion(vistaActiva, contadores) {
        const titulos = {
            dashboard: ['Panel General', 'Resumen ejecutivo y métricas en tiempo real'],
            clientes: ['Gestión de Clientes', 'Directorio de clientes y datos de contacto'],
            proveedores: ['Gestión de Proveedores', 'Empresas suministradoras y catálogo asociado'],
            productos: ['Catálogo de Productos', 'Control de precios, existencias y proveedores'],
            ventas: ['Registro de Ventas', 'Historial de transacciones y facturación']
        };

        const [titulo, subtitulo] = titulos[vistaActiva] || titulos.dashboard;
        document.getElementById('titulo-vista').textContent = titulo;
        document.getElementById('subtitulo-vista').textContent = subtitulo;

        document.querySelectorAll('.nav-item').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.vista === vistaActiva);
        });

        if (contadores) {
            document.getElementById('badge-clientes').textContent = contadores.totalClientes;
            document.getElementById('badge-proveedores').textContent = contadores.totalProveedores;
            document.getElementById('badge-productos').textContent = contadores.totalProductos;
            document.getElementById('badge-ventas').textContent = contadores.totalVentas;
        }
    }

    /**
     * Muestra un mensaje flotante (toast).
     */
    function mostrarToast(mensaje, tipo = 'success') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${tipo}`;
        const icono = tipo === 'error'
            ? '<svg viewBox="0 0 24 24" width="18" height="18" stroke="#ef4444" stroke-width="2.5" fill="none"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>'
            : '<svg viewBox="0 0 24 24" width="18" height="18" stroke="#10b981" stroke-width="2.5" fill="none"><polyline points="20 6 9 17 4 12"></polyline></svg>';

        toast.innerHTML = `${icono}<span>${escaparHTML(mensaje)}</span>`;
        container.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(20px)';
            toast.style.transition = 'all 0.25s ease';
            setTimeout(() => toast.remove(), 260);
        }, 3600);
    }

    // =========================================================================
    // VISTA: PANEL GENERAL (DASHBOARD)
    // =========================================================================
    function renderizarDashboard(stats) {
        const filasVentas = stats.ultimasVentas.length
            ? stats.ultimasVentas.map((v) => `
                <tr>
                    <td class="cell-id">#${v.id}</td>
                    <td>${formatearFecha(v.fecha_venta)}</td>
                    <td><strong>${escaparHTML(v.cliente_nombre)}</strong></td>
                    <td>${escaparHTML(v.producto_nombre)} <span class="badge badge-info">x${v.cantidad}</span></td>
                    <td class="cell-money">${formatearMoneda(v.subtotal)}</td>
                </tr>
            `).join('')
            : `<tr><td colspan="5" class="empty-state">No hay ventas registradas todavía.</td></tr>`;

        const listaStock = stats.stockBajo.length
            ? stats.stockBajo.map((p) => {
                const claseBadge = p.unidades_disponibles <= 5 ? 'badge-danger' : (p.unidades_disponibles <= 15 ? 'badge-warning' : 'badge-success');
                return `
                    <li>
                        <div>
                            <strong>${escaparHTML(p.nombre)}</strong>
                            <div style="font-size:0.78rem;color:var(--text-muted);">${escaparHTML(p.proveedor_nombre)}</div>
                        </div>
                        <span class="badge ${claseBadge}">${p.unidades_disponibles} uds.</span>
                    </li>
                `;
            }).join('')
            : `<li class="empty-state">Sin productos en inventario.</li>`;

        contenedorPrincipal().innerHTML = `
            <section class="stats-grid">
                <article class="stat-card">
                    <div class="stat-info">
                        <span class="stat-label">Ingresos Totales</span>
                        <strong class="stat-value">${formatearMoneda(stats.ingresosTotales)}</strong>
                        <small class="stat-foot">En ${stats.totalVentas} operaciones registradas</small>
                    </div>
                    <div class="stat-icon emerald">
                        <svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="2" fill="none"><line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>
                    </div>
                </article>

                <article class="stat-card">
                    <div class="stat-info">
                        <span class="stat-label">Clientes Activos</span>
                        <strong class="stat-value">${stats.totalClientes}</strong>
                        <small class="stat-foot">Base de datos comercial</small>
                    </div>
                    <div class="stat-icon blue">
                        <svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="2" fill="none"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
                    </div>
                </article>

                <article class="stat-card">
                    <div class="stat-info">
                        <span class="stat-label">Valor de Inventario</span>
                        <strong class="stat-value">${formatearMoneda(stats.valorInventario)}</strong>
                        <small class="stat-foot">${stats.totalProductos} referencias en catálogo</small>
                    </div>
                    <div class="stat-icon amber">
                        <svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="2" fill="none"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path></svg>
                    </div>
                </article>

                <article class="stat-card">
                    <div class="stat-info">
                        <span class="stat-label">Proveedores</span>
                        <strong class="stat-value">${stats.totalProveedores}</strong>
                        <small class="stat-foot">Suministradores homologados</small>
                    </div>
                    <div class="stat-icon purple">
                        <svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="2" fill="none"><rect x="1" y="3" width="15" height="13"></rect><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon><circle cx="5.5" cy="18.5" r="2.5"></circle><circle cx="18.5" cy="18.5" r="2.5"></circle></svg>
                    </div>
                </article>
            </section>

            <section class="dashboard-grid">
                <div class="card">
                    <div class="card-header">
                        <h2 class="card-title">Últimas Ventas Realizadas</h2>
                        <button class="btn btn-primary btn-sm" data-accion="nuevo" data-entidad="ventas">
                            + Nueva Venta
                        </button>
                    </div>
                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Fecha</th>
                                    <th>Cliente</th>
                                    <th>Producto</th>
                                    <th>Total</th>
                                </tr>
                            </thead>
                            <tbody>${filasVentas}</tbody>
                        </table>
                    </div>
                </div>

                <div class="card">
                    <div class="card-header">
                        <h2 class="card-title">Control de Existencias</h2>
                        <button class="btn btn-secondary btn-sm" data-ir-vista="productos">Ver catálogo</button>
                    </div>
                    <ul class="stock-list">${listaStock}</ul>
                </div>
            </section>
        `;
    }

    // =========================================================================
    // RENDERIZADOR GENÉRICO DE BARRA DE HERRAMIENTAS DE TABLA
    // =========================================================================
    function renderizarCabeceraTabla(entidad, tituloListado, placeholderBusqueda, textoBotonNuevo, filtroActual) {
        return `
            <div class="card-header">
                <h2 class="card-title">${tituloListado}</h2>
                <div class="toolbar">
                    <div class="search-box">
                        <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                        <input
                            type="search"
                            id="input-buscador"
                            class="search-input"
                            placeholder="${placeholderBusqueda}"
                            value="${escaparHTML(filtroActual)}"
                            autocomplete="off"
                        >
                    </div>
                    <button class="btn btn-primary" data-accion="nuevo" data-entidad="${entidad}">
                        <svg viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" stroke-width="2.5" fill="none"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                        ${textoBotonNuevo}
                    </button>
                </div>
            </div>
        `;
    }

    function renderizarBotonesFila(entidad, id) {
        return `
            <div class="action-group">
                <button class="btn btn-edit" data-accion="editar" data-entidad="${entidad}" data-id="${id}" title="Editar registro">
                    <svg viewBox="0 0 24 24" width="15" height="15" stroke="currentColor" stroke-width="2" fill="none"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                    Editar
                </button>
                <button class="btn btn-delete" data-accion="eliminar" data-entidad="${entidad}" data-id="${id}" title="Eliminar registro">
                    <svg viewBox="0 0 24 24" width="15" height="15" stroke="currentColor" stroke-width="2" fill="none"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                    Eliminar
                </button>
            </div>
        `;
    }

    // =========================================================================
    // VISTAS DE TABLAS (CLIENTES, PROVEEDORES, PRODUCTOS, VENTAS)
    // =========================================================================
    function renderizarClientes(lista, filtro = '') {
        const filas = lista.length
            ? lista.map((c) => `
                <tr>
                    <td class="cell-id">#${c.id}</td>
                    <td><strong>${escaparHTML(c.nombre)}</strong></td>
                    <td>${escaparHTML(c.correo_electronico)}</td>
                    <td>${c.telefono ? escaparHTML(c.telefono) : '<span style="color:var(--text-muted)">No especificado</span>'}</td>
                    <td>${renderizarBotonesFila('clientes', c.id)}</td>
                </tr>
            `).join('')
            : `<tr><td colspan="5" class="empty-state">No se encontraron clientes que coincidan con la búsqueda.</td></tr>`;

        contenedorPrincipal().innerHTML = `
            <div class="card">
                ${renderizarCabeceraTabla('clientes', `Listado de Clientes (${lista.length})`, 'Buscar por nombre, correo o teléfono...', 'Nuevo Cliente', filtro)}
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Nombre Completo</th>
                                <th>Correo Electrónico</th>
                                <th>Teléfono</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>${filas}</tbody>
                    </table>
                </div>
            </div>
        `;
    }

    function renderizarProveedores(lista, filtro = '') {
        const filas = lista.length
            ? lista.map((p) => `
                <tr>
                    <td class="cell-id">#${p.id}</td>
                    <td><strong>${escaparHTML(p.nombre)}</strong></td>
                    <td>${p.telefono ? escaparHTML(p.telefono) : '<span style="color:var(--text-muted)">No especificado</span>'}</td>
                    <td><span class="badge badge-info">${p.total_productos} productos</span></td>
                    <td>${renderizarBotonesFila('proveedores', p.id)}</td>
                </tr>
            `).join('')
            : `<tr><td colspan="5" class="empty-state">No se encontraron proveedores que coincidan con la búsqueda.</td></tr>`;

        contenedorPrincipal().innerHTML = `
            <div class="card">
                ${renderizarCabeceraTabla('proveedores', `Listado de Proveedores (${lista.length})`, 'Buscar por nombre o teléfono...', 'Nuevo Proveedor', filtro)}
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Nombre del Proveedor</th>
                                <th>Teléfono</th>
                                <th>Catálogo</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>${filas}</tbody>
                    </table>
                </div>
            </div>
        `;
    }

    function renderizarProductos(lista, filtro = '') {
        const filas = lista.length
            ? lista.map((p) => {
                const badgeStock = p.unidades_disponibles === 0
                    ? '<span class="badge badge-danger">Agotado (0)</span>'
                    : (p.unidades_disponibles <= 5
                        ? `<span class="badge badge-warning">${p.unidades_disponibles} uds.</span>`
                        : `<span class="badge badge-success">${p.unidades_disponibles} uds.</span>`);

                return `
                    <tr>
                        <td class="cell-id">#${p.id}</td>
                        <td><strong>${escaparHTML(p.nombre)}</strong></td>
                        <td class="cell-money">${formatearMoneda(p.precio)}</td>
                        <td>${badgeStock}</td>
                        <td>${escaparHTML(p.proveedor_nombre)}</td>
                        <td>${renderizarBotonesFila('productos', p.id)}</td>
                    </tr>
                `;
            }).join('')
            : `<tr><td colspan="6" class="empty-state">No se encontraron productos que coincidan con la búsqueda.</td></tr>`;

        contenedorPrincipal().innerHTML = `
            <div class="card">
                ${renderizarCabeceraTabla('productos', `Catálogo de Productos (${lista.length})`, 'Buscar por producto o proveedor...', 'Nuevo Producto', filtro)}
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Producto</th>
                                <th>Precio</th>
                                <th>Unidades Disponibles</th>
                                <th>Proveedor</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>${filas}</tbody>
                    </table>
                </div>
            </div>
        `;
    }

    function renderizarVentas(lista, filtro = '') {
        const filas = lista.length
            ? lista.map((v) => `
                <tr>
                    <td class="cell-id">#${v.id}</td>
                    <td>${formatearFecha(v.fecha_venta)}</td>
                    <td><strong>${escaparHTML(v.cliente_nombre)}</strong></td>
                    <td>${escaparHTML(v.producto_nombre)}</td>
                    <td><span class="badge badge-info">${v.cantidad} uds.</span></td>
                    <td class="cell-money">${formatearMoneda(v.precio_unitario)}</td>
                    <td class="cell-money" style="color:var(--primary);">${formatearMoneda(v.total)}</td>
                    <td>${renderizarBotonesFila('ventas', v.id)}</td>
                </tr>
            `).join('')
            : `<tr><td colspan="8" class="empty-state">No se encontraron ventas que coincidan con la búsqueda.</td></tr>`;

        contenedorPrincipal().innerHTML = `
            <div class="card">
                ${renderizarCabeceraTabla('ventas', `Historial de Ventas (${lista.length})`, 'Buscar por cliente, producto o fecha...', 'Registrar Venta', filtro)}
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Fecha de Venta</th>
                                <th>Cliente</th>
                                <th>Producto</th>
                                <th>Cantidad</th>
                                <th>Precio Unit.</th>
                                <th>Total</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>${filas}</tbody>
                    </table>
                </div>
            </div>
        `;
    }

    // =========================================================================
    // FORMULARIOS MODALES DINÁMICOS
    // =========================================================================
    function generarCamposFormulario(entidad, registro = null, catalogos = {}) {
        if (entidad === 'clientes') {
            return `
                <div class="form-group">
                    <label class="form-label" for="campo-nombre">Nombre completo <span class="req">*</span></label>
                    <input type="text" id="campo-nombre" name="nombre" class="form-control" required
                        placeholder="Ej. Ana García Pérez" value="${escaparHTML(registro?.nombre || '')}">
                </div>
                <div class="form-group">
                    <label class="form-label" for="campo-correo">Correo electrónico <span class="req">*</span></label>
                    <input type="email" id="campo-correo" name="correo_electronico" class="form-control" required
                        placeholder="correo@ejemplo.es" value="${escaparHTML(registro?.correo_electronico || '')}">
                    <small class="form-hint">Debe ser único en el sistema.</small>
                </div>
                <div class="form-group">
                    <label class="form-label" for="campo-telefono">Teléfono</label>
                    <input type="tel" id="campo-telefono" name="telefono" class="form-control"
                        placeholder="+34 600 000 000" value="${escaparHTML(registro?.telefono || '')}">
                </div>
            `;
        }

        if (entidad === 'proveedores') {
            return `
                <div class="form-group">
                    <label class="form-label" for="campo-nombre">Nombre del proveedor <span class="req">*</span></label>
                    <input type="text" id="campo-nombre" name="nombre" class="form-control" required
                        placeholder="Ej. Suministros Tecnológicos S.A." value="${escaparHTML(registro?.nombre || '')}">
                </div>
                <div class="form-group">
                    <label class="form-label" for="campo-telefono">Teléfono de contacto</label>
                    <input type="tel" id="campo-telefono" name="telefono" class="form-control"
                        placeholder="+34 910 000 000" value="${escaparHTML(registro?.telefono || '')}">
                </div>
            `;
        }

        if (entidad === 'productos') {
            const opcionesProveedores = (catalogos.proveedores || []).map((pr) => `
                <option value="${pr.id}" ${Number(registro?.proveedor_id) === Number(pr.id) ? 'selected' : ''}>
                    ${escaparHTML(pr.nombre)}
                </option>
            `).join('');

            return `
                <div class="form-group">
                    <label class="form-label" for="campo-nombre">Nombre del producto <span class="req">*</span></label>
                    <input type="text" id="campo-nombre" name="nombre" class="form-control" required
                        placeholder="Ej. Monitor Profesional 24 pulgadas" value="${escaparHTML(registro?.nombre || '')}">
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label" for="campo-precio">Precio (€) <span class="req">*</span></label>
                        <input type="number" id="campo-precio" name="precio" class="form-control" step="0.01" min="0" required
                            placeholder="0.00" value="${registro ? Number(registro.precio).toFixed(2) : ''}">
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="campo-unidades">Unidades disponibles <span class="req">*</span></label>
                        <input type="number" id="campo-unidades" name="unidades_disponibles" class="form-control" step="1" min="0" required
                            placeholder="0" value="${registro ? registro.unidades_disponibles : '0'}">
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label" for="campo-proveedor">Proveedor <span class="req">*</span></label>
                    <select id="campo-proveedor" name="proveedor_id" class="form-control" required>
                        <option value="">-- Selecciona un proveedor --</option>
                        ${opcionesProveedores}
                    </select>
                </div>
            `;
        }

        if (entidad === 'ventas') {
            // Valor por defecto para datetime-local
            let fechaDefault = '';
            if (registro?.fecha_venta) {
                fechaDefault = registro.fecha_venta.replace(' ', 'T').slice(0, 16);
            } else {
                const ahora = new Date();
                ahora.setMinutes(ahora.getMinutes() - ahora.getTimezoneOffset());
                fechaDefault = ahora.toISOString().slice(0, 16);
            }

            const opcionesClientes = (catalogos.clientes || []).map((c) => `
                <option value="${c.id}" ${Number(registro?.cliente_id) === Number(c.id) ? 'selected' : ''}>
                    ${escaparHTML(c.nombre)} (${escaparHTML(c.correo_electronico)})
                </option>
            `).join('');

            const opcionesProductos = (catalogos.productos || []).map((p) => `
                <option value="${p.id}" data-precio="${p.precio}" ${Number(registro?.producto_id) === Number(p.id) ? 'selected' : ''}>
                    ${escaparHTML(p.nombre)} — ${formatearMoneda(p.precio)} (Stock: ${p.unidades_disponibles})
                </option>
            `).join('');

            return `
                <div class="form-group">
                    <label class="form-label" for="campo-fecha">Fecha y hora de venta <span class="req">*</span></label>
                    <input type="datetime-local" id="campo-fecha" name="fecha_venta" class="form-control" required
                        value="${fechaDefault}">
                </div>
                <div class="form-group">
                    <label class="form-label" for="campo-cliente">Cliente <span class="req">*</span></label>
                    <select id="campo-cliente" name="cliente_id" class="form-control" required>
                        <option value="">-- Selecciona un cliente --</option>
                        ${opcionesClientes}
                    </select>
                </div>
                <div class="form-group">
                    <label class="form-label" for="campo-producto">Producto <span class="req">*</span></label>
                    <select id="campo-producto" name="producto_id" class="form-control" required>
                        <option value="">-- Selecciona un producto --</option>
                        ${opcionesProductos}
                    </select>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label" for="campo-cantidad">Cantidad <span class="req">*</span></label>
                        <input type="number" id="campo-cantidad" name="cantidad" class="form-control" step="1" min="1" required
                            value="${registro ? registro.cantidad : '1'}">
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="campo-precio-unit">Precio unitario (€) <span class="req">*</span></label>
                        <input type="number" id="campo-precio-unit" name="precio_unitario" class="form-control" step="0.01" min="0" required
                            placeholder="0.00" value="${registro ? Number(registro.precio_unitario).toFixed(2) : ''}">
                    </div>
                </div>
            `;
        }

        return '';
    }

    return {
        actualizarNavegacion,
        mostrarToast,
        renderizarDashboard,
        renderizarClientes,
        renderizarProveedores,
        renderizarProductos,
        renderizarVentas,
        generarCamposFormulario
    };
})();
