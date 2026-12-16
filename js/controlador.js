/**
 * Capa Controlador (MVC): Coordina las interacciones del usuario,
 * enlaza eventos del DOM con el Modelo y actualiza la Vista.
 */
const Controlador = (() => {
    let vistaActual = 'dashboard';
    let filtroBusqueda = '';
    let contextoFormulario = null; // { entidad, id }
    let callbackConfirmacion = null;

    const NOMBRES_SINGULAR = {
        clientes: 'Cliente',
        proveedores: 'Proveedor',
        productos: 'Producto',
        ventas: 'Venta'
    };

    /**
     * Renderiza la vista activa y refresca los badges del menú lateral.
     */
    function refrescarVista() {
        const stats = Modelo.obtenerEstadisticas();
        Vista.actualizarNavegacion(vistaActual, stats);

        if (vistaActual === 'dashboard') {
            Vista.renderizarDashboard(stats);
        } else if (vistaActual === 'clientes') {
            Vista.renderizarClientes(Modelo.Clientes.listar(filtroBusqueda), filtroBusqueda);
        } else if (vistaActual === 'proveedores') {
            Vista.renderizarProveedores(Modelo.Proveedores.listar(filtroBusqueda), filtroBusqueda);
        } else if (vistaActual === 'productos') {
            Vista.renderizarProductos(Modelo.Productos.listar(filtroBusqueda), filtroBusqueda);
        } else if (vistaActual === 'ventas') {
            Vista.renderizarVentas(Modelo.Ventas.listar(filtroBusqueda), filtroBusqueda);
        }

        vincularBuscador();
    }

    /**
     * Cambia la sección activa de la aplicación.
     */
    function navegarA(nuevaVista) {
        vistaActual = nuevaVista;
        filtroBusqueda = '';
        cerrarMenuMovil();
        refrescarVista();
    }

    /**
     * Conecta el input de búsqueda en tiempo real manteniendo el foco.
     */
    function vincularBuscador() {
        const buscador = document.getElementById('input-buscador');
        if (!buscador) return;

        buscador.addEventListener('input', (e) => {
            const pos = e.target.selectionStart;
            filtroBusqueda = e.target.value;
            refrescarVista();
            const nuevoInput = document.getElementById('input-buscador');
            if (nuevoInput) {
                nuevoInput.focus();
                nuevoInput.setSelectionRange(pos, pos);
            }
        });
    }

    /**
     * Abre el modal de creación o edición para cualquier entidad.
     */
    function abrirModalFormulario(entidad, id = null) {
        // Comprobación previa de dependencias para claves ajenas
        if (entidad === 'productos' && Modelo.Proveedores.listar().length === 0) {
            Vista.mostrarToast('Debes registrar al menos un proveedor antes de crear productos.', 'error');
            return;
        }
        if (entidad === 'ventas') {
            if (Modelo.Clientes.listar().length === 0 || Modelo.Productos.listar().length === 0) {
                Vista.mostrarToast('Se necesita al menos un cliente y un producto para registrar una venta.', 'error');
                return;
            }
        }

        let registro = null;
        if (id !== null) {
            if (entidad === 'clientes') registro = Modelo.Clientes.obtenerPorId(id);
            if (entidad === 'proveedores') registro = Modelo.Proveedores.obtenerPorId(id);
            if (entidad === 'productos') registro = Modelo.Productos.obtenerPorId(id);
            if (entidad === 'ventas') registro = Modelo.Ventas.obtenerPorId(id);
        }

        const catalogos = {
            proveedores: entidad === 'productos' ? Modelo.Proveedores.listar() : [],
            clientes: entidad === 'ventas' ? Modelo.Clientes.listar() : [],
            productos: entidad === 'ventas' ? Modelo.Productos.listar() : []
        };

        contextoFormulario = { entidad, id };

        const titulo = id === null
            ? `Nuevo ${NOMBRES_SINGULAR[entidad]}`
            : `Editar ${NOMBRES_SINGULAR[entidad]} #${id}`;

        document.getElementById('modal-titulo').textContent = titulo;
        document.getElementById('modal-cuerpo').innerHTML = Vista.generarCamposFormulario(entidad, registro, catalogos);

        const alertaError = document.getElementById('modal-error');
        alertaError.textContent = '';
        alertaError.classList.add('hidden');

        // Autocompletar precio unitario al seleccionar producto en Ventas
        if (entidad === 'ventas') {
            const selectProducto = document.getElementById('campo-producto');
            const inputPrecioUnit = document.getElementById('campo-precio-unit');
            if (selectProducto && inputPrecioUnit) {
                selectProducto.addEventListener('change', (e) => {
                    const opcion = e.target.selectedOptions[0];
                    if (opcion && opcion.dataset.precio) {
                        inputPrecioUnit.value = Number(opcion.dataset.precio).toFixed(2);
                    }
                });
            }
        }

        document.getElementById('modal-formulario').classList.add('open');
    }

    function cerrarModalFormulario() {
        document.getElementById('modal-formulario').classList.remove('open');
        contextoFormulario = null;
    }

    /**
     * Procesa el envío del formulario (INSERT o UPDATE).
     */
    async function manejarSubmitFormulario(event) {
        event.preventDefault();
        if (!contextoFormulario) return;

        const form = event.target;
        const formData = new FormData(form);
        const datos = Object.fromEntries(formData.entries());
        const { entidad, id } = contextoFormulario;

        const alertaError = document.getElementById('modal-error');
        alertaError.classList.add('hidden');

        try {
            const gestorEntidad = {
                clientes: Modelo.Clientes,
                proveedores: Modelo.Proveedores,
                productos: Modelo.Productos,
                ventas: Modelo.Ventas
            }[entidad];

            if (id === null) {
                await gestorEntidad.crear(datos);
                Vista.mostrarToast(`${NOMBRES_SINGULAR[entidad]} creado correctamente.`);
            } else {
                await gestorEntidad.actualizar(id, datos);
                Vista.mostrarToast(`${NOMBRES_SINGULAR[entidad]} actualizado correctamente.`);
            }

            cerrarModalFormulario();
            refrescarVista();
        } catch (error) {
            alertaError.textContent = error.message;
            alertaError.classList.remove('hidden');
        }
    }

    /**
     * Abre el diálogo modal de confirmación antes de eliminar o reiniciar.
     */
    function solicitarConfirmacion({ titulo, mensaje, detalle, textoBoton = 'Eliminar', accion }) {
        document.getElementById('confirm-titulo').textContent = titulo;
        document.getElementById('confirm-mensaje').textContent = mensaje;
        document.getElementById('confirm-detalle').textContent = detalle || '';
        document.getElementById('btn-aceptar-confirm').textContent = textoBoton;
        callbackConfirmacion = accion;
        document.getElementById('modal-confirmacion').classList.add('open');
    }

    function cerrarModalConfirmacion() {
        document.getElementById('modal-confirmacion').classList.remove('open');
        callbackConfirmacion = null;
    }

    /**
     * Solicita confirmación y ejecuta el borrado de un registro.
     */
    function confirmarEliminacion(entidad, id) {
        const detallesRestrict = {
            clientes: 'Si el cliente tiene ventas asociadas, SQLite bloqueará la eliminación (ON DELETE RESTRICT).',
            proveedores: 'Si el proveedor tiene productos asignados, SQLite bloqueará la eliminación (ON DELETE RESTRICT).',
            productos: 'Si el producto figura en alguna venta, SQLite bloqueará la eliminación (ON DELETE RESTRICT).',
            ventas: 'Al eliminar esta venta se restaurarán automáticamente las unidades al stock del producto.'
        };

        solicitarConfirmacion({
            titulo: `Eliminar ${NOMBRES_SINGULAR[entidad]} #${id}`,
            mensaje: `¿Estás seguro de que deseas eliminar este ${NOMBRES_SINGULAR[entidad].toLowerCase()}?`,
            detalle: detallesRestrict[entidad],
            textoBoton: 'Sí, eliminar',
            accion: async () => {
                try {
                    const gestorEntidad = {
                        clientes: Modelo.Clientes,
                        proveedores: Modelo.Proveedores,
                        productos: Modelo.Productos,
                        ventas: Modelo.Ventas
                    }[entidad];

                    await gestorEntidad.eliminar(id);
                    Vista.mostrarToast(`${NOMBRES_SINGULAR[entidad]} #${id} eliminado.`);
                    refrescarVista();
                } catch (error) {
                    Vista.mostrarToast(error.message, 'error');
                }
            }
        });
    }

    /**
     * Descarga una copia de seguridad binaria .sqlite de la base de datos.
     */
    function exportarSQLite() {
        try {
            const datos = DatabaseManager.exportarArchivoBinario();
            const blob = new Blob([datos], { type: 'application/x-sqlite3' });
            const url = URL.createObjectURL(blob);
            const enlace = document.createElement('a');
            enlace.href = url;
            enlace.download = `base_datos_comercial_${new Date().toISOString().slice(0, 10)}.sqlite`;
            document.body.appendChild(enlace);
            enlace.click();
            enlace.remove();
            URL.revokeObjectURL(url);
            Vista.mostrarToast('Archivo .sqlite exportado correctamente.');
        } catch (error) {
            Vista.mostrarToast('No se pudo exportar la base de datos.', 'error');
        }
    }

    function abrirMenuMovil() {
        document.getElementById('sidebar').classList.add('open');
        document.getElementById('sidebar-backdrop').classList.add('open');
    }

    function cerrarMenuMovil() {
        document.getElementById('sidebar').classList.remove('open');
        document.getElementById('sidebar-backdrop').classList.remove('open');
    }

    /**
     * Registra todos los listeners globales de la aplicación.
     */
    function registrarEventos() {
        // Navegación del menú lateral
        document.querySelectorAll('.nav-item').forEach((btn) => {
            btn.addEventListener('click', () => navegarA(btn.dataset.vista));
        });

        // Delegación de eventos en el área principal (botones Nuevo, Editar, Eliminar, Ir a vista)
        document.getElementById('contenido-principal').addEventListener('click', (e) => {
            const btnAccion = e.target.closest('[data-accion]');
            if (btnAccion) {
                const { accion, entidad, id } = btnAccion.dataset;
                if (accion === 'nuevo') abrirModalFormulario(entidad, null);
                if (accion === 'editar') abrirModalFormulario(entidad, Number(id));
                if (accion === 'eliminar') confirmarEliminacion(entidad, Number(id));
                return;
            }

            const btnIrVista = e.target.closest('[data-ir-vista]');
            if (btnIrVista) {
                navegarA(btnIrVista.dataset.irVista);
            }
        });

        // Eventos del modal de formulario
        document.getElementById('formulario-entidad').addEventListener('submit', manejarSubmitFormulario);
        document.getElementById('btn-cerrar-modal').addEventListener('click', cerrarModalFormulario);
        document.getElementById('btn-cancelar-modal').addEventListener('click', cerrarModalFormulario);

        // Eventos del modal de confirmación
        document.getElementById('btn-cerrar-confirm').addEventListener('click', cerrarModalConfirmacion);
        document.getElementById('btn-cancelar-confirm').addEventListener('click', cerrarModalConfirmacion);
        document.getElementById('btn-aceptar-confirm').addEventListener('click', async () => {
            const fn = callbackConfirmacion;
            cerrarModalConfirmacion();
            if (typeof fn === 'function') await fn();
        });

        // Exportar y Reiniciar Base de Datos
        document.getElementById('btn-exportar-db').addEventListener('click', exportarSQLite);
        document.getElementById('btn-reiniciar-db').addEventListener('click', () => {
            solicitarConfirmacion({
                titulo: 'Reiniciar Base de Datos',
                mensaje: '¿Deseas restaurar la base de datos con los registros de ejemplo originales?',
                detalle: 'Se perderán todos los cambios realizados y se volverá a crear el esquema limpio.',
                textoBoton: 'Reiniciar ahora',
                accion: async () => {
                    await DatabaseManager.reiniciarBaseDatos();
                    Vista.mostrarToast('Base de datos reiniciada con éxito.');
                    refrescarVista();
                }
            });
        });

        // Menú responsive
        document.getElementById('btn-abrir-menu').addEventListener('click', abrirMenuMovil);
        document.getElementById('btn-cerrar-menu').addEventListener('click', cerrarMenuMovil);
        document.getElementById('sidebar-backdrop').addEventListener('click', cerrarMenuMovil);

        // Cerrar modales con tecla Escape
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                cerrarModalFormulario();
                cerrarModalConfirmacion();
            }
        });
    }

    function iniciar() {
        registrarEventos();
        refrescarVista();
    }

    return {
        iniciar
    };
})();
