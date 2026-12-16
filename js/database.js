/**
 * Capa de acceso a datos SQLite (sql.js) con persistencia en IndexedDB.
 * Funciona directamente mediante protocolo file:// sin servidor web.
 */
const DatabaseManager = (() => {
    const SQL_VERSION = '1.11.0';
    const WASM_URL = `https://cdnjs.cloudflare.com/ajax/libs/sql.js/${SQL_VERSION}/sql-wasm.wasm`;
    const IDB_NAME = 'GestorComercialSQLiteDB';
    const IDB_STORE = 'sqlite_snapshots';
    const IDB_KEY = 'principal_db';

    let SQL = null;
    let db = null;

    /**
     * Esquema SQL adaptado fielmente a SQLite a partir del DDL original.
     * Respeta exactamente tablas, atributos, PK, FK, UNIQUE, CHECK y ON DELETE RESTRICT.
     */
    const ESQUEMA_SQL = `
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS clientes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL,
            correo_electronico TEXT UNIQUE NOT NULL,
            telefono TEXT
        );

        CREATE TABLE IF NOT EXISTS proveedores (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL,
            telefono TEXT
        );

        CREATE TABLE IF NOT EXISTS productos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL,
            precio NUMERIC(10, 2) NOT NULL CHECK (precio >= 0),
            unidades_disponibles INTEGER NOT NULL CHECK (unidades_disponibles >= 0),
            proveedor_id INTEGER NOT NULL,
            FOREIGN KEY (proveedor_id) REFERENCES proveedores(id) ON DELETE RESTRICT
        );

        CREATE TABLE IF NOT EXISTS ventas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            fecha_venta TIMESTAMP NOT NULL,
            cliente_id INTEGER NOT NULL,
            producto_id INTEGER NOT NULL,
            cantidad INTEGER NOT NULL CHECK (cantidad > 0),
            precio_unitario NUMERIC(10, 2) NOT NULL CHECK (precio_unitario >= 0),
            FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE RESTRICT,
            FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE RESTRICT
        );
    `;

    /**
     * Abre la base de datos IndexedDB del navegador.
     */
    function abrirIndexedDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(IDB_NAME, 1);
            request.onupgradeneeded = (event) => {
                const idb = event.target.result;
                if (!idb.objectStoreNames.contains(IDB_STORE)) {
                    idb.createObjectStore(IDB_STORE);
                }
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    /**
     * Recupera el Uint8Array guardado en IndexedDB si existe.
     */
    async function cargarDesdeIndexedDB() {
        const idb = await abrirIndexedDB();
        return new Promise((resolve, reject) => {
            const tx = idb.transaction(IDB_STORE, 'readonly');
            const store = tx.objectStore(IDB_STORE);
            const req = store.get(IDB_KEY);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error);
        });
    }

    /**
     * Serializa la base de datos SQLite y la guarda en IndexedDB.
     */
    async function guardarEnIndexedDB() {
        if (!db) return;
        const binaryArray = db.export();
        const idb = await abrirIndexedDB();
        return new Promise((resolve, reject) => {
            const tx = idb.transaction(IDB_STORE, 'readwrite');
            const store = tx.objectStore(IDB_STORE);
            const req = store.put(binaryArray, IDB_KEY);
            req.onsuccess = () => {
                const elEstado = document.getElementById('estado-guardado');
                if (elEstado) {
                    const hora = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                    elEstado.textContent = `Guardado (${hora})`;
                }
                resolve();
            };
            req.onerror = () => reject(req.error);
        });
    }

    /**
     * Inserta datos iniciales de demostración solo cuando la BD se crea por primera vez.
     */
    function poblarDatosIniciales() {
        db.run('PRAGMA foreign_keys = ON;');
        db.run(`
            INSERT INTO proveedores (nombre, telefono) VALUES
            ('Distribuidora Tecnológica Ibérica', '+34 910 234 567'),
            ('Suministros Oficina Central S.L.', '+34 932 876 543'),
            ('Periféricos y Redes del Sur', '+34 954 112 233');
        `);

        db.run(`
            INSERT INTO clientes (nombre, correo_electronico, telefono) VALUES
            ('Laura Martínez Gómez', 'laura.martinez@empresa.es', '+34 611 223 344'),
            ('Carlos Navarro Ruiz', 'cnavarro@consultoria.com', '+34 622 334 455'),
            ('Elena Sánchez Torres', 'elena.sanchez@estudio.es', '+34 633 445 566'),
            ('Javier Ortega Díaz', 'jortega@logistica.net', '+34 644 556 677');
        `);

        db.run(`
            INSERT INTO productos (nombre, precio, unidades_disponibles, proveedor_id) VALUES
            ('Monitor IPS 27" 4K UHD', 329.90, 18, 1),
            ('Teclado Mecánico Inalámbrico', 89.50, 35, 3),
            ('Ratón Ergonómico Profesional', 54.00, 42, 3),
            ('Silla Ergonómica Ejecutiva', 245.00, 9, 2),
            ('Docking Station USB-C Dual', 119.95, 4, 1);
        `);

        db.run(`
            INSERT INTO ventas (fecha_venta, cliente_id, producto_id, cantidad, precio_unitario) VALUES
            ('2026-12-10 10:30:00', 1, 1, 2, 329.90),
            ('2026-12-12 16:15:00', 2, 4, 1, 245.00),
            ('2026-12-14 11:45:00', 3, 2, 3, 89.50),
            ('2026-12-15 18:20:00', 4, 5, 1, 119.95);
        `);
    }

    /**
     * Inicializa sql.js, configura la ruta del archivo .wasm y carga/crea la base de datos.
     */
    async function inicializar() {
        if (typeof initSqlJs !== 'function') {
            throw new Error('No se pudo cargar sql.js desde la CDN. Verifica tu conexión a Internet.');
        }

        SQL = await initSqlJs({
            locateFile: (filename) => {
                if (filename.endsWith('.wasm')) {
                    return WASM_URL;
                }
                return `https://cdnjs.cloudflare.com/ajax/libs/sql.js/${SQL_VERSION}/${filename}`;
            }
        });

        const datosGuardados = await cargarDesdeIndexedDB();

        if (datosGuardados) {
            db = new SQL.Database(new Uint8Array(datosGuardados));
            db.run('PRAGMA foreign_keys = ON;');
            db.run(ESQUEMA_SQL);
        } else {
            db = new SQL.Database();
            db.run('PRAGMA foreign_keys = ON;');
            db.run(ESQUEMA_SQL);
            poblarDatosIniciales();
            await guardarEnIndexedDB();
        }
    }

    /**
     * Ejecuta una consulta SELECT y devuelve un array de objetos planos.
     */
    function consultar(sql, params = []) {
        db.run('PRAGMA foreign_keys = ON;');
        const stmt = db.prepare(sql);
        stmt.bind(params);
        const resultados = [];
        while (stmt.step()) {
            resultados.push(stmt.getAsObject());
        }
        stmt.free();
        return resultados;
    }

    /**
     * Ejecuta una sentencia de escritura (INSERT, UPDATE, DELETE) y persiste en IndexedDB.
     */
    async function ejecutar(sql, params = []) {
        db.run('PRAGMA foreign_keys = ON;');
        const stmt = db.prepare(sql);
        try {
            stmt.run(params);
        } finally {
            stmt.free();
        }
        const filasModificadas = db.getRowsModified();
        await guardarEnIndexedDB();
        return filasModificadas;
    }

    /**
     * Ejecuta múltiples sentencias dentro de una transacción atómica.
     */
    async function ejecutarTransaccion(callback) {
        db.run('PRAGMA foreign_keys = ON;');
        db.run('BEGIN TRANSACTION;');
        try {
            callback(db);
            db.run('COMMIT;');
            await guardarEnIndexedDB();
        } catch (error) {
            db.run('ROLLBACK;');
            throw error;
        }
    }

    /**
     * Reinicia la base de datos por completo con los datos iniciales.
     */
    async function reiniciarBaseDatos() {
        db.close();
        db = new SQL.Database();
        db.run('PRAGMA foreign_keys = ON;');
        db.run(ESQUEMA_SQL);
        poblarDatosIniciales();
        await guardarEnIndexedDB();
    }

    /**
     * Exporta la base de datos actual como un Uint8Array descargable.
     */
    function exportarArchivoBinario() {
        return db.export();
    }

    return {
        inicializar,
        consultar,
        ejecutar,
        ejecutarTransaccion,
        reiniciarBaseDatos,
        exportarArchivoBinario
    };
})();
